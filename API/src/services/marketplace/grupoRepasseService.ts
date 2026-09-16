import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { NotificacaoService } from './notificacaoService';
import { PixManualService } from './pixManualService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { ImageService } from '../content/imageService';
import { GrupoPessoaService } from '../grupo/grupoPessoaService';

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
 *     → o PRODUTOR confirma o recebimento.
 *
 * O invariante de segurança que atravessa todo o app: quem confirma é sempre
 * quem vê o dinheiro na própria conta. Pagar exige `financeiro / gerenciar`
 * no grupo; confirmar é só do produtor; a confirmação SELA o conjunto de
 * comprovantes (conferido = enviado antes da confirmação).
 *
 * As linhas de `repasse` criadas aqui (metodo 'grupo_pix_manual') são o MESMO
 * ledger do painel da plataforma — uma compra liquidada por um lote some das
 * duas filas, ninguém cobra em dobro.
 */

interface PendenciaCompra {
    compra_id: string;
    valor: number;
    entregue_em: string | Date | null;
    liberado_em: string | Date;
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

/** Já existe repasse deste favorecido nesta compra (papel produtor)? */
function jaRepassadoA(repasses: Array<{ usuario_id: string | null; pessoa_id: string | null; papel?: string }>, f: Favorecido): boolean {
    return repasses.some((r) => (r.papel === undefined || r.papel === 'produtor')
        && (f.pessoa_id ? r.pessoa_id === f.pessoa_id : (r.pessoa_id === null && r.usuario_id === f.usuario_id)));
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
 * A partir de quantos dias de quinhão liberado sem repasse o grupo está em
 * ATRASO: um mês. Abaixo disso é ritmo (lembrete de sexta); acima, é dívida
 * com quem produziu — alerta à moderação e trava de anunciar até pagar.
 */
export const ATRASO_DIAS = 30;

const diasDesde = (d: Date | string | null | undefined): number =>
    d ? Math.floor((Date.now() - new Date(d).getTime()) / (24 * 3600_000)) : 0;

/** A liberação mais antiga entre as compras pendentes (é dela que se conta o atraso). */
function maisAntiga(compras: PendenciaCompra[]): Date | null {
    let m: Date | null = null;
    for (const c of compras) {
        const d = new Date(c.liberado_em);
        if (!m || d < m) m = d;
    }
    return m;
}

export class GrupoRepasseService {
    private static async exigirGrant(grupoId: string, userId: string, acesso: 'visualizar' | 'gerenciar') {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo) throw new NotFoundError('Grupo');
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
    private static async coletarPendencias(grupoId: string, periodo?: Periodo) {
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
                repasses: { where: { papel: 'produtor' }, select: { usuario_id: true, pessoa_id: true } },
                eventos: {
                    where: { para_status: 'entregue' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { criado_em: true },
                },
            },
        });

        const porFavorecido = new Map<string, PendenciaFavorecido>();
        for (const c of compras) {
            const sp: any = c.pagamento?.splits ?? null;
            if (!sp) continue;
            for (const p of produtoresDoSplit(sp, c.usuario_vendedor_id)) {
                const f = favorecidoDe(p, c.usuario_vendedor_id);
                const valor = Number(p.amount ?? 0);
                if (!f || valor <= 0) continue;
                if (jaRepassadoA(c.repasses, f)) continue;
                const entry = porFavorecido.get(f.key) ?? { ...f, total: 0, compras: [] };
                entry.pix_key = f.pix_key ?? entry.pix_key;
                entry.nome = f.nome ?? entry.nome;
                entry.total += valor;
                entry.compras.push({
                    compra_id: c.id,
                    valor,
                    entregue_em: c.eventos[0]?.criado_em ?? null,
                    liberado_em: c.liberacao_prevista!,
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
     * rende ao entregador o frete daquela entrega. O favorecido é o ator do
     * último evento `entregar` — baixa sem ator (sistema/webhook) não gera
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
                frete_metodo: 'local',
                frete_valor: { gt: 0 },
                liberacao_prevista: {
                    not: null,
                    lte: teto,
                    ...(periodo?.desde ? { gte: periodo.desde } : {}),
                },
                pagamento: { pix_status: 'paid' },
            },
            select: {
                id: true,
                frete_valor: true,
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
            const valor = decToNum(c.frete_valor) ?? 0;
            if (valor <= 0) continue;
            const entry = porEntregador.get(entregadorId) ?? { pix_key: null, total: 0, compras: [] };
            entry.total += valor;
            entry.compras.push({
                compra_id: c.id,
                valor,
                entregue_em: c.eventos[0]?.criado_em ?? null,
                liberado_em: c.liberacao_prevista!,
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
                    select: { usuario_id: true, pessoa_id: true, valor: true, lote: { select: { confirmado_em: true } } },
                },
            },
        });
        const pendentes = await this.coletarPendencias(grupoId, periodo);
        type Linha = Favorecido & {
            vendido: number; quinhao: number; repassado: number; confirmado: number; aguardando_confirmacao: number;
            pendente: number; compras: number; mais_antiga_liberada_em: Date | null;
        };
        const linhas = new Map<string, Linha>();
        const linha = (f: Favorecido) => {
            const l = linhas.get(f.key) ?? {
                ...f, vendido: 0, quinhao: 0, repassado: 0, confirmado: 0, aguardando_confirmacao: 0,
                pendente: 0, compras: 0, mais_antiga_liberada_em: null,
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
                // "Pago" só vira PAGO quando quem recebeu diz que recebeu: a
                // linha do ledger nasce no ato do Pix da gestora, mas o que
                // conta como quitado é a confirmação do favorecido no lote
                // (feedback de quem vê o dinheiro na própria conta). Sem
                // confirmação, o valor fica em "aguardando confirmação".
                for (const r of c.repasses) {
                    const dele = f.pessoa_id ? r.pessoa_id === f.pessoa_id : (r.pessoa_id === null && r.usuario_id === f.usuario_id);
                    if (!dele) continue;
                    const v = decToNum(r.valor) ?? 0;
                    l.repassado += v;
                    if (r.lote?.confirmado_em) l.confirmado += v;
                    else l.aguardando_confirmacao += v;
                }
            }
        }
        for (const p of pendentes.values()) {
            const l = linha(p);
            l.pendente += p.total;
            l.mais_antiga_liberada_em = maisAntiga(p.compras);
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
                    // Ledger (Pix registrado pela gestora) = confirmado + aguardando.
                    repassado: r2(l.repassado),
                    // Pago DE VERDADE: o favorecido confirmou no lote. Pessoa sem
                    // conta não tem como confirmar — fica em aguardando, e a tela
                    // avisa que ali a única prova é o comprovante.
                    confirmado: r2(l.confirmado),
                    aguardando_confirmacao: r2(l.aguardando_confirmacao),
                    pendente: r2(l.pendente),
                    compras: l.compras,
                    mais_antiga_liberada_em: l.mais_antiga_liberada_em,
                    atraso_dias: diasDesde(l.mais_antiga_liberada_em),
                    atrasado: diasDesde(l.mais_antiga_liberada_em) > ATRASO_DIAS,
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
        const porFavorecido = await this.coletarPendencias(grupoId);
        const corte = new Date(Date.now() - ATRASO_DIAS * 24 * 3600_000);
        const linhas = [...porFavorecido.values()]
            .map((e) => ({
                f: e,
                total: e.total,
                // Só a parcela liberada há mais de ATRASO_DIAS está em atraso; o
                // resto ainda é ritmo. O grupo precisa pagar ao menos esta para
                // destravar — e deve o total.
                atrasado: e.compras.filter((c) => new Date(c.liberado_em) < corte).reduce((s, c) => s + c.valor, 0),
                mais_antiga: maisAntiga(e.compras),
            }))
            .filter((x) => x.atrasado > 0);
        const [perfis, pessoas] = await Promise.all([
            fetchUserProfiles(linhas.map((x) => x.f.usuario_id).filter((x): x is string => !!x)),
            this.pessoasPorId(linhas.map((x) => x.f.pessoa_id).filter((x): x is string => !!x)),
        ]);
        const favorecidos = linhas
            .map(({ f, total, atrasado, mais_antiga }) => {
                const pessoa = f.pessoa_id ? pessoas.get(f.pessoa_id) ?? null : null;
                const perfil = f.usuario_id ? perfis.get(f.usuario_id) ?? null : null;
                return {
                    pessoa_id: f.pessoa_id,
                    usuario_id: f.usuario_id,
                    nome: pessoa?.nome ?? perfil?.nome ?? f.nome ?? null,
                    sem_conta: !!f.pessoa_id && !f.usuario_id,
                    /** Tudo o que o grupo deve a esta pessoa (liberado, sem repasse). */
                    total: Math.round(total * 100) / 100,
                    /** A parcela liberada há mais de ATRASO_DIAS. */
                    atrasado: Math.round(atrasado * 100) / 100,
                    mais_antiga_liberada_em: mais_antiga,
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
        return (await this.atrasoDoGrupo(grupoId)).atrasado;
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
            if (c.grupo_vendedor_id && (await this.atrasoDoGrupo(c.grupo_vendedor_id)).atrasado) out.add(c.grupo_vendedor_id);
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
                    titulo: 'Repasse atrasado — o grupo precisa pagar',
                    corpo: `${nome} deve ${valor} a ${quem} há ${a.dias} dias (mais de ${ATRASO_DIAS})${noTotal}. `
                        + 'Enquanto não pagar, o grupo não publica anúncio novo e os anúncios no ar ficam suspensos (fora da feirinha, sem compra). Pague em Repasses do grupo — quem recebeu confirma por lá.',
                    refTipo: 'grupo', refId: grupoId, grupoId,
                });
            }
            for (const mod of moderadores) {
                await NotificacaoService.emit({
                    usuarioId: mod,
                    tipo: 'repasse_atraso_moderacao',
                    titulo: 'Grupo com repasse atrasado',
                    corpo: `${nome} está há ${a.dias} dias sem repassar ${valor} do quinhão a ${quantos} pessoa${quantos > 1 ? 's' : ''} (${quem})${noTotal}. Veja em Moderação → Repasses.`,
                    refTipo: 'grupo', refId: grupoId,
                });
            }
            alertados++;
        }
        return alertados;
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
                frete_metodo: true, frete_valor: true,
                pagamento: { select: { pix_status: true, splits: true } },
                repasses: { select: { usuario_id: true, pessoa_id: true, papel: true } },
                eventos: {
                    where: { acao: 'entregar' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { ator_id: true },
                },
            },
        });
        if (compras.length !== compraIds.length) throw new ValidationError('Alguma compra não existe ou não é deste grupo');

        const linhas: Array<{ compra_id: string; valor: number; pix_key: string | null }> = [];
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
                if (c.frete_metodo !== 'local') {
                    throw new ValidationError(`Compra ${c.id.slice(0, 8)} não é entrega na cidade — só essa gera repasse de entrega`);
                }
                if (c.eventos[0]?.ator_id !== produtorId) {
                    throw new ValidationError(`Compra ${c.id.slice(0, 8)} não foi entregue por esta pessoa`);
                }
                const valor = decToNum(c.frete_valor) ?? 0;
                if (valor <= 0) throw new ValidationError(`Compra ${c.id.slice(0, 8)} não tem frete a repassar`);
                linhas.push({ compra_id: c.id, valor, pix_key: pixDoEntregador });
                continue;
            }

