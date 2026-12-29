import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../middleware/errorHandler';
import { reais } from '../../utils/dinheiro';
import { decToNum, fetchGrupoRefs, fetchUserProfiles } from './marketplaceUtils';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { NotificacaoService } from './notificacaoService';
import { avisarModeracao } from '../security/avisoModeracaoService';
import { AdminActionLogService } from '../security/adminActionLogService';

/**
 * Teto de vendas pagas e ainda não entregues (D179, 2026-12-27, pedido dela).
 *
 * O Pix cai direto na conta de quem vende; se a pessoa sumir com o dinheiro, é
 * a operadora que assume o reembolso. O teto limita esse prejuízo enquanto a
 * pessoa (ou o grupo) ainda não mostrou que entrega:
 *
 *   começo                                      R$ 600
 *   5 pessoas diferentes receberam              R$ 2.000
 *   10 pessoas diferentes e 3 meses             sem teto
 *
 * Só contam entregas sem reclamação, uma por pessoa que comprou: várias vendas
 * combinadas com o mesmo conhecido não fazem o teto subir. Numa venda de grupo,
 * compra de quem é do próprio grupo também não conta.
 *
 * Quem marca "entregue" é quem vende, então a entrega só libera o valor alguns
 * dias depois: 7, ou 15 no despacho, em que "entregue" quer dizer POSTADO. Com
 * o "não recebi" aberto, o valor conta até a moderação resolver.
 *
 * Nada disso é gravado: a conta sai dos pedidos. Só as liberações da moderação
 * têm tabela (venda_teto_liberacao).
 */
export interface DonoDaVenda { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }
type Db = Prisma.TransactionClient;

const DIA_MS = 24 * 60 * 60 * 1000;
const DIAS_APOS_ENTREGA = 7;
const DIAS_APOS_POSTAGEM = 15;
const PESSOAS_DO_SEGUNDO = 5;
const PESSOAS_SEM_TETO = 10;
const MESES_SEM_TETO = 3;
/** Pedido de liberação sem resposta some da fila; liberação dada e não usada vence. */
const LIBERACAO_VALE_DIAS = 7;
const PAGO_NAO_ENTREGUE = ['pago', 'separado', 'conferido', 'devolucao_solicitada'];
/** Eventos que abrem uma reclamação; `queixa_resolvida` (moderação) fecha. */
export const ACOES_DE_QUEIXA = ['nao_recebi', 'devolucao_sem_conta'];
export const ACAO_QUEIXA_RESOLVIDA = 'queixa_resolvida';

function valorDoEnv(nome: string, padrao: number): number {
    const v = process.env[nome];
    if (v == null || v.trim() === '') return padrao;
    const n = Number(v);
    return Number.isFinite(n) ? n : padrao;
}
const tetoInicial = () => valorDoEnv('MARKETPLACE_TETO_INICIAL', 600);
const tetoSegundo = () => Math.max(valorDoEnv('MARKETPLACE_TETO_SEGUNDO', 2000), tetoInicial());

/** Venda de grupo conta para o grupo; venda pessoal, para a pessoa. */
function dono(d: DonoDaVenda): DonoDaVenda | null {
    if (d.grupo_vendedor_id) return { usuario_vendedor_id: null, grupo_vendedor_id: d.grupo_vendedor_id };
    return d.usuario_vendedor_id ? { usuario_vendedor_id: d.usuario_vendedor_id, grupo_vendedor_id: null } : null;
}
const vendasDe = (d: DonoDaVenda): Prisma.CompraWhereInput =>
    d.grupo_vendedor_id ? { grupo_vendedor_id: d.grupo_vendedor_id } : { usuario_vendedor_id: d.usuario_vendedor_id, grupo_vendedor_id: null };

const selectConta = {
    id: true, status: true, total_amount: true, devolvido_valor: true, frete_metodo: true,
    eventos: {
        where: { acao: { in: ['entregar', ...ACOES_DE_QUEIXA, ACAO_QUEIXA_RESOLVIDA] } },
        orderBy: { criado_em: 'asc' as const },
        select: { acao: true, criado_em: true },
    },
} satisfies Prisma.CompraSelect;
type Pedido = Prisma.CompraGetPayload<{ select: typeof selectConta }>;

