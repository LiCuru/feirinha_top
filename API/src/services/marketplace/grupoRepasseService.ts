import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { NotificacaoService } from './notificacaoService';
import { PixManualService } from './pixManualService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { ImageService } from '../content/imageService';
import { GrupoPessoaService } from '../grupo/grupoPessoaService';
import { IdentidadeService } from '../user/identidadeService';
import { CicloRepasse, cicloDefinido, semRepasse, vencimentoDe, janelaDoVencimento, proximoVencimento, descreverCiclo, formatarDataSP, diasDesde as diasDesdeData } from '../../utils/repasseCiclo';

/**
 * Rateio grupo→produtor no modo Pix manual — a metade que faltava do "o
 * rateio se combina por fora": nas vendas grupo-branded o dinheiro cai na
 * conta do GRUPO, e o que cada produtor tem a receber já está congelado em
 * pagamento_pix.splits. Este serviço torna essa dívida visível e auditável:
 *
 *   pendências (derivadas, nunca armazenadas — mesmo desenho do RepasseService
 *   da plataforma: compra entregue ∧ paga ∧ janela CDC vencida ∧ sem linha de
 *   `repasse` para aquele produtor)
 *     → admin financeiro do grupo paga o ACUMULADO num Pix só (lote)
 *     → anexa comprovante (histórico append-only)
 *     → com o comprovante anexado o lote está PAGO (2026-11-10). Ninguém
 *       cobra confirmação do produtor: ele só age se o dinheiro NÃO chegou —
 *       marca o comprovante como inválido (ou diz "não recebi" no lote sem
 *       comprovante) e a dívida reabre.
 *
 * Pagar exige `financeiro / gerenciar` no grupo; contestar é só de quem
 * recebe. A confirmação do recebimento continua existindo como gesto
 * OPCIONAL (dá baixa num lote sem comprovante e SELA o conjunto de
 * comprovantes: conferido = enviado antes da confirmação), mas não é mais
 * ela que faz o lote contar como pago.
 *
 * As linhas de `repasse` criadas aqui (metodo 'grupo_pix_manual') são o MESMO
 * ledger do painel da plataforma — uma compra liquidada por um lote some das
 * duas filas, ninguém cobra em dobro.
 */

interface PendenciaCompra {
    compra_id: string;
    valor: number;
    /** Papel 'entrega': 'entrega' = frete do Delivery; 'postagem' = reembolso
     *  do que o membro pagou nos Correios (do próprio bolso). */
    tipo?: 'entrega' | 'postagem';
    /** Só em 'postagem': o frete que o comprador pagou no pedido. O reembolso
     *  é o valor DECLARADO por quem postou; a tela mostra os dois lado a lado
     *  para a financeira conferir com o recibo antes de pagar. */
    frete_cobrado?: number;
    entregue_em: string | Date | null;
    liberado_em: string | Date;
    /** D53: quando o grupo tinha de pagar (dia do repasse a partir da liberação). */
    vence_em: Date;
    /** O ciclo do grupo na hora da conta ('semanal' | 'mensal' | null = vence na liberação). */
    ciclo: 'semanal' | 'mensal' | null;
    /** A semana/o mês que este vencimento cobre (dias inclusivos, SP); null sem ciclo. */
    ciclo_de: Date | null;
    ciclo_ate: Date | null;
}

/** Os campos de ciclo de uma venda liberada (vencimento + janela), para a pendência. */
function cicloDaVenda(liberadoEm: Date, ciclo: CicloRepasse | null): Pick<PendenciaCompra, 'vence_em' | 'ciclo' | 'ciclo_de' | 'ciclo_ate'> {
    const vence_em = vencimentoDe(liberadoEm, ciclo);
    const janela = janelaDoVencimento(vence_em, ciclo);
    return {
        vence_em,
        ciclo: cicloDefinido(ciclo) ? (ciclo!.repasse_ciclo as 'semanal' | 'mensal') : null,
        ciclo_de: janela?.de ?? null,
        ciclo_ate: janela?.ate ?? null,
    };
}

/** Linha de `repasse` com o que se precisa saber do lote para decidir se ainda vale. */
interface RepasseRef {
    usuario_id: string | null;
    pessoa_id: string | null;
    papel?: string;
    lote?: { confirmado_em: Date | null; contestado_em?: Date | null; comprovantes: Array<{ rejeitado_em: Date | null; enviado_em?: Date }> } | null;
}

/**
 * Lote CONTESTADO (D53): o favorecido recusou todo comprovante anexado e não
 * confirmou. A gestora disse "paguei", quem recebe disse "essa prova não
 * serve" — enquanto não vier outra, o quinhão volta às pendências. Para o
 * BLOQUEIO do grupo, porém, só conta o lote em que a gestora não mandou
 * comprovante nenhum (ver ModoDivida): a recusa de um produtor não trava o
 * grupo sozinha.
 *
 * Lote SEM comprovante também pode ser contestado — "não recebi"
 * (`contestado_em`): a gestora registrou o pagamento, nada caiu e não há prova
 * para recusar. Um comprovante enviado DEPOIS disso, e não recusado, levanta a
 * contestação (há uma prova nova para avaliar). Sem contestação, lote sem
 * comprovante não é contestado: o favorecido pode confirmar direto.
 */
function loteContestado(lote: RepasseRef['lote']): boolean {
    if (!lote || lote.confirmado_em) return false;
    const comps = lote.comprovantes;
    if (comps.length > 0 && comps.every((c) => !!c.rejeitado_em)) return true;
    if (lote.contestado_em) {
        const marco = lote.contestado_em;
        return !comps.some((c) => !c.rejeitado_em && c.enviado_em != null && c.enviado_em > marco);
    }
    return false;
}

/**
 * Lote PAGO (2026-11-10): tem comprovante não recusado, ou quem recebe
 * confirmou. O comprovante anexado basta — a palavra do produtor só entra
 * para CONTESTAR (ver `loteContestado`). Lote registrado sem comprovante e
 * sem confirmação não é dívida (a linha do ledger existe), mas também não é
 * "pago": fica como "aguardando comprovante" até a gestora anexar.
 */
function lotePago(lote: RepasseRef['lote']): boolean {
    if (!lote) return false;
    if (lote.confirmado_em) return true;
    if (loteContestado(lote)) return false;
    return lote.comprovantes.some((c) => !c.rejeitado_em);
}

/**
 * Prazo para contestar (D91, 2026-11-10): quem recebe tem
 * PRAZO_CONTESTACAO_DIAS, contados do comprovante válido mais recente, para
 * marcá-lo como inválido. Passado o prazo o lote fica SELADO, como se
 * confirmado: não se recusa nem se anexa mais nada. É derivado da data do
 * comprovante (sem coluna nem varredura). Comprovante novo — só possível
 * antes de selar — reabre a contagem, porque é uma prova nova a conferir.
 * Lote sem comprovante válido não tem prazo: ali o grupo ainda não provou
 * nada, e o "não recebi" segue sempre possível.
 */
export const PRAZO_CONTESTACAO_DIAS = 15;
/** Aviso único a quem recebe, estes dias antes de o prazo fechar. */
export const AVISO_CONTESTACAO_DIAS_ANTES = 5;
const DIA_MS = 24 * 3600_000;

/** Até quando dá para contestar; null = sem prazo correndo (confirmado, ou sem comprovante válido). */
function contestarAte(lote: RepasseRef['lote']): Date | null {
    if (!lote || lote.confirmado_em) return null;
    const envios = lote.comprovantes.filter((c) => !c.rejeitado_em && c.enviado_em != null).map((c) => c.enviado_em!.getTime());
    if (envios.length === 0) return null;
    return new Date(Math.max(...envios) + PRAZO_CONTESTACAO_DIAS * DIA_MS);
}

/** O prazo de contestação venceu: o lote está selado sem a confirmação de ninguém. */
function prazoContestacaoEncerrado(lote: RepasseRef['lote'], agora: Date = new Date()): boolean {
    const ate = contestarAte(lote);
    return !!ate && agora.getTime() >= ate.getTime();
}

/**
 * Favorecido de um repasse (D42): pessoa do grupo (com ou sem conta) ou, no
 * legado, a conta de quem publicou. A chave agrega as pendências.
 */
interface Favorecido {
    key: string;
    usuario_id: string | null;
    pessoa_id: string | null;
    nome: string | null;
    pix_key: string | null;
}
interface PendenciaFavorecido extends Favorecido { total: number; compras: PendenciaCompra[] }

/** Entrada de `splits.produtores[]` (com o legado `produtor`). */
interface SplitProdutor { id: string | null; pessoa_id?: string | null; nome?: string | null; pix_key: string | null; amount: number; subtotal?: number }

function produtoresDoSplit(sp: any, usuarioVendedorId: string | null): SplitProdutor[] {
    if (!sp) return [];
    if (Array.isArray(sp.produtores) && sp.produtores.length > 0) return sp.produtores;
    if (sp.produtor) return [{ ...sp.produtor, id: sp.produtor.id ?? usuarioVendedorId }];
    return [];
}

/** Quem é o favorecido de uma entrada do split (pessoa primeiro; senão a conta). */
function favorecidoDe(p: SplitProdutor, usuarioVendedorId: string | null): Favorecido | null {
    if (p.pessoa_id) {
        return { key: `p:${p.pessoa_id}`, usuario_id: p.id ?? null, pessoa_id: p.pessoa_id, nome: p.nome ?? null, pix_key: p.pix_key ?? null };
    }
    const uid = p.id ?? usuarioVendedorId;
    if (!uid) return null;
    return { key: `u:${uid}`, usuario_id: uid, pessoa_id: null, nome: null, pix_key: p.pix_key ?? null };
}

/**
 * O item da compra é do favorecido do lote? Lê o split CONGELADO na compra
 * (`produtores[].post_ids`, 2026-10-20): a dona do anúncio pode ter trocado
 * depois da venda, e o dinheiro seguiu quem era a dona na hora. Compra antiga
 * sem `post_ids` cai na dona atual do anúncio (como era antes).
 */
function itemDoFavorecido(
    sp: unknown,
    item: { post_id: string; tipo?: { produto?: { usuario_vendedor_id: string | null; responsavel_pessoa_id: string | null } | null } | null },
    lote: { pessoa_id: string | null; produtor_id: string | null },
): boolean {
    const produtores: any[] = Array.isArray((sp as any)?.produtores) ? (sp as any).produtores : [];
    const congelado = produtores.find((p) => lote.pessoa_id ? p?.pessoa_id === lote.pessoa_id : (!p?.pessoa_id && p?.id === lote.produtor_id));
    if (congelado && Array.isArray(congelado.post_ids)) return congelado.post_ids.includes(item.post_id);
    return lote.pessoa_id
        ? item.tipo?.produto?.responsavel_pessoa_id === lote.pessoa_id
        : (item.tipo?.produto?.responsavel_pessoa_id == null && item.tipo?.produto?.usuario_vendedor_id === lote.produtor_id);
}

/** A linha de repasse é deste favorecido (papel produtor)? */
function repasseDe(r: RepasseRef, f: Favorecido): boolean {
    return (r.papel === undefined || r.papel === 'produtor')
        && (f.pessoa_id ? r.pessoa_id === f.pessoa_id : (r.pessoa_id === null && r.usuario_id === f.usuario_id));
}

/**
 * O que a dívida reaberta (lote contestado) conta para:
 *  • 'pendencia' — a tela da gestora e o "por pessoa": TODO lote contestado
 *    volta às pendências, para ela anexar outro comprovante ou pagar de novo;
 *  • 'bloqueio' — o atraso que PARA o grupo de vender e a escada de cobrança:
 *    só o lote contestado em que a gestora NÃO anexou comprovante nenhum. Se
 *    ela mandou a prova e quem recebe a recusou, a pendência fica à vista mas
 *    o grupo não trava — senão um produtor recusando de má-fé travaria o grupo
 *    inteiro. Quem decide o bloqueio é a omissão da gestora, não a palavra do
 *    produtor.
 */
type ModoDivida = 'pendencia' | 'bloqueio';

/** A gestora nunca anexou comprovante PRÓPRIO a este lote (os herdados de pagamentos anteriores ficam nos lotes antigos). */
function loteSemComprovante(lote: RepasseRef['lote']): boolean {
    return !lote || lote.comprovantes.length === 0;
}

/**
 * Já existe repasse VÁLIDO deste favorecido nesta compra (papel produtor)?
 * Linha cujo lote foi contestado não conta: a dívida reabriu (D53) — para o
 * bloqueio, só se a gestora também não mandou comprovante (ver ModoDivida).
 */
function jaRepassadoA(repasses: RepasseRef[], f: Favorecido, modo: ModoDivida = 'pendencia'): boolean {
    return repasses.some((r) => {
        if (!repasseDe(r, f)) return false;
        if (!loteContestado(r.lote)) return true;
        return modo === 'bloqueio' && !loteSemComprovante(r.lote);
    });
}

/** Venda desfeita: o dinheiro voltou (ou nunca ficou), não há parte a pagar. */
const STATUS_SEM_DIVIDA = ['cancelado', 'reembolsado'];