            const sp: any = c.pagamento?.splits ?? {};
            const alvo = produtoresDoSplit(sp, c.usuario_vendedor_id).find((p) => favorecidoDe(p, c.usuario_vendedor_id)?.key === favorecido.key);
            const valor = Number(alvo?.amount ?? 0);
            if (!alvo || valor <= 0) throw new ValidationError(`Compra ${c.id.slice(0, 8)} não tem quinhão deste produtor`);
            linhas.push({ compra_id: c.id, valor, pix_key: alvo.pix_key ?? null });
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
                ? `R$ ${total.toFixed(2).replace('.', ',')} de ${grupos.get(grupoId)?.nome ?? 'seu grupo'} pelo frete de ${linhas.length} entrega${linhas.length > 1 ? 's' : ''} — confira sua conta e confirme o recebimento em Finanças.`
                : `R$ ${total.toFixed(2).replace('.', ',')} de ${grupos.get(grupoId)?.nome ?? 'seu grupo'} (${linhas.length} venda${linhas.length > 1 ? 's' : ''}) — confira sua conta e confirme o recebimento em Finanças.`,
            refTipo: 'grupo_repasse_lote',
            refId: lote.id,
            grupoId: grupoId,
            createdBy: adminId,
        });
        return this.serializarLote(lote.id, adminId);
    }

    /** Anexa comprovante ao lote — append-only, só até a confirmação selar. */
    static async anexarComprovante(loteId: string, adminId: string, imagemId: string) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, confirmado_em: true, valor: true, pago_em: true },
        });
        if (!lote) throw new NotFoundError('Repasse');
        await this.exigirGrant(lote.grupo_id, adminId, 'gerenciar');
        if (lote.confirmado_em) throw new ValidationError('O produtor já confirmou — o conjunto de comprovantes está selado');
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true } });
        if (!img) throw new NotFoundError('Imagem');
        if (img.uploaded_by !== adminId) throw new ForbiddenError('A imagem não é um upload seu');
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
                corpo: `R$ ${valor.toFixed(2).replace('.', ',')} de ${grupos.get(lote.grupo_id)?.nome ?? 'seu grupo'} — o comprovante do Pix foi anexado. Confira sua conta e confirme o recebimento em Meus repasses.`,
                refTipo: 'grupo_repasse_lote',
                refId: loteId,
                grupoId: lote.grupo_id,
                createdBy: adminId,
            });
        }
        return this.serializarLote(loteId, adminId);
    }

    /** Confirmação do produtor: só ele, uma vez — sela os comprovantes. */
    /** D42: a conta favorecida do lote — a do lote ou a vinculada à pessoa. */
    private static ehFavorecido(lote: { produtor_id: string | null; pessoa?: { usuario_id: string | null } | null }, userId: string): boolean {
        return lote.produtor_id === userId || lote.pessoa?.usuario_id === userId;
    }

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
        await prisma.grupoRepasseLote.update({ where: { id: loteId }, data: { confirmado_em: new Date() } });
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
     * O produtor marca um comprovante como inválido (errado/ilegível) antes de
     * confirmar. Só ele, só enquanto o lote não foi confirmado. O admin é
     * avisado para anexar um comprovante correto (append-only). Não desfaz o
     * lote — o dinheiro já foi (ou não) enviado por fora; isto só sinaliza que
     * a prova anexada não serve.
     */
    static async rejeitarComprovante(loteId: string, comprovanteId: string, produtorId: string, motivo?: string | null) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, produtor_id: true, confirmado_em: true, pago_por: true, grupo_id: true, pessoa: { select: { usuario_id: true } } },
        });
        if (!lote) throw new NotFoundError('Repasse');
        if (!this.ehFavorecido(lote, produtorId)) throw new ForbiddenError('Só o produtor favorecido pode marcar um comprovante como inválido');
        if (lote.confirmado_em) throw new ValidationError('Repasse já confirmado — os comprovantes estão selados');

        const comp = await prisma.grupoRepasseComprovante.findFirst({
            where: { id: comprovanteId, lote_id: loteId },
            select: { id: true, rejeitado_em: true },
        });
        if (!comp) throw new NotFoundError('Comprovante');
        if (comp.rejeitado_em) throw new ValidationError('Este comprovante já foi marcado como inválido');

        await prisma.grupoRepasseComprovante.update({
            where: { id: comprovanteId },
            data: {
                rejeitado_em: new Date(),
                rejeitado_por: produtorId,
                motivo: typeof motivo === 'string' ? motivo.slice(0, 500) : null,
            },
        });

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
            where: { grupo_id: grupoId },
            orderBy: { pago_em: 'desc' },
            take: 60,
            select: { id: true },
        });
        return Promise.all(lotes.map((l) => this.serializarLote(l.id, viewerId)));
    }

    /** Lotes DO produtor logado (visão pessoal — é aqui que ele confirma). */
    static async meus(produtorId: string, grupoId: string | null = null) {
        // Repasses são assunto da lente de GRUPO: sem contexto de grupo não há
        // o que listar (a lente pessoal não mostra nada de grupo), e com
        // contexto a lista é só dos lotes DAQUELE grupo para este usuário.
        if (!grupoId) return [];
        const lotes = await prisma.grupoRepasseLote.findMany({
            // D42: lotes da conta OU da pessoa vinculada à conta.
            where: { grupo_id: grupoId, OR: [{ produtor_id: produtorId }, { pessoa: { usuario_id: produtorId } }] },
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
     * `financeiro / visualizar` no grupo. 404 se o lote não teve QR arquivado
     * (favorecido sem chave Pix, bucket ausente, falha de upload).
     */
    static async qrCodeArquivo(loteId: string, viewerId: string) {
        const lote = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, qr_code_key: true, pessoa: { select: { usuario_id: true } } },
        });
        if (!lote) throw new NotFoundError('Repasse');
        if (!this.ehFavorecido(lote, viewerId)) {
            if (!(await GrupoAuthService.hasGrupoGrant(viewerId, lote.grupo_id, 'financeiro', 'visualizar'))) {
                throw new ForbiddenError('Você não tem acesso a este repasse');
            }
        }
        if (!lote.qr_code_key) throw new NotFoundError('QR Code arquivado');
        console.log(`[GrupoRepasse] QR arquivado servido: lote=${loteId} leitor=${viewerId}`);
        return PixQrArquivoService.ler(lote.qr_code_key);
    }

    private static async serializarLote(loteId: string, _viewerId: string) {
        const l = await prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: {
                id: true, grupo_id: true, produtor_id: true, pessoa_id: true, valor: true, observacao: true,
                pago_por: true, pago_em: true, confirmado_em: true, papel: true,
                qr_code_text: true, qr_code_key: true,
                pessoa: { select: { id: true, nome: true, usuario_id: true, usuario: { select: { usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } } } } } },
                comprovantes: { orderBy: { enviado_em: 'desc' }, select: { id: true, imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true } },
                repasses: { select: { compra_id: true, valor: true } },
            },
        });
        if (!l) throw new NotFoundError('Repasse');
        const compraIds = l.repasses.map((r) => r.compra_id);
        const [grupos, imgs, comprasRows] = await Promise.all([
            fetchGrupoRefs([l.grupo_id]),
            l.comprovantes.length
                ? prisma.imagem.findMany({
                      where: { id: { in: l.comprovantes.map((c) => c.imagem_id) } },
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
                          total_amount: true, status: true,
                          itens: {
                              select: {
                                  titulo_snapshot: true, rotulo_snapshot: true, unidade_snapshot: true,
                                  quantidade: true, preco_unitario_snapshot: true,
                                  tipo: { select: { produto: { select: { usuario_vendedor_id: true, responsavel_pessoa_id: true } } } },
                              },
                          },
                      },
                  })
                : Promise.resolve([]),
        ]);
        const perfis = await fetchUserProfiles([
            ...(l.produtor_id ? [l.produtor_id] : []), l.pago_por, ...comprasRows.map((c) => c.usuario_comprador_id),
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
                    comprador: c ? (perfis.get(c.usuario_comprador_id) ?? null) : null,
                    data: c?.timestamp ?? null,
                    total: c ? decToNum(c.total_amount) : null,
                    status: c?.status ?? null,
                    itens: (c?.itens ?? []).map((i) => ({
                        titulo: i.titulo_snapshot,
                        rotulo: i.rotulo_snapshot,
                        unidade: i.unidade_snapshot,
                        quantidade: i.quantidade,
                        preco_unitario: decToNum(i.preco_unitario_snapshot),
                        meu: l.pessoa_id
                            ? i.tipo?.produto?.responsavel_pessoa_id === l.pessoa_id
                            : (i.tipo?.produto?.responsavel_pessoa_id == null && i.tipo?.produto?.usuario_vendedor_id === l.produtor_id),
                    })),
                };
            }),
            // Mesma forma do ComprovantesPix do front: proxy path + conferido
            // (selado pela confirmação do produtor, espelho da baixa).
            comprovantes: l.comprovantes.map((c) => ({
                id: c.id,
                // Comprovante é documento bancário: o objeto é privado e sai
                // daqui como caminho do proxy autenticado. Exceção (a mesma do
                // lado das compras): data-URI já É o arquivo — não há objeto no
                // bucket para o proxy buscar, então vai como está.
                imagem_url: (urlById.get(c.imagem_id) ?? '').startsWith('data:')
                    ? urlById.get(c.imagem_id)!
                    : `/auth/repasses-lote/${l.id}/comprovantes/${c.imagem_id}/arquivo`,
                enviado_em: c.enviado_em,
                is_pdf: (mimeById.get(c.imagem_id) ?? '').toLowerCase() === 'application/pdf',
                conferido: !!l.confirmado_em && c.enviado_em <= l.confirmado_em,
                rejeitado_em: c.rejeitado_em,
                motivo: c.motivo,
            })),
        };
    }
}