const valorDe = (p: { total_amount: Prisma.Decimal | null; devolvido_valor?: Prisma.Decimal | null }) =>
    Math.max(0, reais((decToNum(p.total_amount) ?? 0) - (decToNum(p.devolvido_valor) ?? 0)));

/** A última reclamação ainda não foi resolvida pela moderação? */
export function queixaAberta(eventos: Array<{ acao: string }>): boolean {
    for (let i = eventos.length - 1; i >= 0; i--) {
        if (eventos[i]!.acao === ACAO_QUEIXA_RESOLVIDA) return false;
        if (ACOES_DE_QUEIXA.includes(eventos[i]!.acao)) return true;
    }
    return false;
}
/** Quando a entrega deste pedido deixa de contar (null = nunca foi marcada). */
function entregaAssentaEm(p: Pedido): Date | null {
    const ultima = p.eventos.filter((e) => e.acao === 'entregar').pop();
    if (!ultima) return null;
    return new Date(ultima.criado_em.getTime() + (p.frete_metodo === 'correios' ? DIAS_APOS_POSTAGEM : DIAS_APOS_ENTREGA) * DIA_MS);
}

export class TetoVendasService {
    static ligado(): boolean { return tetoInicial() > 0; }

    /** Quanto este dono tem pago (ou com o Pix aberto) e ainda não entregue. */
    static async emAberto(quem: DonoDaVenda, opts: { ignorar?: string[]; semLiberados?: boolean; soPagos?: boolean } = {}, db: Db = prisma): Promise<number> {
        const d = dono(quem);
        if (!d) return 0;
        const agora = new Date();
        const pedidos = await db.compra.findMany({
            where: {
                ...vendasDe(d),
                ...(opts.ignorar?.length ? { id: { notIn: opts.ignorar } } : {}),
                OR: [
                    { status: { in: PAGO_NAO_ENTREGUE } },
                    // O Pix aberto reserva o lugar: sem isto, várias cobranças
                    // geradas juntas passariam do teto antes de serem pagas.
                    ...(opts.soPagos ? [] : [{
                        status: 'pending',
                        pagamento: { is: { OR: [{ expires_at: { gt: agora } }, { comprovantes: { some: { rejeitado_em: null } } }] } },
                    }]),
                    { status: 'entregue', eventos: { some: { OR: [
                        { acao: 'entregar', criado_em: { gt: new Date(agora.getTime() - DIAS_APOS_POSTAGEM * DIA_MS) } },
                        { acao: { in: ACOES_DE_QUEIXA } },
                    ] } } },
                ],
            },
            select: selectConta,
        });
        let ficam = pedidos.filter((p) => {
            if (p.status !== 'entregue') return true;
            if (queixaAberta(p.eventos)) return true;
            const fim = entregaAssentaEm(p);
            return !!fim && fim > agora;
        });
        // Pedido grande liberado pela moderação é um risco já aceito à parte:
        // não toma o lugar das vendas comuns.
        if (opts.semLiberados && ficam.length) {
            const lib = await db.vendaTetoLiberacao.findMany({ where: { compra_id: { in: ficam.map((p) => p.id) } }, select: { compra_id: true } });
            const liberados = new Set(lib.map((l) => l.compra_id));
            ficam = ficam.filter((p) => !liberados.has(p.id));
        }
        return reais(ficam.reduce((s, p) => s + valorDe(p), 0));
    }