/** Seleção das linhas de repasse com o estado do lote (para `loteContestado`). */
const repassesComLote = {
    where: { papel: 'produtor' },
    select: {
        id: true, usuario_id: true, pessoa_id: true, papel: true, lote_id: true,
        lote: { select: { confirmado_em: true, contestado_em: true, comprovantes: { select: { rejeitado_em: true, enviado_em: true } } } },
    },
} as const;

/** O ciclo de repasse do grupo (null = regra antiga: vence na liberação). */
async function cicloDoGrupo(grupoId: string): Promise<CicloRepasse | null> {
    return prisma.grupo.findUnique({ where: { id: grupoId }, select: { repasse_ciclo: true, repasse_dia: true } });
}

/**
 * Recorte por data de LIBERAÇÃO (quando a janela do CDC venceu e o dinheiro
 * passou a ser do produtor). O filtro é do servidor, não da tela, porque o
 * total, o copia-e-cola e o QR do lote são calculados junto: filtrar só no
 * cliente deixaria o QR cobrando um valor diferente do que seria pago.
 */
interface Periodo {
    desde?: Date | null;
    ate?: Date | null;
}

/**
 * A que título alguém recebe do grupo. `produtor` é o quinhão congelado nos
 * splits da venda; `entrega` é o frete da entrega na cidade, para quem a fez.
 *
 * Só entrega LOCAL vira repasse: retirada não tem frete, e o frete dos
 * Correios paga a postagem — não é remuneração de ninguém. É a mesma regra
 * que o Histórico de entregas já usa na coluna "a repassar", de propósito:
 * duas telas que discordam sobre quanto se deve é como se perde a confiança.
 */
export type PapelRepasse = 'produtor' | 'entrega';

/**
 * Quantos dias DEPOIS DO VENCIMENTO o grupo entra em ATRASO (D53): 15. O
 * vencimento é o dia de repasse que o próprio grupo escolheu, então o grupo
 * já teve o ciclo inteiro para se organizar. Até 2026-10-03 eram 30 dias
 * contados da liberação, sem dia definido. Em atraso o grupo não vende
 * (D48): anunciar, aprovar, vitrine e checkout.
 */
export const ATRASO_DIAS = 15;

/**
 * A escada de cobrança entre o vencimento e o bloqueio (dias relativos ao
 * vencimento mais antigo em aberto). É daqui que a tela "i" e os avisos
 * saem — uma fonte só, para a tela nunca prometer um aviso que não existe.
 */
export const ESCADA_COBRANCA = [
    { tipo: 'repasse_vence_em_breve', de: -2, ate: -1, rotulo: '2 dias antes do dia do repasse' },
    { tipo: 'repasse_vencido', de: 0, ate: 6, rotulo: 'no dia do repasse, se não foi registrado' },
    { tipo: 'repasse_vencido_7d', de: 7, ate: 11, rotulo: '7 dias depois do vencimento' },
    { tipo: 'repasse_bloqueio_proximo', de: 12, ate: ATRASO_DIAS - 1, rotulo: `3 dias antes do bloqueio (${ATRASO_DIAS - 3} dias depois do vencimento)` },
] as const;

const diasDesde = (d: Date | string | null | undefined): number => diasDesdeData(d);

/** O vencimento mais antigo entre as compras pendentes (é dele que se conta o atraso). */
function maisAntiga(compras: PendenciaCompra[]): Date | null {
    let m: Date | null = null;
    for (const c of compras) {
        const d = new Date(c.vence_em);
        if (!m || d < m) m = d;
    }
    return m;
}

/** A liberação mais antiga (informativo: desde quando o dinheiro é do produtor). */
function liberacaoMaisAntiga(compras: PendenciaCompra[]): Date | null {
    let m: Date | null = null;
    for (const c of compras) {
        const d = new Date(c.liberado_em);
        if (!m || d < m) m = d;
    }
    return m;
}

export class GrupoRepasseService {
    private static async exigirGrant(grupoId: string, userId: string, acesso: 'visualizar' | 'gerenciar') {
        // `:grupoId` destas rotas não passa por validateParams — um id torto
        // chegava ao Prisma e virava 500.
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(grupoId ?? '')) throw new NotFoundError('Grupo');
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        // Mesma trava de identidade da lente (middleware/grupoContexto.ts):
        // mexer no dinheiro do grupo é agir em nome dele, e estas rotas recebem
        // o grupo pela URL — não passavam pelo resolveGrupoContexto, então eram
        // o único caminho de grupo que dispensava o documento aprovado.
        await IdentidadeService.exigirAprovada(userId, grupoId);
        if (!(await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', acesso))) {
            throw new ForbiddenError(
                acesso === 'gerenciar'
                    ? 'Só quem gerencia as finanças do grupo registra repasses'
                    : 'Você não tem acesso às finanças do grupo',
            );
        }
    }