    /**
     * O teto de hoje; `null` = sem teto. Uma denúncia contra a pessoa ou o grupo julgada
     * procedente recomeça a contagem: só vale o que veio depois dela.
     */
    static async tetoDe(quem: DonoDaVenda, db: Db = prisma): Promise<{ teto: number | null; pessoas: number; tirado_pela_moderacao: boolean }> {
        const d = dono(quem);
        if (!d || !this.ligado()) return { teto: null, pessoas: 0, tirado_pela_moderacao: false };
        const alvo = d.grupo_vendedor_id ? { grupo_id: d.grupo_vendedor_id } : { usuario_id: d.usuario_vendedor_id };
        const procedente = await db.denuncia.findFirst({ where: { ...alvo, status: 'procedente', reviewed_at: { not: null } }, orderBy: { reviewed_at: 'desc' }, select: { reviewed_at: true } });
        const desde = procedente?.reviewed_at ?? new Date(0);
        const manual = await db.vendaTetoLiberacao.findFirst({ where: { ...d, comprador_id: null, encerrado_em: null, liberado_em: { gt: desde } }, select: { id: true } });
        const agora = new Date();
        const entregues = await db.compra.findMany({
            where: { ...vendasDe(d), status: 'entregue', pagamento: { is: { pix_status: 'paid' } }, eventos: { some: { acao: 'entregar', criado_em: { gt: desde } } } },
            select: { ...selectConta, usuario_comprador_id: true },
        });
        let boas = entregues
            .filter((p) => !queixaAberta(p.eventos))
            .map((p) => ({ comprador: p.usuario_comprador_id, entrega: p.eventos.filter((e) => e.acao === 'entregar').pop()!.criado_em, assenta: entregaAssentaEm(p)! }))
            .filter((p) => p.entrega > desde && p.assenta <= agora);
        if (d.grupo_vendedor_id) {
            const doGrupo = new Set<string>();
            for (const id of new Set(boas.map((p) => p.comprador))) {
                if (await GrupoAuthService.isMembro(id, d.grupo_vendedor_id)) doGrupo.add(id);
            }
            boas = boas.filter((p) => !doGrupo.has(p.comprador));
        }
        const pessoas = new Set(boas.map((p) => p.comprador)).size;
        if (manual) return { teto: null, pessoas, tirado_pela_moderacao: true };
        const limite3Meses = new Date(agora);
        limite3Meses.setMonth(limite3Meses.getMonth() - MESES_SEM_TETO);
        const provou = pessoas >= PESSOAS_SEM_TETO && boas.some((p) => p.entrega <= limite3Meses);
        return {
            teto: provou ? null : pessoas >= PESSOAS_DO_SEGUNDO ? tetoSegundo() : tetoInicial(),
            pessoas, tirado_pela_moderacao: false,
        };
    }

    /**
     * Cabe mais este pedido? Devolve o id da liberação que o deixa passar, ou
     * null quando ele cabe no teto sozinho. `cabe: false` = precisa da moderação.
     */
    private static async avaliar(quem: DonoDaVenda, total: number, compradorId: string, ignorar: string[], db: Db): Promise<{ cabe: boolean; liberacaoId: string | null }> {
        const d = dono(quem);
        if (!d || !this.ligado()) return { cabe: true, liberacaoId: null };
        const { teto } = await this.tetoDe(d, db);
        if (teto == null) return { cabe: true, liberacaoId: null };
        const aberto = await this.emAberto(d, { ignorar, semLiberados: true }, db);
        if (reais(aberto + total) <= teto) return { cabe: true, liberacaoId: null };
        const liberacoes = await db.vendaTetoLiberacao.findMany({
            where: { ...d, comprador_id: compradorId, encerrado_em: null, liberado_em: { gt: new Date(Date.now() - LIBERACAO_VALE_DIAS * DIA_MS) }, valor: { gte: total } },
            orderBy: { valor: 'asc' },
            select: { id: true, compra_id: true },
        });
        for (const l of liberacoes) {
            // Já usada: só volta a valer se aquela compra saiu de cena (o Pix
            // foi refeito a partir do carrinho, ou o pedido foi cancelado).
            const livre = !l.compra_id || ignorar.includes(l.compra_id)
                || (await db.compra.count({ where: { id: l.compra_id, status: 'cancelado' } })) > 0;
            if (livre) return { cabe: true, liberacaoId: l.id };
        }
        return { cabe: false, liberacaoId: null };
    }

    /**
     * Antes de gerar o Pix. Pedido acima do teto não é recusado de vez: entra na
     * fila da moderação e quem compra é avisado quando puder pagar. O texto não
     * fala de teto nem de desconfiança; o limite é assunto de quem vende.
     */
    static async conferirAntesDoPix(quem: DonoDaVenda, total: number, compradorId: string, ignorar: string[] = []): Promise<void> {
        const { cabe } = await this.avaliar(quem, total, compradorId, ignorar, prisma);
        if (cabe) return;
        await this.pedirLiberacao(dono(quem)!, total, compradorId);
        const nome = await this.nomeDe(dono(quem)!);
        const err = new ValidationError(
            `O pedido de ${nome} precisa de uma confirmação rápida da Feirinha Top antes do pagamento. `
            + 'Avisaremos você quando puder pagar. O seu carrinho fica guardado.',
        );
        err.code = 'PEDIDO_AGUARDA_LIBERACAO';
        throw err;
    }

    /**
     * Dentro da transação do checkout, com a fila por vendedor: dois
     * compradores ao mesmo tempo não passam os dois pelo último espaço.
     */
    static async reservar(tx: Db, quem: DonoDaVenda, total: number, compradorId: string, ignorar: string[] = []): Promise<string | null> {
        const d = dono(quem);
        if (!d || !this.ligado()) return null;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`teto:${d.grupo_vendedor_id ?? d.usuario_vendedor_id}`}, 0))`;
        const { cabe, liberacaoId } = await this.avaliar(d, total, compradorId, ignorar, tx);
        if (!cabe) throw new ConflictError('Outra compra foi feita nesta loja agora há pouco. Finalize de novo.');
        return liberacaoId;
    }
    static async usarLiberacao(tx: Db, liberacaoId: string | null, compraId: string): Promise<void> {
        if (liberacaoId) await tx.vendaTetoLiberacao.update({ where: { id: liberacaoId }, data: { compra_id: compraId } });
    }

    private static async nomeDe(d: DonoDaVenda): Promise<string> {
        const ref = d.grupo_vendedor_id
            ? (await fetchGrupoRefs([d.grupo_vendedor_id])).get(d.grupo_vendedor_id)
            : (await fetchUserProfiles([d.usuario_vendedor_id!])).get(d.usuario_vendedor_id!);
        return ref?.nome ?? 'quem vende';
    }

    private static async pedirLiberacao(d: DonoDaVenda, total: number, compradorId: string): Promise<void> {
        const aberto = await prisma.vendaTetoLiberacao.findFirst({
            where: { ...d, comprador_id: compradorId, liberado_em: null, encerrado_em: null, pedido_em: { gt: new Date(Date.now() - LIBERACAO_VALE_DIAS * DIA_MS) } },
            select: { id: true },
        });
        // Tentou de novo: atualiza o valor, sem avisar outra vez.
        if (aberto) { await prisma.vendaTetoLiberacao.update({ where: { id: aberto.id }, data: { valor: total } }); return; }
        const linha = await prisma.vendaTetoLiberacao.create({ data: { ...d, comprador_id: compradorId, valor: total }, select: { id: true } });
        await avisarModeracao({
            tipo: 'moderacao_pedido_grande',
            titulo: 'Um pedido espera a sua liberação',
            corpo: 'Um pedido passou do teto de quem vende e só pode ser pago depois que você liberar.',
            refTipo: 'venda_teto_liberacao', refId: linha.id, createdBy: compradorId,
        });
        const alvos = d.grupo_vendedor_id
            ? await GrupoAuthService.usuariosComGrant(d.grupo_vendedor_id, 'produtos', 'gerenciar')
            : [d.usuario_vendedor_id!];
        for (const alvo of new Set(alvos)) {
            await NotificacaoService.emit({
                usuarioId: alvo, tipo: 'venda_aguarda_liberacao',
                titulo: 'Um pedido espera a confirmação da Feirinha Top',
                corpo: 'Ele passou do seu limite de vendas pagas e ainda não entregues. A Feirinha Top já foi avisada. O limite aumenta conforme pessoas diferentes recebem os seus pedidos.',
                refTipo: 'venda_teto_liberacao', refId: linha.id, grupoId: d.grupo_vendedor_id, createdBy: null,
            });
        }
    }

    // ── Moderação ───────────────────────────────────────────────────────────

    /** A aba "Vendas em aberto": o risco de hoje, o que espera decisão e o teto de cada um. */
    static async painel() {
        const [abertas, autPessoas, autGrupos, pedidos, comQueixa] = await Promise.all([
            prisma.compra.findMany({ where: { status: { in: PAGO_NAO_ENTREGUE } }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true, total_amount: true, devolvido_valor: true } }),
            prisma.usuarioVendedorAutorizacao.findMany({ where: { status: 'aprovada' }, select: { usuario_id: true } }),
            prisma.grupoVendedorAutorizacao.findMany({ where: { status: 'aprovada' }, select: { grupo_id: true } }),
            prisma.vendaTetoLiberacao.findMany({
                where: { comprador_id: { not: null }, liberado_em: null, encerrado_em: null, pedido_em: { gt: new Date(Date.now() - LIBERACAO_VALE_DIAS * DIA_MS) } },
                orderBy: { pedido_em: 'asc' },
            }),
            prisma.compra.findMany({
                where: { status: { notIn: ['cancelado', 'reembolsado'] }, eventos: { some: { acao: { in: ACOES_DE_QUEIXA } } } },
                select: { ...selectConta, usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true },
            }),
        ]);
        const chave = (d: DonoDaVenda) => (d.grupo_vendedor_id ? `g:${d.grupo_vendedor_id}` : `u:${d.usuario_vendedor_id}`);
        const donos = new Map<string, DonoDaVenda>();
        for (const x of [
            ...abertas,
            ...autPessoas.map((a) => ({ usuario_vendedor_id: a.usuario_id, grupo_vendedor_id: null })),
            ...autGrupos.map((a) => ({ usuario_vendedor_id: null, grupo_vendedor_id: a.grupo_id })),
        ]) { const d = dono(x); if (d) donos.set(chave(d), d); }
        const queixas = comQueixa.filter((c) => queixaAberta(c.eventos));

        const [perfis, grupos] = await Promise.all([
            fetchUserProfiles([
                ...[...donos.values()].map((d) => d.usuario_vendedor_id),
                ...pedidos.flatMap((p) => [p.usuario_vendedor_id, p.comprador_id]),
                ...queixas.flatMap((q) => [q.usuario_vendedor_id, q.usuario_comprador_id]),
            ].filter((x): x is string => !!x)),
            fetchGrupoRefs([...donos.values(), ...pedidos, ...queixas].map((d) => d.grupo_vendedor_id).filter((x): x is string => !!x)),
        ]);
        const quem = (d: DonoDaVenda) => d.grupo_vendedor_id
            ? { tipo: 'grupo' as const, id: d.grupo_vendedor_id, nome: grupos.get(d.grupo_vendedor_id)?.nome ?? 'Grupo' }
            : { tipo: 'usuario' as const, id: d.usuario_vendedor_id!, nome: perfis.get(d.usuario_vendedor_id!)?.nome ?? 'Pessoa' };

        const vendedores = [];
        for (const d of donos.values()) {
            const [t, em_aberto] = [await this.tetoDe(d), await this.emAberto(d, { soPagos: true })];
            vendedores.push({ ...quem(d), em_aberto, ...t });
        }
        vendedores.sort((a, b) => b.em_aberto - a.em_aberto || a.nome.localeCompare(b.nome, 'pt-BR'));
        return {
            ligado: this.ligado(),
            pago_nao_entregue: reais(abertas.reduce((s, c) => s + valorDe(c), 0)),
            pedidos_grandes: pedidos.map((p) => ({
                id: p.id, valor: Number(p.valor), pedido_em: p.pedido_em, vendedor: quem(p),
                comprador: perfis.get(p.comprador_id!)?.nome ?? 'Pessoa',
            })),
            queixas: queixas.map((q) => {
                const e = q.eventos.filter((x) => ACOES_DE_QUEIXA.includes(x.acao)).pop()!;
                return {
                    compra_id: q.id, valor: valorDe(q), status: q.status, em: e.criado_em,
                    motivo: e.acao, vendedor: quem(dono(q) ?? q), comprador: perfis.get(q.usuario_comprador_id)?.nome ?? 'Pessoa',
                };
            }).sort((a, b) => a.em.getTime() - b.em.getTime()),
            vendedores,
        };
    }

    static async liberarPedido(id: string, moderadorId: string) {
        const { count } = await prisma.vendaTetoLiberacao.updateMany({
            where: { id, comprador_id: { not: null }, liberado_em: null, encerrado_em: null },
            data: { liberado_em: new Date(), liberado_por: moderadorId },
        });
        if (count === 0) throw new ValidationError('Este pedido já foi liberado ou não existe mais');
        const l = await prisma.vendaTetoLiberacao.findUniqueOrThrow({ where: { id } });
        await AdminActionLogService.record({ adminId: moderadorId, action: 'liberar_pedido_grande', targetType: 'venda_teto_liberacao', targetId: id, metadata: { valor: Number(l.valor) } });
        await NotificacaoService.emit({
            usuarioId: l.comprador_id!, tipo: 'compra_liberada',
            titulo: 'O seu pedido já pode ser pago',
            corpo: `A Feirinha Top confirmou o pedido de ${await this.nomeDe(l)}. Abra o carrinho e finalize com Pix nos próximos ${LIBERACAO_VALE_DIAS} dias.`,
            refTipo: 'venda_teto_liberacao', refId: id, createdBy: null,
        });
        return { ok: true };
    }

    /** "Tirar o teto" (semTeto) ou devolver a pessoa/grupo à regra normal. */
    static async definirSemTeto(tipo: 'usuario' | 'grupo', id: string, semTeto: boolean, moderadorId: string) {
        const existe = tipo === 'grupo'
            ? await prisma.grupo.findUnique({ where: { id }, select: { id: true } })
            : await prisma.usuario.findUnique({ where: { id }, select: { id: true } });
        if (!existe) throw new NotFoundError(tipo === 'grupo' ? 'Grupo' : 'Usuário');
        const d: DonoDaVenda = { usuario_vendedor_id: tipo === 'usuario' ? id : null, grupo_vendedor_id: tipo === 'grupo' ? id : null };
        const agora = new Date();
        await prisma.$transaction(async (tx) => {
            await tx.vendaTetoLiberacao.updateMany({ where: { ...d, comprador_id: null, encerrado_em: null }, data: { encerrado_em: agora } });
            if (semTeto) await tx.vendaTetoLiberacao.create({ data: { ...d, liberado_em: agora, liberado_por: moderadorId } });
        });
        await AdminActionLogService.record({ adminId: moderadorId, action: semTeto ? 'tirar_teto_vendas' : 'voltar_teto_vendas', targetType: tipo, targetId: id });
        return this.tetoDe(d);
    }

    static async resolverQueixa(compraId: string, moderadorId: string) {
        await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM compra WHERE id = ${compraId}::uuid FOR UPDATE`;
            const c = await tx.compra.findUnique({ where: { id: compraId }, select: { status: true, eventos: selectConta.eventos } });
            if (!c) throw new NotFoundError('Pedido');
            if (!queixaAberta(c.eventos)) throw new ValidationError('Esta reclamação já foi resolvida');
            // Sem ator: as duas partes leem o histórico e não precisam saber
            // quem modera. Quem resolveu fica no registro administrativo.
            await tx.compraStatusEvento.create({ data: { compra_id: compraId, de_status: c.status, para_status: c.status, acao: ACAO_QUEIXA_RESOLVIDA, ator_id: null } });
        });
        await AdminActionLogService.record({ adminId: moderadorId, action: 'resolver_nao_recebi', targetType: 'compra', targetId: compraId });
        return { ok: true };
    }

    /**
     * "Ver a compra": só leitura, só pedido com reclamação ou denúncia ligada,
     * e cada abertura fica registrada. Sem endereço, telefone nem CPF.
     */
    static async verCompra(compraId: string, moderadorId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, status: true, timestamp: true, total_amount: true, devolvido_valor: true,
                frete_metodo: true, frete_valor: true, frete_prazo_dias: true, frete_rastreio: true,
                reembolso_comprovante_em: true, reembolso_confirmado_em: true, reembolso_contestado_em: true,
                usuario_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                itens: { select: { titulo_snapshot: true, quantidade: true, preco_unitario_snapshot: true, nao_entregue: true } },
                eventos: { orderBy: { criado_em: 'asc' }, select: { acao: true, para_status: true, criado_em: true } },
                pagamento: { select: { paid_at: true, pix_status: true, comprovantes: { orderBy: { enviado_em: 'desc' }, select: { imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true, nota: true, e2e_id: true } } } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        const temMotivo = c.eventos.some((e) => ACOES_DE_QUEIXA.includes(e.acao))
            || (await prisma.denuncia.count({ where: { compra_id: compraId } })) > 0;
        if (!temMotivo) throw new ForbiddenError('Só dá para ver a compra ligada a uma reclamação ou denúncia');
        await AdminActionLogService.record({ adminId: moderadorId, action: 'ver_compra', targetType: 'compra', targetId: compraId, reason: 'análise de reclamação ou denúncia' });
        const [perfis, nomeVendedor] = await Promise.all([fetchUserProfiles([c.usuario_comprador_id]), this.nomeDe(dono(c) ?? c)]);
        return {
            id: c.id, status: c.status, criado_em: c.timestamp, pago_em: c.pagamento?.paid_at ?? null,
            total: decToNum(c.total_amount), devolvido: decToNum(c.devolvido_valor),
            comprador: perfis.get(c.usuario_comprador_id)?.nome ?? 'Pessoa', vendedor: nomeVendedor,
            itens: c.itens.map((i) => ({ titulo: i.titulo_snapshot, quantidade: i.quantidade, preco: decToNum(i.preco_unitario_snapshot), nao_entregue: !!i.nao_entregue })),
            entrega: { metodo: c.frete_metodo, valor: decToNum(c.frete_valor), prazo_dias: c.frete_prazo_dias, rastreio: c.frete_rastreio },
            reembolso: { comprovante_em: c.reembolso_comprovante_em, confirmado_em: c.reembolso_confirmado_em, contestado_em: c.reembolso_contestado_em },
            eventos: c.eventos.map((e) => ({ acao: e.acao, para_status: e.para_status, em: e.criado_em })),
            pago: c.pagamento?.pix_status === 'paid',
            comprovantes: (c.pagamento?.comprovantes ?? []).map((cp) => ({
                imagem_url: `/auth/compras/${c.id}/comprovantes/${cp.imagem_id}/arquivo`,
                enviado_em: cp.enviado_em, rejeitado_em: cp.rejeitado_em, motivo: cp.motivo, nota: cp.nota, e2e_id: cp.e2e_id,
            })),
        };
    }
}