    /**
     * O núcleo das pendências, sem autorização e sem QR: para cada produtor, o
     * que o grupo deve e em quais vendas. Compartilhado pela tela (que soma o
     * Pix em cima disto) e pelo lembrete semanal (que só precisa do total).
     */
    private static async coletarPendencias(grupoId: string, periodo?: Periodo, modo: ModoDivida = 'pendencia') {
        const agora = new Date();
        // Nunca além de agora: venda liberada no futuro ainda está na janela de
        // arrependimento, mesmo que o filtro peça um período que a alcance.
        const teto = periodo?.ate && periodo.ate < agora ? periodo.ate : agora;
        const compras = await prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                status: 'entregue',
                liberacao_prevista: {
                    not: null,
                    lte: teto,
                    ...(periodo?.desde ? { gte: periodo.desde } : {}),
                },
                pagamento: { pix_status: 'paid' },
            },
            select: {
                id: true,
                usuario_vendedor_id: true,
                liberacao_prevista: true,
                pagamento: { select: { splits: true } },
                repasses: repassesComLote,
                eventos: {
                    where: { para_status: 'entregue' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { criado_em: true },
                },
            },
        });
        const ciclo = compras.length ? await cicloDoGrupo(grupoId) : null;
        // "Sem repasse" (2026-10-26; D147, qualquer cadastro fiscal): o grupo
        // declarou que não paga parte a ninguém — não existe quinhão a pagar, nem vencimento, nem atraso.
        if (semRepasse(ciclo)) return new Map<string, PendenciaFavorecido>();

        const porFavorecido = new Map<string, PendenciaFavorecido>();
        for (const c of compras) {
            const sp: any = c.pagamento?.splits ?? null;
            if (!sp) continue;
            for (const p of produtoresDoSplit(sp, c.usuario_vendedor_id)) {
                const f = favorecidoDe(p, c.usuario_vendedor_id);
                const valor = Number(p.amount ?? 0);
                if (!f || valor <= 0) continue;
                if (jaRepassadoA(c.repasses, f, modo)) continue;
                const entry = porFavorecido.get(f.key) ?? { ...f, total: 0, compras: [] };
                entry.pix_key = f.pix_key ?? entry.pix_key;
                entry.nome = f.nome ?? entry.nome;
                entry.total += valor;
                entry.compras.push({
                    compra_id: c.id,
                    valor,
                    entregue_em: c.eventos[0]?.criado_em ?? null,
                    liberado_em: c.liberacao_prevista!,
                    ...cicloDaVenda(c.liberacao_prevista!, ciclo),
                });
                porFavorecido.set(f.key, entry);
            }
        }
        return porFavorecido;
    }

    /** Nome/sem_conta atual das pessoas (o split congela o nome do dia). */
    private static async pessoasPorId(ids: string[]) {
        if (!ids.length) return new Map<string, { id: string; nome: string; usuario_id: string | null }>();
        const rows = await prisma.grupoPessoa.findMany({
            where: { id: { in: ids } },
            select: { id: true, nome: true, usuario_id: true, usuario: { select: { usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } } },
        });
        return new Map(rows.map((r) => [r.id, { id: r.id, nome: r.usuario?.usuario_nomes[0]?.nome ?? r.nome, usuario_id: r.usuario_id }]));
    }

    /**
     * O mesmo, para quem ENTREGOU: cada compra do grupo entregue na cidade
     * rende ao entregador o frete daquela entrega; cada postagem nos Correios
     * paga DO BOLSO do membro (`frete_custo_pago_por = 'membro'`) rende a ele
     * o reembolso do que pagou no balcão (`frete_custo_real`). O favorecido é
     * o ator do último evento `entregar` — baixa sem ator (sistema) não gera
     * dívida com ninguém.
     *
     * A janela do CDC vale aqui também: se o comprador desiste dentro dela, o
     * reembolso devolve o frete, e o grupo teria pago uma entrega que a venda
     * não cobre mais.
     */
    private static async coletarPendenciasEntrega(grupoId: string, periodo?: Periodo) {
        const agora = new Date();
        const teto = periodo?.ate && periodo.ate < agora ? periodo.ate : agora;
        const compras = await prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                status: 'entregue',
                OR: [
                    { frete_metodo: 'local', frete_valor: { gt: 0 } },
                    { frete_metodo: 'correios', frete_custo_pago_por: 'membro', frete_custo_real: { gt: 0 } },
                ],
                liberacao_prevista: {
                    not: null,
                    lte: teto,
                    ...(periodo?.desde ? { gte: periodo.desde } : {}),
                },
                pagamento: { pix_status: 'paid' },
            },
            select: {
                id: true,
                frete_metodo: true,
                frete_valor: true,
                frete_custo_real: true,
                liberacao_prevista: true,
                repasses: { where: { papel: 'entrega' }, select: { usuario_id: true } },
                eventos: {
                    where: { acao: 'entregar' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { ator_id: true, criado_em: true },
                },
            },
        });

        const cicloEntrega = compras.length ? await cicloDoGrupo(grupoId) : null;
        const porEntregador = new Map<string, { pix_key: string | null; total: number; compras: PendenciaCompra[] }>();
        for (const c of compras) {
            const entregadorId = c.eventos[0]?.ator_id ?? null;
            if (!entregadorId) continue;
            // O frete de uma compra é pago UMA vez, a UM entregador. QUALQUER
            // repasse de entrega existente encerra a pendência — inclusive de
            // outro membro (entregou A, pagou, reverteu, re-entregou B): a
            // correção de um pagamento errado é estorno manual, nunca um
            // segundo repasse do mesmo frete.
            if (c.repasses.length) continue;
            const postagem = c.frete_metodo === 'correios';
            const valor = (postagem ? decToNum(c.frete_custo_real) : decToNum(c.frete_valor)) ?? 0;
            if (valor <= 0) continue;
            const entry = porEntregador.get(entregadorId) ?? { pix_key: null, total: 0, compras: [] };
            entry.total += valor;
            entry.compras.push({
                compra_id: c.id,
                valor,
                tipo: postagem ? 'postagem' : 'entrega',
                ...(postagem ? { frete_cobrado: decToNum(c.frete_valor) ?? 0 } : {}),
                entregue_em: c.eventos[0]?.criado_em ?? null,
                liberado_em: c.liberacao_prevista!,
                ...cicloDaVenda(c.liberacao_prevista!, cicloEntrega),
            });
            porEntregador.set(entregadorId, entry);
        }

        // A chave Pix do entregador é a do perfil dele (o produtor tem a dele
        // congelada no split; aqui não há split que a guarde).
        if (porEntregador.size > 0) {
            const chaves = await prisma.usuario.findMany({
                where: { id: { in: [...porEntregador.keys()] } },
                select: { id: true, pix_key: true },
            });
            for (const u of chaves) {
                const entry = porEntregador.get(u.id);
                if (entry) entry.pix_key = u.pix_key ?? null;
            }
        }
        return porEntregador;
    }

    /**
     * Pendências POR PRODUTOR: compras do grupo liberadas cujo quinhão do
     * produtor ainda não tem linha de repasse. Vem com a chave Pix e o
     * copia-e-cola do TOTAL — o admin paga o acumulado numa transferência só.
     * `periodo` recorta por data de liberação; o Pix é gerado sobre o recorte,
     * então o que está na tela é exatamente o que se paga.
     */
    static async pendencias(grupoId: string, viewerId: string, periodo?: Periodo) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        const [porProdutor, porEntregador] = await Promise.all([
            this.coletarPendencias(grupoId, periodo),
            this.coletarPendenciasEntrega(grupoId, periodo),
        ]);
        // Uma lista só, cada linha dizendo a que título se paga. Quem produz e
        // entrega aparece duas vezes — são duas dívidas diferentes do grupo com
        // a mesma pessoa, e pagá-las juntas esconderia uma das duas.
        type Entrada = { f: Favorecido; total: number; compras: PendenciaCompra[]; papel: PapelRepasse };
        const entradas: Entrada[] = [
            ...[...porProdutor.values()].map((e) => ({ f: e, total: e.total, compras: e.compras, papel: 'produtor' as const })),
            ...[...porEntregador.entries()].map(([id, e]) => ({
                f: { key: `u:${id}`, usuario_id: id, pessoa_id: null, nome: null, pix_key: e.pix_key },
                total: e.total, compras: e.compras, papel: 'entrega' as const,
            })),
        ];
        const [perfis, pessoas] = await Promise.all([
            fetchUserProfiles(entradas.map((e) => e.f.usuario_id).filter((x): x is string => !!x)),
            this.pessoasPorId(entradas.map((e) => e.f.pessoa_id).filter((x): x is string => !!x)),
        ]);
        const itens = await Promise.all(entradas.map(async ({ f, total: bruto, compras, papel }) => {
            const total = Math.round(bruto * 100) / 100;
            const pessoa = f.pessoa_id ? pessoas.get(f.pessoa_id) ?? null : null;
            const perfil = f.usuario_id ? perfis.get(f.usuario_id) ?? null : null;
            const nome = pessoa?.nome ?? perfil?.nome ?? f.nome ?? null;
            // Copia-e-cola do total, direto para a chave do favorecido — o admin
            // não digita valor nem chave (é onde nascem os erros).
            const copia_cola = f.pix_key
                ? PixManualService.montarCopiaCola({ chave: f.pix_key, valor: total, nome })
                : null;
            // QR escaneável do mesmo copia-e-cola, para pagar sem copiar/colar.
            const qr_code_base64 = copia_cola
                ? await PixManualService.montarQrCodeBase64(copia_cola)
                : null;
            return {
                produtor: perfil ?? { id: f.usuario_id, nome },
                produtor_id: f.usuario_id,
                // D42: favorecido pessoa do grupo (com ou sem conta).
                pessoa_id: f.pessoa_id,
                sem_conta: !!f.pessoa_id && !f.usuario_id,
                nome,
                papel,
                pix_key: f.pix_key,
                total,
                compras,
                copia_cola,
                qr_code_base64,
            };
        }));
        return itens.sort((a, b) => b.total - a.total);
    }

    /**
     * D42 — "Repasses por pessoa": para quem gerencia/vê o financeiro, o
     * resumo por favorecido no período: vendido (bruto dos itens dela),
     * quinhão (congelado nos splits), repassado (ledger) e pendente
     * (liberado e ainda não pago). Compras nos status que geram ganho.
     */
    static async porPessoa(grupoId: string, viewerId: string, periodo?: Periodo) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        const EARNING = ['pago', 'separado', 'conferido', 'entregue'];
        const compras = await prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                status: { in: EARNING },
                pagamento: { pix_status: 'paid' },
                ...(periodo?.desde || periodo?.ate
                    ? { paid_at: { ...(periodo?.desde ? { gte: periodo.desde } : {}), ...(periodo?.ate ? { lte: periodo.ate } : {}) } }
                    : {}),
            },
            select: {
                id: true, usuario_vendedor_id: true,
                pagamento: { select: { splits: true } },
                repasses: {
                    where: { papel: 'produtor' },
                    select: {
                        usuario_id: true, pessoa_id: true, valor: true,
                        lote: { select: { confirmado_em: true, contestado_em: true, comprovantes: { select: { rejeitado_em: true, enviado_em: true } } } },
                    },
                },
            },
        });
        const pendentes = await this.coletarPendencias(grupoId, periodo);
        type Linha = Favorecido & {
            vendido: number; quinhao: number; repassado: number; pago: number; aguardando_comprovante: number;
            pendente: number; compras: number; mais_antiga_liberada_em: Date | null; mais_antiga_vence_em: Date | null;
        };
        const linhas = new Map<string, Linha>();
        const linha = (f: Favorecido) => {
            const l = linhas.get(f.key) ?? {
                ...f, vendido: 0, quinhao: 0, repassado: 0, pago: 0, aguardando_comprovante: 0,
                pendente: 0, compras: 0, mais_antiga_liberada_em: null, mais_antiga_vence_em: null,
            };
            linhas.set(f.key, l);
            return l;
        };
        for (const c of compras) {
            const sp: any = c.pagamento?.splits ?? null;
            for (const p of produtoresDoSplit(sp, c.usuario_vendedor_id)) {
                const f = favorecidoDe(p, c.usuario_vendedor_id);
                if (!f) continue;
                const l = linha(f);
                l.nome = f.nome ?? l.nome;
                l.vendido += Number(p.subtotal ?? 0);
                l.quinhao += Number(p.amount ?? 0);
                l.compras += 1;
                // PAGO = lote com comprovante anexado (ou confirmado por quem
                // recebe). Não se espera a confirmação do favorecido: ele só
                // age para contestar. A linha do ledger nasce no ato do
                // registro; sem comprovante, o valor fica em "aguardando
                // comprovante" — a parte da gestora por fazer.
                for (const r of c.repasses) {
                    const dele = f.pessoa_id ? r.pessoa_id === f.pessoa_id : (r.pessoa_id === null && r.usuario_id === f.usuario_id);
                    if (!dele) continue;
                    // Lote contestado (D53): a prova foi recusada, o quinhão
                    // voltou para "pendente" — entra pelas pendências abaixo.
                    if (loteContestado(r.lote)) continue;
                    const v = decToNum(r.valor) ?? 0;
                    l.repassado += v;
                    if (lotePago(r.lote)) l.pago += v;
                    else l.aguardando_comprovante += v;
                }
            }
        }
        for (const p of pendentes.values()) {
            const l = linha(p);
            l.pendente += p.total;
            l.mais_antiga_liberada_em = liberacaoMaisAntiga(p.compras);
            l.mais_antiga_vence_em = maisAntiga(p.compras);
        }
        const [perfis, pessoas] = await Promise.all([
            fetchUserProfiles([...linhas.values()].map((l) => l.usuario_id).filter((x): x is string => !!x)),
            this.pessoasPorId([...linhas.values()].map((l) => l.pessoa_id).filter((x): x is string => !!x)),
        ]);
        const r2 = (n: number) => Math.round(n * 100) / 100;
        return [...linhas.values()]
            .map((l) => {
                const pessoa = l.pessoa_id ? pessoas.get(l.pessoa_id) ?? null : null;
                const perfil = l.usuario_id ? perfis.get(l.usuario_id) ?? null : null;
                return {
                    favorecido: {
                        pessoa_id: l.pessoa_id,
                        usuario_id: l.usuario_id,
                        nome: pessoa?.nome ?? perfil?.nome ?? l.nome ?? null,
                        username_slug: perfil?.username_slug ?? null,
                        sem_conta: !!l.pessoa_id && !l.usuario_id,
                    },
                    vendido: r2(l.vendido),
                    quinhao: r2(l.quinhao),
                    // Ledger (Pix registrado pela gestora) = pago + aguardando comprovante.
                    repassado: r2(l.repassado),
                    // Pago: lote com comprovante não recusado (ou confirmado).
                    // Vale igual para pessoa com ou sem conta.
                    pago: r2(l.pago),
                    // Registrado sem comprovante: falta a gestora anexar.
                    aguardando_comprovante: r2(l.aguardando_comprovante),
                    pendente: r2(l.pendente),
                    compras: l.compras,
                    mais_antiga_liberada_em: l.mais_antiga_liberada_em,
                    /** D53: o vencimento mais antigo em aberto — é dele que se conta o atraso. */
                    mais_antiga_vence_em: l.mais_antiga_vence_em,
                    atraso_dias: Math.max(0, diasDesde(l.mais_antiga_vence_em)),
                    atrasado: diasDesde(l.mais_antiga_vence_em) > ATRASO_DIAS,
                };
            })
            .sort((a, b) => b.vendido - a.vendido);
    }

    /**
     * Atraso de repasse do grupo: quinhão LIBERADO (janela do CDC vencida) e
     * ainda sem repasse há mais de ATRASO_DIAS. É o que o lembrete semanal
     * não cobre: ele dá ritmo; isto marca o ponto em que "ainda não paguei"
     * vira dívida com o membro. Sem período — atraso é sobre tudo o que se
     * deve, não sobre um recorte.
     */
    static async atrasoDoGrupo(grupoId: string) {
        // Modo BLOQUEIO: lote contestado com comprovante anexado não trava o
        // grupo (a gestora fez a parte dela); só o registrado sem comprovante.
        const porFavorecido = await this.coletarPendencias(grupoId, undefined, 'bloqueio');
        const corte = new Date(Date.now() - ATRASO_DIAS * 24 * 3600_000);
        const linhas = [...porFavorecido.values()]
            .map((e) => ({
                f: e,
                total: e.total,
                // Só a parcela VENCIDA há mais de ATRASO_DIAS está em atraso
                // (D53: vencimento = dia do repasse do grupo a partir da
                // liberação); o resto ainda é ritmo. O grupo precisa pagar ao
                // menos esta para destravar — e deve o total.
                atrasado: e.compras.filter((c) => new Date(c.vence_em) < corte).reduce((s, c) => s + c.valor, 0),
                mais_antiga: maisAntiga(e.compras),
                liberada: liberacaoMaisAntiga(e.compras),
            }))
            .filter((x) => x.atrasado > 0);
        const [perfis, pessoas] = await Promise.all([
            fetchUserProfiles(linhas.map((x) => x.f.usuario_id).filter((x): x is string => !!x)),
            this.pessoasPorId(linhas.map((x) => x.f.pessoa_id).filter((x): x is string => !!x)),
        ]);
        const favorecidos = linhas
            .map(({ f, total, atrasado, mais_antiga, liberada }) => {
                const pessoa = f.pessoa_id ? pessoas.get(f.pessoa_id) ?? null : null;
                const perfil = f.usuario_id ? perfis.get(f.usuario_id) ?? null : null;
                return {
                    pessoa_id: f.pessoa_id,
                    usuario_id: f.usuario_id,
                    nome: pessoa?.nome ?? perfil?.nome ?? f.nome ?? null,
                    sem_conta: !!f.pessoa_id && !f.usuario_id,
                    /** Tudo o que o grupo deve a esta pessoa (liberado, sem repasse). */
                    total: Math.round(total * 100) / 100,
                    /** A parcela vencida há mais de ATRASO_DIAS. */
                    atrasado: Math.round(atrasado * 100) / 100,
                    mais_antiga_liberada_em: liberada,
                    /** D53: o vencimento mais antigo em aberto. */
                    vencida_em: mais_antiga,
                    /** Dias desde o vencimento mais antigo. */
                    dias: diasDesde(mais_antiga),
                };
            })
            .sort((a, b) => b.dias - a.dias);
        const r2 = (n: number) => Math.round(n * 100) / 100;
        return {
            atrasado: favorecidos.length > 0,
            limite_dias: ATRASO_DIAS,
            dias: favorecidos[0]?.dias ?? 0,
            /** Dívida total com quem está em atraso. */
            total: r2(favorecidos.reduce((s, x) => s + x.total, 0)),
            /** Só a parcela atrasada — o mínimo que destrava o grupo. */
            total_atrasado: r2(favorecidos.reduce((s, x) => s + x.atrasado, 0)),
            favorecidos,
        };
    }

    /** Atraso do grupo para quem vê o financeiro (faixa vermelha na tela). */
    static async atraso(grupoId: string, viewerId: string) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        return this.atrasoDoGrupo(grupoId);
    }

    /**
     * A obrigação: grupo com quinhão atrasado não vende até pagar. Desde
     * 2026-09-16 a trava alcança o grupo inteiro enquanto vendedor — anúncio
     * novo, aprovação na fila, vitrine e checkout (D48); antes só o anunciar.
     * Venda em andamento (pedido já feito) não é tocada: o comprador não paga
     * pelo atraso da gestora. Pagar a parcela vencida destrava na hora.
     *
     * Esta é a porta de quem GERE o grupo (anunciar/aprovar): a mensagem diz
     * quanto e a quem. O comprador recebe outra, sem valores (`emAtraso`).
     */
    static async exigirSemAtraso(grupoId: string): Promise<void> {
        const a = await this.atrasoDoGrupo(grupoId);
        if (!a.atrasado) return;
        const n = a.favorecidos.length;
        throw new ValidationError(
            `Este grupo tem repasse atrasado há ${a.dias} dias: R$ ${a.total_atrasado.toFixed(2).replace('.', ',')} `
            + `para ${n} pessoa${n > 1 ? 's' : ''} do grupo (R$ ${a.total.toFixed(2).replace('.', ',')} devidos no total). `
            + 'Pague em Repasses do grupo para voltar a vender — até lá os anúncios do grupo ficam suspensos.',
        );
    }

    /** Um grupo só: a mesma conta de `exigirSemAtraso`, como pergunta. */
    static async emAtraso(grupoId: string): Promise<boolean> {
        return this.atrasadoComMemoria(grupoId);
    }

    // "Este grupo está em atraso?" é uma conta cara (lê todas as vendas
    // entregues do grupo) e era refeita a cada visita à vitrine e a cada linha
    // do carrinho. A resposta fica guardada por 1 minuto por grupo. Virar
    // atrasado depende do relógio (1 minuto de demora não muda nada); deixar
    // de estar atrasado depende de um repasse, e toda gravação de repasse
    // esvazia a memória (ver serializarLote). Nos testes fica desligada.
    private static readonly ATRASO_MEMORIA_MS = process.env.NODE_ENV === 'test' ? 0 : 60_000;
    private static atrasoMemoria = new Map<string, { em: number; atrasado: boolean }>();
    private static async atrasadoComMemoria(grupoId: string): Promise<boolean> {
        const guardado = this.atrasoMemoria.get(grupoId);
        if (guardado && Date.now() - guardado.em < this.ATRASO_MEMORIA_MS) return guardado.atrasado;
        const atrasado = (await this.atrasoDoGrupo(grupoId)).atrasado;
        if (this.ATRASO_MEMORIA_MS > 0) this.atrasoMemoria.set(grupoId, { em: Date.now(), atrasado });
        return atrasado;
    }

    /**
     * Quais destes grupos estão em atraso — para a vitrine, que lista muitos
     * grupos por página. Pré-filtro barato (um groupBy em compra: alguma
     * venda paga, entregue e liberada há mais de ATRASO_DIAS) e a conta
     * completa só nos candidatos; grupo sem candidato nunca está em atraso.
     */
    static async gruposEmAtraso(grupoIds: Array<string | null | undefined>): Promise<Set<string>> {
        const ids = [...new Set(grupoIds.filter((x): x is string => !!x))];
        if (ids.length === 0) return new Set();
        const candidatos = await prisma.compra.groupBy({
            by: ['grupo_vendedor_id'],
            where: {
                grupo_vendedor_id: { in: ids },
                status: 'entregue',
                liberacao_prevista: { not: null, lte: new Date(Date.now() - ATRASO_DIAS * 24 * 3600_000) },
                pagamento: { pix_status: 'paid' },
            },
        });
        const out = new Set<string>();
        await Promise.all(candidatos.map(async (c) => {
            if (c.grupo_vendedor_id && (await this.atrasadoComMemoria(c.grupo_vendedor_id))) out.add(c.grupo_vendedor_id);
        }));
        return out;
    }

    /** Grupos com atraso — a fila da moderação. */
    static async listarAtrasos() {
        const candidatos = await prisma.compra.groupBy({
            by: ['grupo_vendedor_id'],
            where: {
                grupo_vendedor_id: { not: null },
                status: 'entregue',
                liberacao_prevista: { not: null, lte: new Date(Date.now() - ATRASO_DIAS * 24 * 3600_000) },
                pagamento: { pix_status: 'paid' },
            },
        });
        const ids = candidatos.map((c) => c.grupo_vendedor_id).filter((x): x is string => !!x);
        const atrasos = await Promise.all(ids.map(async (grupoId) => ({ grupoId, ...(await this.atrasoDoGrupo(grupoId)) })));
        const comAtraso = atrasos.filter((a) => a.atrasado);
        if (comAtraso.length === 0) return [];
        const [grupos, ultimos] = await Promise.all([
            fetchGrupoRefs(comAtraso.map((a) => a.grupoId)),
            prisma.notificacao.findMany({
                where: { tipo: 'repasse_atrasado', ref_id: { in: comAtraso.map((a) => a.grupoId) } },
                orderBy: { created_at: 'desc' },
                distinct: ['ref_id'],
                select: { ref_id: true, created_at: true },
            }),
        ]);
        const ultimoAviso = new Map(ultimos.map((u) => [u.ref_id, u.created_at]));
        return comAtraso
            .map((a) => ({
                grupo: grupos.get(a.grupoId) ?? { id: a.grupoId, nome: null },
                dias: a.dias,
                total: a.total,
                total_atrasado: a.total_atrasado,
                favorecidos: a.favorecidos,
                ultimo_aviso_em: ultimoAviso.get(a.grupoId) ?? null,
            }))
            .sort((a, b) => b.dias - a.dias);
    }

    /**
     * Alerta diário de ATRASO — dois destinatários, dois pesos:
     *  • moderação (grant moderacao/gerenciar): sabe que aquele grupo deve a
     *    quem produziu há mais de um mês, e pode intervir;
     *  • quem cuida do dinheiro do grupo (+ quem criou): recebe a cobrança
     *    com o nome de quem espera e o aviso de que o grupo está sem
     *    anunciar até pagar.
     * Dedupe por grupo a cada 6 dias (o lembrete semanal já bate na sexta;
     * este não precisa bater todo dia para obrigar — a trava faz isso).
     * Devolve quantos grupos foram alertados.
     */
    static async alertarRepassesAtrasados(): Promise<number> {
        const atrasos = await this.listarAtrasos();
        if (atrasos.length === 0) return 0;
        const moderadores = await this.moderadores();
        let alertados = 0;
        for (const a of atrasos) {
            const grupoId = a.grupo.id;
            const ja = await prisma.notificacao.findFirst({
                where: { tipo: 'repasse_atrasado', ref_id: grupoId, created_at: { gte: new Date(Date.now() - 6 * 24 * 3600_000) } },
                select: { id: true },
            });
            if (ja) continue;
            const nome = a.grupo.nome ?? 'um grupo';
            const brl = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`;
            const valor = brl(a.total_atrasado);
            const noTotal = a.total > a.total_atrasado ? ` (${brl(a.total)} devidos no total)` : '';
            const quantos = a.favorecidos.length;
            const quem = a.favorecidos.slice(0, 3).map((f) => f.nome ?? 'produtor').join(', ') + (quantos > 3 ? ` e mais ${quantos - 3}` : '');
            const vencidoEm = a.favorecidos[0]?.vencida_em ? ` (vencido em ${formatarDataSP(a.favorecidos[0].vencida_em)})` : '';

            const [grupo, grants] = await Promise.all([
                prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } }),
                prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                    where: {
                        grupo_id: grupoId, deleted_at: null, accepted_at: { not: null },
                        funcionalidade: { funcionalidade: 'financeiro' }, acesso: { acesso: 'gerenciar' },
                    },
                    select: { usuario_id: true },
                }),
            ]);
            const gestoras = new Set<string>(grants.map((g) => g.usuario_id));
            if (grupo?.created_by) gestoras.add(grupo.created_by);
            for (const alvo of gestoras) {
                await NotificacaoService.emit({
                    usuarioId: alvo,
                    tipo: 'repasse_atrasado',
                    titulo: 'Repasse atrasado — o grupo parou de vender',
                    corpo: `${nome} deve ${valor} a ${quem} há ${a.dias} dias do dia do repasse${vencidoEm}, mais que os ${ATRASO_DIAS} de tolerância${noTotal}. `
                        + 'Enquanto não pagar, o grupo não publica anúncio novo e os anúncios no ar ficam suspensos (fora da feirinha, sem compra). Pague em Repasses do grupo e anexe o comprovante.',
                    refTipo: 'grupo', refId: grupoId, grupoId,
                });
            }
            // Quem está esperando o dinheiro também fica sabendo (Termos 7.6):
            // o próprio valor, há quantos dias, e de quem cobrar. Só quem tem
            // conta — pessoa sem conta não tem sino; vale o comprovante.
            for (const f of a.favorecidos) {
                if (!f.usuario_id) continue;
                const noTotalDele = f.total > f.atrasado ? ` (${brl(f.total)} no total)` : '';
                await NotificacaoService.emit({
                    usuarioId: f.usuario_id,
                    tipo: 'quinhao_atrasado',
                    titulo: 'Seu repasse está atrasado',
                    corpo: `${nome} está há ${f.dias} dias sem repassar ${brl(f.atrasado)} do seu quinhão${noTotalDele}${f.vencida_em ? `, vencido em ${formatarDataSP(f.vencida_em)}` : ''}. `
                        + 'Quem deve é o grupo: cobre quem cuida do financeiro dele. Enquanto não pagar, o grupo fica sem vender na feirinha. '
                        + 'A Feirinha da Esquina não recebe nem guarda esse dinheiro — ela só registra. Acompanhe em Meus repasses — quando o grupo pagar, o comprovante aparece lá.',
                    refTipo: 'grupo', refId: grupoId, grupoId,
                });
            }
            for (const mod of moderadores) {
                await NotificacaoService.emit({
                    usuarioId: mod,
                    tipo: 'repasse_atraso_moderacao',
                    titulo: 'Grupo com repasse atrasado',
                    corpo: `${nome} está há ${a.dias} dias sem repassar ${valor} do quinhão a ${quantos} pessoa${quantos > 1 ? 's' : ''} (${quem})${noTotal}${vencidoEm}. Veja em Moderação → Repasses.`,
                    refTipo: 'grupo', refId: grupoId,
                });
            }
            alertados++;
        }
        return alertados;
    }

    /**
     * Alguma venda PAGA do grupo ainda deve a parte de quem produziu? Conta
     * também a que não foi entregue ou liberada: a dívida já está a caminho
     * (D147, trava de quem quer passar a "sem repasse").
     */
    static async temQuinhaoEmAberto(grupoId: string): Promise<boolean> {
        const compras = await prisma.compra.findMany({
            where: { grupo_vendedor_id: grupoId, status: { notIn: STATUS_SEM_DIVIDA }, pagamento: { pix_status: 'paid' } },
            select: { usuario_vendedor_id: true, pagamento: { select: { splits: true } }, repasses: repassesComLote },
        });
        return compras.some((c) => produtoresDoSplit(c.pagamento?.splits, c.usuario_vendedor_id).some((p) => {
            const f = favorecidoDe(p, c.usuario_vendedor_id);
            return !!f && Number(p.amount ?? 0) > 0 && !jaRepassadoA(c.repasses, f);
        }));
    }

    /**
     * D53: anunciar e aprovar pelo grupo exigem o dia do repasse definido —
     * é ele que diz a quem produziu quando recebe, e é dele que o atraso
     * conta. Sem ciclo não há vencimento, e sem vencimento a trava do D48
     * não teria de onde contar.
     */
    static async exigirCicloDefinido(grupoId: string): Promise<void> {
        const ciclo = await cicloDoGrupo(grupoId);
        if (cicloDefinido(ciclo)) return;
        // D147 (2026-12-16): "sem repasse" vale para qualquer cadastro fiscal.
        if (semRepasse(ciclo)) return;
        throw new ValidationError(
            'Defina o dia do repasse do grupo (Configurações do grupo → Dia do repasse) antes de anunciar: '
            + 'é ele que diz quando quem produziu recebe.',
        );
    }

    /** Quem cuida do dinheiro do grupo: grants financeiro/gerenciar aceitos + quem criou. */
    private static async gestorasDoGrupo(grupoId: string): Promise<Set<string>> {
        const [grupo, grants] = await Promise.all([
            prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } }),
            prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                where: {
                    grupo_id: grupoId, deleted_at: null, accepted_at: { not: null },
                    funcionalidade: { funcionalidade: 'financeiro' }, acesso: { acesso: 'gerenciar' },
                },
                select: { usuario_id: true },
            }),
        ]);
        const out = new Set<string>(grants.map((g) => g.usuario_id));
        if (grupo?.created_by) out.add(grupo.created_by);
        return out;
    }

    /** Já saiu um aviso deste tipo para esta referência desde `desde`? */
    private static async jaAvisado(tipo: string, refId: string, desde: Date, usuarioId?: string): Promise<boolean> {
        const ja = await prisma.notificacao.findFirst({
            where: { tipo, ref_id: refId, created_at: { gte: desde }, ...(usuarioId ? { usuario_id: usuarioId } : {}) },
            select: { id: true },
        });
        return !!ja;
    }

    /**
     * D53 — a ESCADA de cobrança, diária às 9h, para grupos com dia de
     * repasse definido. Olha o vencimento mais antigo em aberto (V) e manda
     * o degrau correspondente a quem cuida do dinheiro do grupo:
     *   V-2  "vence em 2 dias"      V    "venceu hoje" (+ aviso ao produtor)
     *   V+7  "vencido há uma semana" V+12 "em 3 dias o grupo para de vender"
     * V+15 é o bloqueio (alertarRepassesAtrasados). Cada degrau sai UMA vez
     * por vencimento: o dedupe é por tipo + grupo desde V-3 dias — pagou e
     * abriu outro V, a escada recomeça. Devolve quantos grupos foram avisados.
     */
    static async cobrarVencimentos(): Promise<number> {
        const candidatos = await prisma.compra.groupBy({
            by: ['grupo_vendedor_id'],
            where: {
                grupo_vendedor_id: { not: null },
                status: 'entregue',
                liberacao_prevista: { not: null, lte: new Date() },
                pagamento: { pix_status: 'paid' },
            },
        });
        const brl = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`;
        let avisados = 0;
        for (const { grupo_vendedor_id: grupoId } of candidatos) {
            if (!grupoId) continue;
            if (!cicloDefinido(await cicloDoGrupo(grupoId))) continue;
            // A escada cobra o que leva ao bloqueio — mesmo recorte do atraso.
            const pend = await this.coletarPendencias(grupoId, undefined, 'bloqueio');
            if (pend.size === 0) continue;
            let vencimento: Date | null = null;
            let total = 0;
            for (const e of pend.values()) {
                total += e.total;
                const m = maisAntiga(e.compras);
                if (m && (!vencimento || m < vencimento)) vencimento = m;
            }
            if (!vencimento || total <= 0) continue;
            const dias = diasDesde(vencimento);
            const passo = ESCADA_COBRANCA.find((p) => dias >= p.de && dias <= p.ate);
            if (!passo) continue;
            const desde = new Date(vencimento.getTime() - 3 * 24 * 3600_000);
            if (await this.jaAvisado(passo.tipo, grupoId, desde)) continue;

            const nome = (await fetchGrupoRefs([grupoId])).get(grupoId)?.nome ?? 'seu grupo';
            const favs = [...pend.values()];
            const [perfis, pessoas] = await Promise.all([
                fetchUserProfiles(favs.map((f) => f.usuario_id).filter((x): x is string => !!x)),
                this.pessoasPorId(favs.map((f) => f.pessoa_id).filter((x): x is string => !!x)),
            ]);
            const nomeDe = (f: PendenciaFavorecido) =>
                (f.pessoa_id ? pessoas.get(f.pessoa_id)?.nome : null) ?? (f.usuario_id ? perfis.get(f.usuario_id)?.nome : null) ?? f.nome ?? 'produtor';
            const quantos = favs.length;
            const quem = favs.slice(0, 3).map(nomeDe).join(', ') + (quantos > 3 ? ` e mais ${quantos - 3}` : '');
            const data = formatarDataSP(vencimento);
            const faltam = ATRASO_DIAS - dias;
            const resumo = `${brl(Math.round(total * 100) / 100)} a ${quantos} pessoa${quantos > 1 ? 's' : ''} (${quem})`;
            const [titulo, corpo] = passo.tipo === 'repasse_vence_em_breve'
                ? ['Repasse vence em 2 dias', `${nome}: ${resumo} vence ${data}, o dia do repasse do grupo. Pague em Repasses do grupo até lá e anexe o comprovante.`]
                : passo.tipo === 'repasse_vencido'
                    ? ['Repasse venceu — o grupo ainda não pagou', `${nome} tinha de repassar ${resumo} em ${data} e ainda não registrou o pagamento. Em ${faltam} dias o grupo para de vender na feirinha. Pague em Repasses do grupo.`]
                    : passo.tipo === 'repasse_vencido_7d'
                        ? ['Repasse vencido há uma semana', `${nome} está há ${dias} dias sem repassar ${resumo}, vencido em ${data}. Em ${faltam} dias o grupo para de vender na feirinha. Pague em Repasses do grupo.`]
                        : [`Em ${faltam} dias o grupo para de vender`, `${nome} está há ${dias} dias sem repassar ${resumo}, vencido em ${data}. Se nada for registrado em ${faltam} dias, os anúncios do grupo saem da feirinha e o checkout recusa. Pague em Repasses do grupo.`];
            for (const alvo of await this.gestorasDoGrupo(grupoId)) {
                await NotificacaoService.emit({ usuarioId: alvo, tipo: passo.tipo, titulo, corpo, refTipo: 'grupo', refId: grupoId, grupoId });
            }
            // Quem espera o dinheiro fica sabendo no dia em que venceu (uma vez
            // por vencimento) — com o valor DELE, e de quem cobrar.
            if (passo.tipo === 'repasse_vencido') {
                for (const f of favs) {
                    if (!f.usuario_id) continue;
                    if (await this.jaAvisado('quinhao_vencido', grupoId, desde, f.usuario_id)) continue;
                    await NotificacaoService.emit({
                        usuarioId: f.usuario_id,
                        tipo: 'quinhao_vencido',
                        titulo: 'Seu repasse venceu',
                        corpo: `${nome} tinha de repassar ${brl(Math.round(f.total * 100) / 100)} do seu quinhão em ${data} e ainda não registrou o pagamento. `
                            + `Quem deve é o grupo: cobre quem cuida do financeiro dele. Se nada for registrado em ${ATRASO_DIAS} dias, o grupo para de vender na feirinha. `
                            + 'Acompanhe em Meus repasses.',
                        refTipo: 'grupo', refId: grupoId, grupoId,
                    });
                }
            }
            avisados++;
        }
        return avisados;
    }

    /**
     * D91 — aviso ÚNICO a quem recebe, AVISO_CONTESTACAO_DIAS_ANTES dias antes
     * de o prazo de contestação fechar. Não pede confirmação: só diz que a
     * porta vai fechar. Uma vez por comprovante vigente (comprovante novo
     * reabre o prazo e, a seu tempo, avisa de novo). Pessoa sem conta não
     * tem sino.
     */
    static async avisarPrazoContestacao(): Promise<number> {
        const agora = Date.now();
        const lotes = await prisma.grupoRepasseLote.findMany({
            where: {
                confirmado_em: null, substituido_por: null,
                comprovantes: { some: { rejeitado_em: null, enviado_em: { lte: new Date(agora - (PRAZO_CONTESTACAO_DIAS - AVISO_CONTESTACAO_DIAS_ANTES) * DIA_MS) } } },
            },
            select: {
                id: true, grupo_id: true, produtor_id: true, valor: true,
                pessoa: { select: { usuario_id: true } },
                comprovantes: { select: { rejeitado_em: true, enviado_em: true } },
            },
        });
        const brl = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`;
        let avisados = 0;
        for (const l of lotes) {
            const uid = l.produtor_id ?? l.pessoa?.usuario_id ?? null;
            if (!uid) continue;
            const ate = contestarAte({ confirmado_em: null, comprovantes: l.comprovantes });
            if (!ate) continue;
            const falta = ate.getTime() - agora;
            if (falta <= 0 || falta > AVISO_CONTESTACAO_DIAS_ANTES * DIA_MS) continue;
            const desde = new Date(ate.getTime() - PRAZO_CONTESTACAO_DIAS * DIA_MS);
            if (await this.jaAvisado('repasse_contestar_prazo', l.id, desde, uid)) continue;
            const nome = (await fetchGrupoRefs([l.grupo_id])).get(l.grupo_id)?.nome ?? 'o grupo';
            await NotificacaoService.emit({
                usuarioId: uid,
                tipo: 'repasse_contestar_prazo',
                titulo: 'Prazo para contestar o repasse está acabando',
                corpo: `${nome} registrou ${brl(decToNum(l.valor) ?? 0)} para você, com comprovante. Se o Pix chegou, não precisa fazer nada. `
                    + `Se não chegou, avise em Meus repasses até ${formatarDataSP(ate)} — depois disso o repasse fica encerrado como pago.`,
                refTipo: 'grupo_repasse_lote', refId: l.id, grupoId: l.grupo_id,
            });
            avisados++;
        }
        return avisados;
    }

    /**
     * D53 — o "i" da tela de repasses: a política do grupo, gerada do que o
     * código faz (as mesmas constantes que disparam os avisos), com quem
     * responde hoje pelo repasse. Qualquer membro com financeiro/visualizar.
     */
    static async politica(grupoId: string, viewerId: string) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        const [grupo, grants] = await Promise.all([
            prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true, created_at: true, repasse_ciclo: true, repasse_dia: true } }),
            prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                where: {
                    grupo_id: grupoId, deleted_at: null, accepted_at: { not: null },
                    funcionalidade: { funcionalidade: 'financeiro' }, acesso: { acesso: 'gerenciar' },
                },
                orderBy: { granted_at: 'asc' },
                select: { usuario_id: true, granted_by: true, granted_at: true, accepted_at: true },
            }),
        ]);
        if (!grupo) throw new NotFoundError('Grupo');
        const ids = [grupo.created_by, ...grants.map((g) => g.usuario_id), ...grants.map((g) => g.granted_by)].filter((x): x is string => !!x);
        const perfis = await fetchUserProfiles(ids);
        const pessoa = (id: string | null) => (id ? { usuario_id: id, nome: perfis.get(id)?.nome ?? null, username_slug: perfis.get(id)?.username_slug ?? null } : null);
        const responsaveis = [
            ...(grupo.created_by ? [{ ...pessoa(grupo.created_by)!, papel: 'criador' as const, desde: grupo.created_at, concedido_por: null as ReturnType<typeof pessoa> }] : []),
            ...grants
                .filter((g) => g.usuario_id !== grupo.created_by)
                .map((g) => ({ ...pessoa(g.usuario_id)!, papel: 'financeiro' as const, desde: g.accepted_at ?? g.granted_at, concedido_por: pessoa(g.granted_by) })),
        ];
        const ciclo: CicloRepasse = { repasse_ciclo: grupo.repasse_ciclo, repasse_dia: grupo.repasse_dia };
        return {
            ciclo: {
                repasse_ciclo: grupo.repasse_ciclo,
                repasse_dia: grupo.repasse_dia,
                definido: cicloDefinido(ciclo),
                sem_repasse: semRepasse(ciclo),
                descricao: descreverCiclo(ciclo),
                proximo_vencimento: proximoVencimento(ciclo),
            },
            tolerancia_dias: ATRASO_DIAS,
            prazo_contestacao_dias: PRAZO_CONTESTACAO_DIAS,
            responsaveis,
            avisos: {
                gestora: [
                    ...ESCADA_COBRANCA.map((p) => ({ tipo: p.tipo, quando: p.rotulo })),
                    { tipo: 'repasse_atrasado', quando: `${ATRASO_DIAS} dias depois do vencimento: o grupo para de vender até pagar a parcela vencida` },
                    { tipo: 'repasse_comprovante_rejeitado', quando: 'quando quem recebe marca um comprovante como inválido (a pendência reabre; como o comprovante foi enviado, isso não trava o grupo)' },
                    { tipo: 'repasse_nao_recebido', quando: 'quando quem recebe diz que não recebeu um repasse registrado sem comprovante (a dívida volta a contar para o bloqueio)' },
                    { tipo: 'repasse_confirmado', quando: 'quando quem recebe confirma o recebimento (opcional — o comprovante anexado já vale como pago)' },
                ],
                produtor: [
                    { tipo: 'quinhao_vencido', quando: 'no dia do repasse, se o grupo não registrou o pagamento' },
                    { tipo: 'repasse_pago', quando: 'quando o grupo registra o pagamento' },
                    { tipo: 'repasse_comprovante', quando: 'quando o grupo anexa um comprovante depois de registrar o pagamento' },
                    { tipo: 'repasse_contestar_prazo', quando: `${AVISO_CONTESTACAO_DIAS_ANTES} dias antes de acabar o prazo de ${PRAZO_CONTESTACAO_DIAS} dias para contestar um repasse com comprovante` },
                    { tipo: 'quinhao_atrasado', quando: `${ATRASO_DIAS} dias depois do vencimento, quando o grupo para de vender` },
                ],
                moderacao: [
                    { tipo: 'repasse_atraso_moderacao', quando: `${ATRASO_DIAS} dias depois do vencimento` },
                ],
            },
            canais: ['sino no app', 'notificação no celular (se ativada)', 'e-mail (com link para parar de receber)'],
            hora_dos_avisos: '9h de Brasília',
        };
    }

    /** Contas com grant de plataforma moderacao/gerenciar (mesma régua do requireGrant). */
    private static async moderadores(): Promise<string[]> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a) return [];
        const rows = await prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
            select: { usuario_id: true },
        });
        return [...new Set(rows.map((r) => r.usuario_id))];
    }

    /**
     * Lembrete semanal de repasses a fazer, para quem cuida do dinheiro do
     * grupo. Não cria regra nenhuma — a venda liberada continua pagável a
     * qualquer momento; isto só dá ritmo, que é o que o produtor sente falta
     * ("recebo toda sexta") sem prender dinheiro que já é dele.
     *
     * Destinatários: quem tem `financeiro / gerenciar` aceito, mais quem criou
     * o grupo (que gerencia por definição, sem precisar de grant).
     *
     * Devolve quantos grupos foram lembrados.
     */
    static async lembrarRepassesPendentes(): Promise<number> {
        // Grupos com ao menos uma venda liberada e paga — o filtro fino (quinhão
        // sem repasse) sai da agregação, mas isto já descarta a maioria.
        const candidatos = await prisma.compra.groupBy({
            by: ['grupo_vendedor_id'],
            where: {
                grupo_vendedor_id: { not: null },
                status: 'entregue',
                liberacao_prevista: { not: null, lte: new Date() },
                pagamento: { pix_status: 'paid' },
            },
        });

        let lembrados = 0;
        for (const { grupo_vendedor_id: grupoId } of candidatos) {
            if (!grupoId) continue;
            // D53: grupo com dia de repasse definido é cobrado pela escada do
            // vencimento (cobrarVencimentos) — o lembrete de sexta é só para o
            // legado sem ciclo, senão o mesmo grupo levaria dois avisos no dia.
            if (cicloDefinido(await cicloDoGrupo(grupoId))) continue;

            // Dedupe por grupo: uma vez por semana, mesmo que o serviço reinicie
            // ou o tick rode duas vezes no mesmo dia.
            const ja = await prisma.notificacao.findFirst({
                where: {
                    tipo: 'repasse_lembrete',
                    ref_id: grupoId,
                    created_at: { gte: new Date(Date.now() - 6 * 24 * 3600_000) },
                },
                select: { id: true },
            });
            if (ja) continue;

            const porProdutor = await this.coletarPendencias(grupoId);
            if (porProdutor.size === 0) continue;
            const total = Math.round(
                [...porProdutor.values()].reduce((s, e) => s + e.total, 0) * 100,
            ) / 100;
            if (total <= 0) continue;

            const [grupo, grants] = await Promise.all([
                prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } }),
                prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                    where: {
                        grupo_id: grupoId,
                        deleted_at: null,
                        accepted_at: { not: null },
                        funcionalidade: { funcionalidade: 'financeiro' },
                        acesso: { acesso: 'gerenciar' },
                    },
                    select: { usuario_id: true },
                }),
            ]);
            const alvos = new Set<string>(grants.map((g) => g.usuario_id));
            if (grupo?.created_by) alvos.add(grupo.created_by);
            if (alvos.size === 0) continue;

            const grupos = await fetchGrupoRefs([grupoId]);
            const nome = grupos.get(grupoId)?.nome ?? 'seu grupo';
            const quantos = porProdutor.size;
            for (const alvo of alvos) {
                await NotificacaoService.emit({
                    usuarioId: alvo,
                    tipo: 'repasse_lembrete',
                    titulo: 'Repasses a fazer',
                    corpo: `R$ ${total.toFixed(2).replace('.', ',')} a repassar para ${quantos} produtor${quantos > 1 ? 'es' : ''} de ${nome} — veja em Repasses do grupo.`,
                    refTipo: 'grupo',
                    refId: grupoId,
                    grupoId: grupoId,
                });
            }
            lembrados++;
        }
        return lembrados;
    }

    /**
     * Registra o pagamento de um LOTE: valida cada compra (do grupo, liberada,
     * quinhão do produtor sem repasse) e cria lote + linhas de repasse numa
     * transação — a idempotência vem da UNIQUE (compra × favorecido) do
     * ledger. O valor é SEMPRE recalculado dos splits congelados, nunca aceito
     * do cliente.
     */
    static async pagar(
        grupoId: string,
        adminId: string,
        input: { produtor_id?: string | null; pessoa_id?: string | null; compra_ids: string[]; observacao?: string | null; papel?: PapelRepasse },
    ) {
        await this.exigirGrant(grupoId, adminId, 'gerenciar');
        const { compra_ids: compraIds } = input;
        const papel: PapelRepasse = input.papel === 'entrega' ? 'entrega' : 'produtor';
        // D42: favorecido = pessoa do grupo (com ou sem conta) ou, no legado, a
        // conta. Com pessoa, a conta do lote é a VINCULADA a ela (pode ser nula).
        const pessoaId = typeof input.pessoa_id === 'string' && input.pessoa_id ? input.pessoa_id : null;
        let produtorId: string | null = typeof input.produtor_id === 'string' && input.produtor_id ? input.produtor_id : null;
        let pessoaNome: string | null = null;
        if (pessoaId) {
            if (papel === 'entrega') throw new ValidationError('Repasse de entrega é para quem entregou — uma conta, não uma pessoa sem conta');
            const pessoa = await prisma.grupoPessoa.findFirst({
                where: { id: pessoaId, grupo_id: grupoId },
                select: { id: true, nome: true, usuario_id: true, usuario: { select: { usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } } },
            });
            if (!pessoa) throw new ValidationError('Pessoa não é deste grupo');
            produtorId = pessoa.usuario_id;
            pessoaNome = pessoa.usuario?.usuario_nomes[0]?.nome ?? pessoa.nome;
        }
        if ((!produtorId && !pessoaId) || !Array.isArray(compraIds) || compraIds.length === 0) {
            throw new ValidationError('Informe o favorecido e ao menos uma compra');
        }
        const favorecido: Favorecido = { key: pessoaId ? `p:${pessoaId}` : `u:${produtorId}`, usuario_id: produtorId, pessoa_id: pessoaId, nome: pessoaNome, pix_key: null };
        const agora = new Date();
        const compras = await prisma.compra.findMany({
            where: { id: { in: compraIds }, grupo_vendedor_id: grupoId },
            select: {
                id: true, status: true, usuario_vendedor_id: true, liberacao_prevista: true,
                frete_metodo: true, frete_valor: true, frete_custo_real: true, frete_custo_pago_por: true,
                pagamento: { select: { pix_status: true, splits: true } },
                repasses: {
                    select: {
                        id: true, usuario_id: true, pessoa_id: true, papel: true, lote_id: true,
                        lote: { select: { confirmado_em: true, contestado_em: true, comprovantes: { select: { rejeitado_em: true, enviado_em: true } } } },
                    },
                },
                eventos: {
                    where: { acao: 'entregar' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { ator_id: true },
                },
            },
        });
        if (compras.length !== compraIds.length) throw new ValidationError('Alguma compra não existe ou não é deste grupo');

        // D53: linha de repasse de um lote CONTESTADO (comprovante recusado,
        // sem confirmação) — ao pagar de novo, a linha muda para o lote novo em
        // vez de nascer outra (a UNIQUE por compra+favorecido impede a dupla).
        const linhas: Array<{ compra_id: string; valor: number; pix_key: string | null; repasse_contestado_id?: string; lote_contestado_id?: string | null }> = [];
        // A chave do entregador vem do perfil (o produtor tem a dele congelada
        // no split da venda; a entrega não tem onde guardar).
        const pixDoEntregador = papel === 'entrega' && produtorId
            ? (await prisma.usuario.findUnique({ where: { id: produtorId }, select: { pix_key: true } }))?.pix_key ?? null
            : null;
        for (const c of compras) {
            if (c.pagamento?.pix_status !== 'paid') throw new ValidationError(`Compra ${c.id.slice(0, 8)} ainda não paga`);
            if (c.status !== 'entregue') throw new ValidationError(`Compra ${c.id.slice(0, 8)} ainda não entregue`);
            if (!c.liberacao_prevista || c.liberacao_prevista > agora) {
                throw new ValidationError(`Compra ${c.id.slice(0, 8)} ainda na janela de arrependimento (CDC art. 49)`);
            }
            // Produtor: cada produtor recebe seu quinhão uma vez — o bloqueio é
            // por favorecido. Entrega: o frete é um custo ÚNICO da compra — um
            // repasse de entrega já pago (a quem for) bloqueia qualquer outro,
            // senão reverter + re-entregar por outro membro pagaria o mesmo
            // frete duas vezes. O índice parcial uq_repasse_entrega_unica
            // garante o mesmo no banco.
            const jaRepassado = papel === 'entrega'
                ? c.repasses.some((r) => r.papel === 'entrega')
                : jaRepassadoA(c.repasses, favorecido);
            if (jaRepassado) {
                throw new ValidationError(
                    papel === 'entrega'
                        ? `Compra ${c.id.slice(0, 8)} já tem repasse de entrega`
                        : `Compra ${c.id.slice(0, 8)} já tem repasse para este produtor`,
                );
            }

            if (papel === 'entrega') {
                // Delivery: o frete da entrega. Correios: só a postagem paga
                // DO BOLSO do membro, e o que se repassa é o que ele pagou no
                // balcão (reembolso), não o frete cobrado do comprador.
                const postagemDoBolso = c.frete_metodo === 'correios' && c.frete_custo_pago_por === 'membro';
                if (c.frete_metodo !== 'local' && !postagemDoBolso) {
                    throw new ValidationError(
                        c.frete_metodo === 'correios'
                            ? `Compra ${c.id.slice(0, 8)}: postagem paga com dinheiro do grupo — nada a reembolsar`
                            : `Compra ${c.id.slice(0, 8)} não é Delivery nem postagem — não gera repasse de entrega`,
                    );
                }
                if (c.eventos[0]?.ator_id !== produtorId) {
                    throw new ValidationError(`Compra ${c.id.slice(0, 8)} não foi entregue por esta pessoa`);
                }
                const valor = (postagemDoBolso ? decToNum(c.frete_custo_real) : decToNum(c.frete_valor)) ?? 0;
                if (valor <= 0) throw new ValidationError(`Compra ${c.id.slice(0, 8)} não tem frete a repassar`);
                linhas.push({ compra_id: c.id, valor, pix_key: pixDoEntregador });
                continue;
            }

            const sp: any = c.pagamento?.splits ?? {};
            const alvo = produtoresDoSplit(sp, c.usuario_vendedor_id).find((p) => favorecidoDe(p, c.usuario_vendedor_id)?.key === favorecido.key);
            const valor = Number(alvo?.amount ?? 0);
            if (!alvo || valor <= 0) throw new ValidationError(`Compra ${c.id.slice(0, 8)} não tem quinhão deste produtor`);
            const contestado = c.repasses.find((r) => repasseDe(r, favorecido) && loteContestado(r.lote));
            linhas.push({ compra_id: c.id, valor, pix_key: alvo.pix_key ?? null, repasse_contestado_id: contestado?.id, lote_contestado_id: contestado?.lote_id ?? null });
        }
        const total = Math.round(linhas.reduce((s, l) => s + l.valor, 0) * 100) / 100;

        // Copia-e-cola do lote, congelado no ato do pagamento (auditoria) —
        // MESMOS insumos do QR exibido em pendencias() (chave = última não
        // nula das linhas, valor = total, nome do favorecido), então o que se
        // arquiva é byte a byte o que o admin tinha na tela ao pagar.
        const pixKeyLote = linhas.reduce<string | null>((acc, l) => l.pix_key ?? acc, null);
        const qrCodeText = pixKeyLote
            ? PixManualService.montarCopiaCola({
                  chave: pixKeyLote,
                  valor: total,
                  nome: pessoaNome ?? (produtorId ? (await fetchUserProfiles([produtorId])).get(produtorId)?.nome ?? null : null),
              })
            : null;

        const lote = await prisma.$transaction(async (tx) => {
            const novo = await tx.grupoRepasseLote.create({
                data: {
                    grupo_id: grupoId,
                    produtor_id: produtorId,
                    pessoa_id: pessoaId,
                    valor: total,
                    observacao: input.observacao ?? null,
                    pago_por: adminId,
                    papel,
                    qr_code_text: qrCodeText,
                },
            });
            for (const l of linhas) {
                if (l.repasse_contestado_id) {
                    // Só reaponta a linha se ela AINDA está no lote contestado
                    // que lemos: dois "pagar de novo" juntos criavam dois lotes
                    // e o primeiro ficava órfão (valor cheio, nenhuma linha).
                    // 0 linhas = alguém pagou primeiro; desfaz este lote inteiro.
                    const { count } = await tx.repasse.updateMany({
                        where: { id: l.repasse_contestado_id, lote_id: l.lote_contestado_id ?? null },
                        data: { valor: l.valor, pix_key: l.pix_key, pago_por: adminId, pago_em: agora, lote_id: novo.id },
                    });
                    if (count !== 1) throw new ValidationError('Este repasse acabou de ser pago de novo por outra pessoa — atualize a tela');
                    continue;
                }
                await tx.repasse.create({
                    data: {
                        compra_id: l.compra_id,
                        usuario_id: produtorId,
                        pessoa_id: pessoaId,
                        valor: l.valor,
                        pix_key: l.pix_key,
                        metodo: 'grupo_pix_manual',
                        pago_por: adminId,
                        lote_id: novo.id,
                        papel,
                    },
                });
            }
            // Lote contestado que ficou SEM linha nenhuma foi substituído por
            // este: vira histórico (sai das listas) e seus comprovantes
            // recusados passam a aparecer aqui como "de um pagamento anterior".
            // Sem isso ele ficava órfão — 0 vendas, confirmação travada para
            // sempre — e seguia em Meus repasses como se fosse um lote a mais.
            const antigos = [...new Set(linhas.map((l) => l.lote_contestado_id).filter((id): id is string => !!id))];
            for (const antigoId of antigos) {
                const restantes = await tx.repasse.count({ where: { lote_id: antigoId } });
                if (restantes === 0) await tx.grupoRepasseLote.update({ where: { id: antigoId }, data: { substituido_por: novo.id } });
            }
            return novo;
        });

        // PNG do QR no bucket privado + pointer — fora da transação, best-effort
        // (falha de armazenamento não desfaz o repasse; fica o texto).
        if (qrCodeText) {
            const key = await PixQrArquivoService.arquivar({ pasta: 'repasses', id: lote.id, copiaCola: qrCodeText });
            if (key) {
                await prisma.grupoRepasseLote
                    .update({ where: { id: lote.id }, data: { qr_code_key: key } })
                    .catch((err: any) => console.error(`[GrupoRepasse] QR arquivado mas pointer não gravado (lote=${lote.id}): ${err?.message}`));
            }
        }

        const grupos = await fetchGrupoRefs([grupoId]);
        // Pessoa sem conta: ninguém para avisar — a gestora anexa o comprovante.
        if (produtorId) await NotificacaoService.emit({
            usuarioId: produtorId,
            tipo: 'repasse_pago',
            titulo: 'Repasse do grupo a caminho',
            corpo: papel === 'entrega'
                ? `R$ ${total.toFixed(2).replace('.', ',')} de ${grupos.get(grupoId)?.nome ?? 'seu grupo'} pelo frete de ${linhas.length} entrega${linhas.length > 1 ? 's' : ''} — confira sua conta. Se o Pix não chegar, avise em Meus repasses.`
                : `R$ ${total.toFixed(2).replace('.', ',')} de ${grupos.get(grupoId)?.nome ?? 'seu grupo'} (${linhas.length} venda${linhas.length > 1 ? 's' : ''}) — confira sua conta. Se o Pix não chegar, avise em Meus repasses.`,
            refTipo: 'grupo_repasse_lote',
            refId: lote.id,
            grupoId: grupoId,
            createdBy: adminId,
        });
        return this.serializarLote(lote.id, adminId);
    }

    /** Anexa comprovante ao lote — append-only, só até o lote selar (confirmação, ou prazo de contestação vencido). */
    static async anexarComprovante(loteId: string, adminId: string, imagemId: string) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: {
                id: true, grupo_id: true, produtor_id: true, confirmado_em: true, valor: true, pago_em: true,
                comprovantes: { select: { rejeitado_em: true, enviado_em: true } },
            },
        });
        if (!lote) throw new NotFoundError('Repasse');
        await this.exigirGrant(lote.grupo_id, adminId, 'gerenciar');
        if (lote.confirmado_em) throw new ValidationError('O produtor já confirmou — o conjunto de comprovantes está selado');
        if (prazoContestacaoEncerrado(lote)) {
            throw new ValidationError(`O prazo de ${PRAZO_CONTESTACAO_DIAS} dias para contestar terminou — o repasse está encerrado e o conjunto de comprovantes, selado`);
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, file_size: true, mime_type: true } });
        if (!img) throw new NotFoundError('Imagem');
        if (img.uploaded_by !== adminId) throw new ForbiddenError('A imagem não é um upload seu');
        // Reenvio do MESMO arquivo logo em seguida: no celular, pelo túnel, a
        // conexão cai enquanto o servidor modera a imagem (uns 8 s), o app
        // mostra "falha" e a gestora manda de novo — e o lote ficava com o
        // comprovante em dobro (02/11/2026). Mesmo lote, mesma pessoa, mesmo
        // tamanho e tipo, nos últimos 15 min, não recusado → já está anexado:
        // o upload novo é descartado e o lote volta como está. Linha de
        // imagem sem tamanho (fixture) não tem como comparar e segue normal.
        if (img.file_size != null) {
            const recentes = await prisma.grupoRepasseComprovante.findMany({
                where: { lote_id: loteId, rejeitado_em: null, imagem_id: { not: imagemId }, enviado_em: { gte: new Date(Date.now() - 15 * 60 * 1000) } },
                select: { imagem_id: true },
            });
            if (recentes.length > 0) {
                const igual = await prisma.imagem.findFirst({
                    where: { id: { in: recentes.map((c) => c.imagem_id) }, uploaded_by: adminId, file_size: img.file_size, mime_type: img.mime_type },
                    select: { id: true },
                });
                if (igual) {
                    console.info(`[GrupoRepasse] Comprovante repetido ignorado: lote=${loteId} imagem=${imagemId} igual=${igual.id}`);
                    await ImageService.descartarUploadPrivado(imagemId);
                    return this.serializarLote(loteId, adminId);
                }
            }
        }
        const primeiro = (await prisma.grupoRepasseComprovante.count({ where: { lote_id: loteId } })) === 0;
        await prisma.grupoRepasseComprovante.create({ data: { lote_id: loteId, imagem_id: imagemId } });
        // Avisa o produtor que o comprovante chegou — EXCETO no fluxo
        // "pagar + anexar num passo só" (primeiro comprovante logo após o
        // pagamento), onde o aviso `repasse_pago` acabou de sair e um segundo
        // sino no mesmo segundo seria ruído. Anexos posteriores (comprovante
        // recusado → um novo, ou o admin que pagou antes e anexou depois)
        // avisam sempre: é o que o produtor está esperando para conferir.
        const logoAposPagar = primeiro && Date.now() - lote.pago_em.getTime() < 5 * 60 * 1000;
        // Pessoa sem conta (D42) não tem para quem avisar.
        if (!logoAposPagar && lote.produtor_id) {
            const grupos = await fetchGrupoRefs([lote.grupo_id]);
            const valor = Number(lote.valor);
            await NotificacaoService.emit({
                usuarioId: lote.produtor_id,
                tipo: 'repasse_comprovante',
                titulo: primeiro ? 'Comprovante do repasse anexado' : 'Novo comprovante do repasse',
                corpo: `R$ ${valor.toFixed(2).replace('.', ',')} de ${grupos.get(lote.grupo_id)?.nome ?? 'seu grupo'} — o comprovante do Pix foi anexado e o repasse conta como pago. Se o dinheiro não chegou, marque o comprovante como inválido em Meus repasses em até ${PRAZO_CONTESTACAO_DIAS} dias.`,
                refTipo: 'grupo_repasse_lote',
                refId: loteId,
                grupoId: lote.grupo_id,
                createdBy: adminId,
            });
        }
        return this.serializarLote(loteId, adminId);
    }

    /** D42: a conta favorecida do lote — a do lote ou a vinculada à pessoa. */
    private static ehFavorecido(lote: { produtor_id: string | null; pessoa?: { usuario_id: string | null } | null }, userId: string): boolean {
        return lote.produtor_id === userId || lote.pessoa?.usuario_id === userId;
    }

    /**
     * Confirmação do produtor: só ele, uma vez — sela os comprovantes.
     * OPCIONAL desde 2026-11-10: o lote com comprovante já conta como pago;
     * serve para dar baixa num lote sem comprovante (Pix combinado por fora).
     */
    static async confirmar(loteId: string, produtorId: string) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, confirmado_em: true, pago_por: true, valor: true, pessoa: { select: { usuario_id: true } } },
        });
        if (!lote) throw new NotFoundError('Repasse');
        if (!this.ehFavorecido(lote, produtorId)) throw new ForbiddenError('Só o produtor favorecido confirma o recebimento');
        if (lote.confirmado_em) throw new ValidationError('Repasse já confirmado');
        // Comprovante recusado trava a confirmação até chegar um novo: quem
        // disse "essa prova não serve" não pode, no toque seguinte, dar a
        // mesma prova por boa. Lote sem comprovante nenhum segue confirmável —
        // é o caso de quem combinou o Pix por fora e só quer dar baixa.
        const [total, validos] = await Promise.all([
            prisma.grupoRepasseComprovante.count({ where: { lote_id: loteId } }),
            prisma.grupoRepasseComprovante.count({ where: { lote_id: loteId, rejeitado_em: null } }),
        ]);
        if (total > 0 && validos === 0) {
            throw new ValidationError(
                'Você marcou o comprovante como inválido — aguarde o grupo anexar um novo para confirmar o recebimento',
            );
        }
        // Condição no UPDATE: dois toques juntos avisavam o grupo em dobro.
        const { count } = await prisma.grupoRepasseLote.updateMany({ where: { id: loteId, confirmado_em: null }, data: { confirmado_em: new Date() } });
        if (count === 0) throw new ValidationError('Repasse já confirmado');
        const perfis = await fetchUserProfiles([produtorId]);
        await NotificacaoService.emit({
            usuarioId: lote.pago_por,
            tipo: 'repasse_confirmado',
            titulo: 'Repasse confirmado',
            corpo: `${perfis.get(produtorId)?.nome ?? 'O produtor'} confirmou o recebimento de R$ ${(decToNum(lote.valor) ?? 0).toFixed(2).replace('.', ',')}.`,
            refTipo: 'grupo_repasse_lote',
            refId: loteId,
            grupoId: lote.grupo_id,
            createdBy: produtorId,
        });
        return this.serializarLote(loteId, produtorId);
    }

    /**
     * "Não recebi": o favorecido contesta um lote que NÃO tem comprovante
     * próprio para recusar — a gestora registrou o pagamento, nada caiu. Só
     * ele, só enquanto não confirmou. Com comprovante em avaliação a saída é
     * recusá-lo (rejeitarComprovante), não isto. A dívida volta às pendências;
     * a gestora é avisada para anexar o comprovante (que, não recusado,
     * levanta a contestação) ou pagar de novo. Confirmar depois também vale:
     * o dinheiro pode cair sem comprovante nenhum.
     */
    static async contestar(loteId: string, produtorId: string, motivo?: string | null) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: {
                id: true, produtor_id: true, confirmado_em: true, contestado_em: true, pago_por: true, grupo_id: true, valor: true,
                pessoa: { select: { usuario_id: true } },
                comprovantes: { select: { rejeitado_em: true, enviado_em: true } },
            },
        });
        if (!lote) throw new NotFoundError('Repasse');
        if (!this.ehFavorecido(lote, produtorId)) throw new ForbiddenError('Só o produtor favorecido pode contestar o repasse');
        if (lote.confirmado_em) throw new ValidationError('Repasse já confirmado');
        if (lote.comprovantes.some((c) => !c.rejeitado_em)) {
            throw new ValidationError('Há um comprovante em avaliação — se ele não serve, marque-o como inválido');
        }
        if (loteContestado(lote)) throw new ValidationError('Você já disse que não recebeu — o grupo foi avisado');

        // O motivo cortado em 500 vale para o banco E para o aviso (antes ia
        // inteiro para o sino, o push e o e-mail).
        motivo = typeof motivo === 'string' ? motivo.trim().slice(0, 500) || null : null;
        // Condição no UPDATE: só contesta se ninguém confirmou nem contestou
        // desde a leitura acima (dois toques juntos avisavam em dobro).
        const { count } = await prisma.grupoRepasseLote.updateMany({
            where: { id: loteId, confirmado_em: null, contestado_em: lote.contestado_em },
            data: { contestado_em: new Date(), contestado_motivo: motivo },
        });
        if (count === 0) throw new ValidationError('Você já disse que não recebeu — o grupo foi avisado');
        const perfis = await fetchUserProfiles([produtorId]);
        await NotificacaoService.emit({
            usuarioId: lote.pago_por,
            tipo: 'repasse_nao_recebido',
            titulo: 'Repasse não recebido',
            corpo: `${perfis.get(produtorId)?.nome ?? 'O produtor'} diz que não recebeu R$ ${(decToNum(lote.valor) ?? 0).toFixed(2).replace('.', ',')}${motivo ? `: ${motivo}` : ''}. Anexe o comprovante do Pix ou pague de novo — a dívida voltou a contar.`,
            refTipo: 'grupo_repasse_lote',
            refId: loteId,
            createdBy: produtorId,
            grupoId: lote.grupo_id,
        });
        return this.serializarLote(loteId, produtorId);
    }

    /**
     * O produtor marca um comprovante como inválido (errado/ilegível, ou o
     * dinheiro não chegou). É a CONTESTAÇÃO do lote com comprovante: sem
     * outro comprovante válido, o lote deixa de contar como pago e o quinhão
     * volta às pendências. Só ele, só enquanto o lote não foi confirmado. O admin é
     * avisado para anexar um comprovante correto (append-only). Não desfaz o
     * lote — o dinheiro já foi (ou não) enviado por fora; isto só sinaliza que
     * a prova anexada não serve.
     */
    static async rejeitarComprovante(loteId: string, comprovanteId: string, produtorId: string, motivo?: string | null) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: {
                id: true, produtor_id: true, confirmado_em: true, pago_por: true, grupo_id: true, pessoa: { select: { usuario_id: true } },
                comprovantes: { select: { rejeitado_em: true, enviado_em: true } },
            },
        });
        if (!lote) throw new NotFoundError('Repasse');
        if (!this.ehFavorecido(lote, produtorId)) throw new ForbiddenError('Só o produtor favorecido pode marcar um comprovante como inválido');
        if (lote.confirmado_em) throw new ValidationError('Repasse já confirmado — os comprovantes estão selados');
        if (prazoContestacaoEncerrado(lote)) {
            throw new ValidationError(`O prazo de ${PRAZO_CONTESTACAO_DIAS} dias para contestar este repasse terminou — fale com o grupo`);
        }

        const comp = await prisma.grupoRepasseComprovante.findFirst({
            where: { id: comprovanteId, lote_id: loteId },
            select: { id: true, rejeitado_em: true },
        });
        if (!comp) throw new NotFoundError('Comprovante');
        if (comp.rejeitado_em) throw new ValidationError('Este comprovante já foi marcado como inválido');

        motivo = typeof motivo === 'string' ? motivo.trim().slice(0, 500) || null : null;
        const { count } = await prisma.grupoRepasseComprovante.updateMany({
            where: { id: comprovanteId, rejeitado_em: null },
            data: { rejeitado_em: new Date(), rejeitado_por: produtorId, motivo },
        });
        if (count === 0) throw new ValidationError('Este comprovante já foi marcado como inválido');

        const perfis = await fetchUserProfiles([produtorId]);
        await NotificacaoService.emit({
            usuarioId: lote.pago_por,
            tipo: 'repasse_comprovante_rejeitado',
            titulo: 'Comprovante recusado',
            corpo: `${perfis.get(produtorId)?.nome ?? 'O produtor'} marcou um comprovante como inválido${motivo ? `: ${motivo}` : ''}. Anexe um comprovante correto.`,
            refTipo: 'grupo_repasse_lote',
            refId: loteId,
            createdBy: produtorId,
            grupoId: lote.grupo_id,
        });
        return this.serializarLote(loteId, produtorId);
    }

    /** Lotes do grupo (visão do admin financeiro). */
    static async listar(grupoId: string, viewerId: string) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        const lotes = await prisma.grupoRepasseLote.findMany({
            // Lote substituído (pago de novo após contestação) é histórico do
            // lote novo, não um lote a mais na lista.
            where: { grupo_id: grupoId, substituido_por: null },
            orderBy: { pago_em: 'desc' },
            take: 60,
            select: { id: true },
        });
        return Promise.all(lotes.map((l) => this.serializarLote(l.id, viewerId)));
    }

    /** Lotes DO produtor logado (visão pessoal — é aqui que ele contesta, se o dinheiro não chegou). */
    static async meus(produtorId: string, grupoId: string | null = null) {
        // Repasses são assunto da lente de GRUPO: sem contexto de grupo não há
        // o que listar (a lente pessoal não mostra nada de grupo), e com
        // contexto a lista é só dos lotes DAQUELE grupo para este usuário.
        if (!grupoId) return [];
        const lotes = await prisma.grupoRepasseLote.findMany({
            // D42: lotes da conta OU da pessoa vinculada à conta.
            where: { grupo_id: grupoId, substituido_por: null, OR: [{ produtor_id: produtorId }, { pessoa: { usuario_id: produtorId } }] },
            orderBy: { pago_em: 'desc' },
            take: 60,
            select: { id: true },
        });
        return Promise.all(lotes.map((l) => this.serializarLote(l.id, produtorId)));
    }

    /**
     * Bytes de um comprovante do lote, pelo proxy autenticado (objeto privado,
     * sem URL pública). Quem pode: o produtor favorecido ou quem tem
     * `financeiro / visualizar` no grupo. Cada leitura fica logada.
     */
    static async comprovanteArquivo(loteId: string, imagemId: string, viewerId: string) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, pessoa: { select: { usuario_id: true } } },
        });
        if (!lote) throw new NotFoundError('Repasse');
        if (!this.ehFavorecido(lote, viewerId)) {
            if (!(await GrupoAuthService.hasGrupoGrant(viewerId, lote.grupo_id, 'financeiro', 'visualizar'))) {
                throw new ForbiddenError('Você não tem acesso a este comprovante');
            }
        }
        const pertence = await prisma.grupoRepasseComprovante.findFirst({
            where: { lote_id: loteId, imagem_id: imagemId },
            select: { id: true },
        });
        if (!pertence) throw new NotFoundError('Comprovante');
        console.log(`[GrupoRepasse] Comprovante servido: lote=${loteId} imagem=${imagemId} leitor=${viewerId}`);
        return ImageService.resolveArquivoPrivado(imagemId);
    }

    /**
     * PNG do QR do lote arquivado no bucket privado (auditoria), pelo proxy
     * autenticado. Mesma autorização do comprovante: o produtor favorecido ou
     * `financeiro / visualizar` no grupo. Sem imagem arquivada (bucket
     * ausente, falha de upload), o QR é regenerado do copia-e-cola guardado.
     * 404 só quando o lote não teve Pix gerado (favorecido sem chave Pix).
     */
    static async qrCodeArquivo(loteId: string, viewerId: string) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, qr_code_key: true, qr_code_text: true, pessoa: { select: { usuario_id: true } } },
        });
        if (!lote) throw new NotFoundError('Repasse');
        if (!this.ehFavorecido(lote, viewerId)) {
            if (!(await GrupoAuthService.hasGrupoGrant(viewerId, lote.grupo_id, 'financeiro', 'visualizar'))) {
                throw new ForbiddenError('Você não tem acesso a este repasse');
            }
        }
        if (!lote.qr_code_key) {
            if (!lote.qr_code_text) throw new NotFoundError('QR Code arquivado');
            console.log(`[GrupoRepasse] QR regenerado do copia-e-cola: lote=${loteId} leitor=${viewerId}`);
            return PixQrArquivoService.regenerar(lote.qr_code_text);
        }
        console.log(`[GrupoRepasse] QR arquivado servido: lote=${loteId} leitor=${viewerId}`);
        return PixQrArquivoService.ler(lote.qr_code_key);
    }

    private static async serializarLote(loteId: string, _viewerId: string) {
        // Toda gravação de repasse (pagar, anexar, confirmar, contestar,
        // recusar) termina aqui: a resposta guardada de "grupo em atraso"
        // deixa de valer.
        this.atrasoMemoria.clear();
        const l = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: {
                id: true, grupo_id: true, produtor_id: true, pessoa_id: true, valor: true, observacao: true,
                pago_por: true, pago_em: true, confirmado_em: true, papel: true,
                qr_code_text: true, qr_code_key: true, substituido_por: true, contestado_em: true, contestado_motivo: true,
                pessoa: { select: { id: true, nome: true, usuario_id: true, usuario: { select: { usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } } } } } },
                comprovantes: { orderBy: { enviado_em: 'desc' }, select: { id: true, imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true } },
                repasses: { select: { compra_id: true, valor: true } },
            },
        });
        if (!l) throw new NotFoundError('Repasse');
        // D53: comprovante recusado e nada confirmado — o quinhão voltou a ser
        // devido; a tela marca o lote e a dívida reaparece nas pendências. Só
        // os comprovantes DESTE lote contam — os herdados abaixo são história.
        const contestado = loteContestado({ confirmado_em: l.confirmado_em, contestado_em: l.contestado_em, comprovantes: l.comprovantes });
        // Pagamentos anteriores: a cadeia de lotes que este substituiu (pagar
        // de novo após contestação), do mais recente ao mais antigo. Os
        // comprovantes deles (todos recusados) entram na lista como histórico,
        // para a pessoa ver TUDO o que o grupo mandou neste repasse. O proxy
        // do arquivo continua pelo lote dono (mesmo favorecido, mesma regra).
        const anteriores: Array<{ id: string; pago_em: Date; pago_por: string; comprovantes: typeof l.comprovantes }> = [];
        for (let alvo: string[] = [l.id]; alvo.length && anteriores.length < 50; ) {
            const nivel = await prisma.grupoRepasseLote.findMany({
                where: { substituido_por: { in: alvo } },
                select: {
                    id: true, pago_em: true, pago_por: true,
                    comprovantes: { orderBy: { enviado_em: 'desc' as const }, select: { id: true, imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true } },
                },
            });
            anteriores.push(...nivel);
            alvo = nivel.map((n) => n.id);
        }
        anteriores.sort((a, b) => b.pago_em.getTime() - a.pago_em.getTime());
        const todosComprovantes = [
            ...l.comprovantes.map((c) => ({ ...c, lote_id: l.id, herdado_de: null as string | null, herdado_pago_em: null as Date | null })),
            ...anteriores.flatMap((a) => a.comprovantes.map((c) => ({ ...c, lote_id: a.id, herdado_de: a.id, herdado_pago_em: a.pago_em }))),
        ].sort((a, b) => b.enviado_em.getTime() - a.enviado_em.getTime());
        const compraIds = l.repasses.map((r) => r.compra_id);
        const [grupos, imgs, comprasRows] = await Promise.all([
            fetchGrupoRefs([l.grupo_id]),
            todosComprovantes.length
                ? prisma.imagem.findMany({
                      where: { id: { in: todosComprovantes.map((c) => c.imagem_id) } },
                      select: { id: true, mime_type: true, imagem_url: true },
                  })
                : Promise.resolve([]),
            // Detalhe de cada venda do lote: o que foi comprado + quem comprou,
            // com a linha de cada item marcada quando é deste produtor (destaque).
            compraIds.length
                ? prisma.compra.findMany({
                      where: { id: { in: compraIds } },
                      select: {
                          id: true, usuario_comprador_id: true, timestamp: true,
                          total_amount: true, status: true, frete_metodo: true,
                          pagamento: { select: { splits: true } },
                          itens: {
                              select: {
                                  post_id: true,
                                  titulo_snapshot: true, rotulo_snapshot: true, unidade_snapshot: true, quantidade_por_unidade_snapshot: true,
                                  quantidade: true, preco_unitario_snapshot: true,
                                  tipo: { select: { produto: { select: { usuario_vendedor_id: true, responsavel_pessoa_id: true } } } },
                              },
                          },
                      },
                  })
                : Promise.resolve([]),
        ]);
        const perfis = await fetchUserProfiles([
            ...(l.produtor_id ? [l.produtor_id] : []), l.pago_por, ...anteriores.map((a) => a.pago_por), ...comprasRows.map((c) => c.usuario_comprador_id),
        ]);
        const pessoaNome = l.pessoa ? (l.pessoa.usuario?.usuario_nomes[0]?.nome ?? l.pessoa.nome) : null;
        const mimeById = new Map(imgs.map((i) => [i.id, i.mime_type ?? '']));
        const urlById = new Map(imgs.map((i) => [i.id, i.imagem_url ?? '']));
        const compraById = new Map(comprasRows.map((c) => [c.id, c]));
        return {
            id: l.id,
            grupo: grupos.get(l.grupo_id) ?? null,
            produtor: l.produtor_id ? perfis.get(l.produtor_id) ?? null : null,
            // D42: pessoa favorecida (com ou sem conta) — o nome de quem recebe
            // mesmo quando não há conta para linkar.
            pessoa: l.pessoa ? { id: l.pessoa.id, nome: pessoaNome, sem_conta: l.pessoa.usuario_id === null } : null,
            favorecido_nome: pessoaNome ?? (l.produtor_id ? perfis.get(l.produtor_id)?.nome ?? null : null),
            valor: decToNum(l.valor),
            observacao: l.observacao,
            pago_por: perfis.get(l.pago_por) ?? null,
            pago_em: l.pago_em,
            confirmado_em: l.confirmado_em,
            // Conta como pago: comprovante não recusado, ou confirmado.
            pago: lotePago({ confirmado_em: l.confirmado_em, contestado_em: l.contestado_em, comprovantes: l.comprovantes }),
            // D91: até quando quem recebe pode recusar o comprovante (null =
            // sem prazo correndo) e se esse prazo já fechou o lote.
            contestar_ate: contestarAte(l),
            prazo_contestacao_encerrado: prazoContestacaoEncerrado(l),
            contestado,
            // "Não recebi" (lote sem comprovante próprio): quando e por quê.
            contestado_em: l.contestado_em,
            contestado_motivo: l.contestado_motivo,
            // Lote substituído (pago de novo): não nulo = histórico do lote novo.
            substituido_por: l.substituido_por,
            // A cadeia de pagamentos anteriores deste repasse (contestados e
            // pagos de novo), do mais recente ao mais antigo — para a linha do
            // tempo do card.
            pagamentos_anteriores: anteriores.map((a) => ({ lote_id: a.id, pago_em: a.pago_em, pago_por: perfis.get(a.pago_por) ?? null })),
            papel: l.papel,
            // Auditoria do Pix do lote: o copia-e-cola gerado no ato e se o
            // PNG está arquivado (GET /auth/repasses-lote/:id/qrcode/arquivo).
            copia_cola: l.qr_code_text,
            qr_code_arquivado: !!l.qr_code_key,
            compras: l.repasses.map((r) => {
                const c = compraById.get(r.compra_id);
                return {
                    compra_id: r.compra_id,
                    valor: decToNum(r.valor), // quinhão DESTE produtor nesta venda (destaque)
                    // Lote de entrega: frete do Delivery ou reembolso da postagem
                    // nos Correios paga do bolso do membro.
                    ...(l.papel === 'entrega' ? { tipo: c?.frete_metodo === 'correios' ? 'postagem' : 'entrega' } : {}),
                    comprador: c ? (perfis.get(c.usuario_comprador_id) ?? null) : null,
                    data: c?.timestamp ?? null,
                    total: c ? decToNum(c.total_amount) : null,
                    status: c?.status ?? null,
                    itens: (c?.itens ?? []).map((i) => ({
                        titulo: i.titulo_snapshot,
                        rotulo: i.rotulo_snapshot,
                        unidade: i.unidade_snapshot,
                        quantidade_por_unidade: decToNum(i.quantidade_por_unidade_snapshot),
                        quantidade: i.quantidade,
                        preco_unitario: decToNum(i.preco_unitario_snapshot),
                        meu: itemDoFavorecido(c?.pagamento?.splits, i, l),
                    })),
                };
            }),
            // Mesma forma do ComprovantesPix do front: proxy path + conferido
            // (selado pela confirmação do produtor, espelho da baixa).
            comprovantes: todosComprovantes.map((c) => ({
                id: c.id,
                // Comprovante é documento bancário: o objeto é privado e sai
                // daqui como caminho do proxy autenticado. Exceção (a mesma do
                // lado das compras): data-URI já É o arquivo — não há objeto no
                // bucket para o proxy buscar, então vai como está.
                imagem_url: (urlById.get(c.imagem_id) ?? '').startsWith('data:')
                    ? urlById.get(c.imagem_id)!
                    : `/auth/repasses-lote/${c.lote_id}/comprovantes/${c.imagem_id}/arquivo`,
                enviado_em: c.enviado_em,
                is_pdf: (mimeById.get(c.imagem_id) ?? '').toLowerCase() === 'application/pdf',
                conferido: !c.herdado_de && !!l.confirmado_em && c.enviado_em <= l.confirmado_em,
                rejeitado_em: c.rejeitado_em,
                motivo: c.motivo,
                // Herdado de um lote que este substituiu (pagamento anterior,
                // contestado): história, não a prova deste pagamento.
                herdado_de: c.herdado_de,
                herdado_pago_em: c.herdado_pago_em,
            })),
        };
    }
}