/** Dias depois do pagamento em que quem comprou já pode dizer "não recebi" sem a entrega marcada. */
const DIAS_PARA_RECLAMAR = 7;
/**
 * O botão "Não recebi": em pedido entregue, sempre; em pedido pago e ainda não
 * entregue, depois de 7 dias do pagamento (mais o prazo do despacho). Some
 * enquanto a reclamação anterior está aberta.
 */
export function situacaoNaoRecebi(c: {
    status: string; frete_metodo?: string | null; frete_prazo_dias?: number | null;
    pagamento?: { paid_at: Date | null } | null; eventos?: Array<{ acao: string }>;
}): { pode: boolean; avisado: boolean } {
    const avisado = queixaAberta(c.eventos ?? []);
    if (avisado) return { pode: false, avisado };
    if (c.status === 'entregue') return { pode: true, avisado };
    const pagoEm = c.pagamento?.paid_at;
    if (!pagoEm || !['pago', 'separado', 'conferido'].includes(c.status)) return { pode: false, avisado };
    const dias = DIAS_PARA_RECLAMAR + (c.frete_metodo === 'correios' ? (c.frete_prazo_dias ?? 0) : 0);
    return { pode: Date.now() - new Date(pagoEm).getTime() >= dias * DIA_MS, avisado };
}
