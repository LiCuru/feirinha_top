"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificacaoService = exports.EMAIL_CATEGORIA_POR_TIPO = void 0;
exports.destinosDe = destinosDe;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const realtimeBus_1 = require("./realtimeBus");
const pushService_1 = require("../infra/pushService");
const emailAvisoService_1 = require("../infra/emailAvisoService");
/** Lente pessoal na URL (`?lente=eu`) — o mesmo valor que o front usa. */
const LENTE_PESSOAL = 'eu';
/**
 * Tipos que além do sino ganham WEB PUSH. O critério: notificação que pede
 * AÇÃO com o app fechado (o vendedor está na roça, não com o site aberto).
 *  - comprovante_recebido → o vendedor confere o extrato e dá a baixa;
 *  - pedido_* → o comprador sai da ansiedade do "meu dinheiro sumiu?";
 *  - baixa_lembrete → resumo matinal do que segue aguardando confirmação;
 *  - repasse_* → produtor confirma / admin é avisado da confirmação;
 *  - nova_mensagem → toda mensagem recebida (quem vende não fica online).
 * O sino recebe tudo; o bolso só o que muda o dia.
 */
const PUSH_TIPOS = new Set([
    'comprovante_recebido', 'comprovante_recusado', 'pagamento_recebido',
    'pedido_pago', 'pedido_separado', 'pedido_conferido', 'pedido_entregue',
    'pedido_revertido', 'pedido_cancelado', 'pedido_reembolsado',
    'reembolso_comprovante', 'reembolso_confirmado', 'reembolso_contestado',
    'baixa_lembrete',
    'repasse_pago', 'repasse_comprovante', 'repasse_confirmado', 'repasse_comprovante_rejeitado', 'repasse_nao_recebido',
    // Atraso (> 1 mês sem repassar o quinhão): cobrança à gestora, aviso à
    // moderação e aviso a quem está esperando o dinheiro (Termos 7.6).
    'repasse_atrasado', 'repasse_atraso_moderacao', 'quinhao_atrasado',
    // D53: escada de cobrança à gestora (do vencimento ao bloqueio), aviso ao
    // produtor no vencimento e lembretes para confirmar o lote.
    'repasse_vence_em_breve', 'repasse_vencido', 'repasse_vencido_7d', 'repasse_bloqueio_proximo',
    'quinhao_vencido', 'repasse_confirmar_2d', 'repasse_confirmar_7d',
    'nova_mensagem',
]);
/**
 * D53: tipos que também saem por E-MAIL — tudo o que é de repasse, porque o
 * produtor abre o app pouco e a gestora precisa da cobrança onde ela lê.
 * Categoria única de descadastro ('repasses'): cada e-mail traz o link.
 */
exports.EMAIL_CATEGORIA_POR_TIPO = Object.fromEntries([
    'repasse_pago', 'repasse_comprovante', 'repasse_confirmado', 'repasse_comprovante_rejeitado', 'repasse_nao_recebido',
    'repasse_lembrete', 'repasse_atrasado', 'repasse_atraso_moderacao', 'quinhao_atrasado',
    'repasse_vence_em_breve', 'repasse_vencido', 'repasse_vencido_7d', 'repasse_bloqueio_proximo',
    'quinhao_vencido', 'repasse_confirmar_2d', 'repasse_confirmar_7d',
].map((t) => [t, 'repasses']));
/** Tipos cujo evento o Mercado explica num modal ao abrir o pedido (`&evento=`). */
const comEvento = (tipo) => tipo.startsWith('pedido_') || tipo === 'reembolso_comprovante';
/**
 * Destino por TIPO, para os avisos cuja tela não se deduz da referência
 * (lembretes, repasses, avaliação de anúncio). Os demais caem na regra por
 * `ref_tipo` em `urlDe`.
 */
const URL_POR_TIPO = {
    // Rateio grupo→produtor: repasses têm aba própria (/repasses) — "Meus
    // repasses" (produtor confirma/recusa) e "Repasses do grupo" (admin), as
    // duas DENTRO da lente do grupo.
    // D53: o clique abre o LOTE certo (`lote=`), na face certa (`face=`):
    // o produtor cai em "Meus repasses" com o lote aberto para confirmar ou
    // recusar; a gestora cai em "Repasses do grupo" no lote em questão.
    repasse_pago: (id) => (id ? `/repasses?face=meus&lote=${id}` : '/repasses?face=meus'),
    repasse_comprovante: (id) => (id ? `/repasses?face=meus&lote=${id}` : '/repasses?face=meus'),
    repasse_confirmar_2d: (id) => (id ? `/repasses?face=meus&lote=${id}` : '/repasses?face=meus'),
    repasse_confirmar_7d: (id) => (id ? `/repasses?face=meus&lote=${id}` : '/repasses?face=meus'),
    repasse_confirmado: (id) => (id ? `/repasses?face=grupo&lote=${id}` : '/repasses?face=grupo'),
    repasse_comprovante_rejeitado: (id) => (id ? `/repasses?face=grupo&lote=${id}` : '/repasses?face=grupo'),
    repasse_nao_recebido: (id) => (id ? `/repasses?face=grupo&lote=${id}` : '/repasses?face=grupo'),
    repasse_lembrete: () => '/repasses?face=grupo',
    repasse_atrasado: () => '/repasses?face=grupo',
    repasse_vence_em_breve: () => '/repasses?face=grupo',
    repasse_vencido: () => '/repasses?face=grupo',
    repasse_vencido_7d: () => '/repasses?face=grupo',
    repasse_bloqueio_proximo: () => '/repasses?face=grupo',
    // Produtor: "Meus repasses", onde vê o quinhão pendente e confirma quando cair.
    quinhao_atrasado: () => '/repasses?face=meus',
    quinhao_vencido: () => '/repasses?face=meus',
    // Moderação: fila de grupos com repasse atrasado (aviso de plataforma, sem lente).
    repasse_atraso_moderacao: () => '/moderacao?aba=repasses',
    // Lembretes sem pedido específico → Vendas feitas.
    nota_lembrete: () => '/mercado?aba=vendas',
    // Avaliação de um anúncio → a página do produto, onde as notas aparecem.
    nova_avaliacao: (id) => (id ? `/produto/${id}` : null),
    // Convite → Perfil → Meus grupos, onde a seção Convites vive.
    grupo_convite: () => '/grupos',
};
/**
 * Para onde o CLIQUE leva (sino e push), sem a lente — quem a carimba é
 * `comLente`. `lado` só importa para pedidos: o mesmo tipo (ex.:
 * pedido_cancelado) avisa comprador E vendedor, e cada um abre a sua aba —
 * Compras feitas (com o modal do evento) ou Vendas feitas com o pedido aberto.
 * `null` = aviso sem tela própria (o clique só marca como lido).
 */
function urlDe(n, lado) {
    const porTipo = URL_POR_TIPO[n.tipo];
    if (porTipo)
        return porTipo(n.ref_id);
    const id = n.ref_id;
    switch (n.ref_tipo) {
        case 'compra':
            if (!id)
                return '/mercado';
            if (lado === 'comprador')
                return comEvento(n.tipo) ? `/mercado?compra=${id}&evento=${n.tipo}` : `/mercado?compra=${id}`;
            return `/mercado?venda=${id}`;
        case 'conversa':
            // `conversaId` abre a conversa direto (pedido ou chat direto).
            return id ? `/mercado?conversaId=${id}` : '/mercado';
        case 'produto_venda':
            // Anúncio aguardando aprovação / aprovado / reprovado → Mercado (Vender).
            return id ? `/mercado?anuncio=${id}` : '/mercado';
        case 'grupo':
            // Concessão/revogação/entrada/saída → a página do próprio grupo.
            return id ? `/grupos/${id}` : '/grupos';
        case 'grupo_convite':
            return '/grupos';
        default:
            return null;
    }
}
/**
 * Carimba a LENTE na URL do push: `lente=<grupoId>` quando o aviso é sobre um
 * grupo, `lente=eu` quando é pessoal. O router do front lê o parâmetro, troca
 * o contexto (x-grupo-contexto) ANTES de montar a tela e o remove da URL —
 * sem isso o toque abria o pedido na lente em que o aparelho estava, e um
 * pedido do grupo "não existia" na lente pessoal (e vice-versa).
 */
function comLente(url, lente) {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}lente=${lente}`;
}
/** Nome atual dos grupos (tabela temporal grupo_nomes) para o rótulo do sino. */
async function nomesDosGrupos(ids) {
    const out = new Map();
    if (ids.length === 0)
        return out;
    const rows = await prismaClient_1.prisma.grupo.findMany({
        where: { id: { in: ids } },
        select: { id: true, razao_social: true, grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } },
    });
    for (const g of rows)
        out.set(g.id, g.grupo_nomes?.[0]?.nome ?? g.razao_social ?? 'Grupo');
    return out;
}
const idsDe = (rows, refTipo) => Array.from(new Set(rows.filter((r) => r.ref_tipo === refTipo && r.ref_id).map((r) => r.ref_id)));
/**
 * Resolve, em lote, a LENTE e o DESTINO de cada notificação — a base tanto do
 * push (na criação) quanto do sino (na listagem e no evento em tempo real).
 *
 * A lente vem de `dados.grupo` quando o emissor a carimbou. Quando não
 * carimbou (avisos antigos, anteriores ao carimbo), deduz pela referência:
 * pedido → grupo do LADO de quem recebe (comprador ou vendedor); conversa →
 * pelo pedido dela; anúncio → grupo vendedor; grupo/lote de repasse/
 * autorização → o grupo da linha. Sem isso todo aviso antigo virava
 * "pessoal", e quem estava na lente do grupo era jogado para fora dela ao
 * clicar — o pedido "sumia".
 *
 * Exceção por tipo: o CONVITE é para a pessoa (ela ainda não está no grupo),
 * então fica na lente pessoal mesmo com `dados.grupo` preenchido para o rótulo.
 */
async function destinosDe(rows) {
    // Pedidos: diretamente referenciados ou via conversa de pedido.
    const conversas = new Map();
    const conversaIds = idsDe(rows, 'conversa');
    if (conversaIds.length) {
        for (const c of await prismaClient_1.prisma.conversa.findMany({
            where: { id: { in: conversaIds } },
            select: { id: true, compra_id: true, usuario_comprador_id: true },
        }))
            conversas.set(c.id, c);
    }
    const compraIds = Array.from(new Set([
        ...idsDe(rows, 'compra'),
        ...Array.from(conversas.values()).map((c) => c.compra_id).filter((x) => !!x),
    ]));
    const compras = new Map();
    if (compraIds.length) {
        for (const c of await prismaClient_1.prisma.compra.findMany({
            where: { id: { in: compraIds } },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true },
        }))
            compras.set(c.id, c);
    }
    const grupoDeRef = new Map(); // `${ref_tipo}:${ref_id}` → grupoId
    const anuncioIds = idsDe(rows, 'produto_venda');
    if (anuncioIds.length) {
        for (const p of await prismaClient_1.prisma.produtoVenda.findMany({ where: { id: { in: anuncioIds } }, select: { id: true, grupo_vendedor_id: true } })) {
            grupoDeRef.set(`produto_venda:${p.id}`, p.grupo_vendedor_id);
        }
    }
    const loteIds = idsDe(rows, 'grupo_repasse_lote');
    if (loteIds.length) {
        for (const l of await prismaClient_1.prisma.grupoRepasseLote.findMany({ where: { id: { in: loteIds } }, select: { id: true, grupo_id: true } })) {
            grupoDeRef.set(`grupo_repasse_lote:${l.id}`, l.grupo_id);
        }
    }
    const autIds = idsDe(rows, 'grupo_vendedor_autorizacao');
    if (autIds.length) {
        for (const a of await prismaClient_1.prisma.grupoVendedorAutorizacao.findMany({ where: { id: { in: autIds } }, select: { id: true, grupo_id: true } })) {
            grupoDeRef.set(`grupo_vendedor_autorizacao:${a.id}`, a.grupo_id);
        }
    }
    const parcial = rows.map((n) => {
        let lado = null;
        let grupoDaRef = null;
        if (n.ref_tipo === 'compra' && n.ref_id) {
            const c = compras.get(n.ref_id);
            if (c) {
                lado = c.usuario_comprador_id === n.usuario_id ? 'comprador' : 'vendedor';
                grupoDaRef = lado === 'comprador' ? c.grupo_comprador_id : c.grupo_vendedor_id;
            }
        }
        else if (n.ref_tipo === 'conversa' && n.ref_id) {
            const conv = conversas.get(n.ref_id);
            const c = conv?.compra_id ? compras.get(conv.compra_id) : null;
            if (conv)
                lado = conv.usuario_comprador_id === n.usuario_id ? 'comprador' : 'vendedor';
            if (c)
                grupoDaRef = lado === 'comprador' ? c.grupo_comprador_id : c.grupo_vendedor_id;
        }
        else if (n.ref_tipo === 'grupo' && n.ref_id) {
            grupoDaRef = n.ref_id;
        }
        else if (n.ref_tipo && n.ref_id) {
            grupoDaRef = grupoDeRef.get(`${n.ref_tipo}:${n.ref_id}`) ?? null;
        }
        const carimbado = typeof n.dados?.grupo?.id === 'string' ? n.dados.grupo.id : null;
        const grupoId = n.tipo === 'grupo_convite' ? null : (carimbado ?? grupoDaRef);
        return { n, lado, grupoId, carimbado };
    });
    // Rótulo do grupo para os avisos antigos (sem `dados.grupo`) que resolveram
    // para um grupo — o sino mostra "🏢 Grupo" em vez de "Seu perfil".
    const semRotulo = Array.from(new Set(parcial.filter((p) => p.grupoId && !p.carimbado).map((p) => p.grupoId)));
    const nomes = await nomesDosGrupos(semRotulo);
    return parcial.map(({ n, lado, grupoId, carimbado }) => {
        const grupo = grupoId
            ? (carimbado === grupoId && typeof n.dados?.grupo?.nome === 'string'
                ? { id: grupoId, nome: n.dados.grupo.nome }
                : { id: grupoId, nome: nomes.get(grupoId) ?? 'Grupo' })
            : null;
        return { lente: grupoId ?? LENTE_PESSOAL, url: urlDe(n, lado), grupo };
    });
}
const select = {
    id: true,
    usuario_id: true,
    tipo: true,
    titulo: true,
    corpo: true,
    ref_tipo: true,
    ref_id: true,
    dados: true,
    lida: true,
    lida_at: true,
    created_at: true,
    created_by: true,
};
async function toView(rows) {
    const [map, destinos] = await Promise.all([
        (0, marketplaceUtils_1.fetchUserProfiles)(rows.map((r) => r.created_by)),
        destinosDe(rows),
    ]);
    return rows.map((r, i) => viewDe(r, destinos[i], r.created_by ? map.get(r.created_by) ?? null : null));
}
/**
 * Forma que o sino consome (lista, e o mesmo objeto no evento em tempo real):
 * além dos campos da linha, `lente` e `url` já resolvidos — o front não
 * adivinha mais nada, só abre `url` na `lente`. `dados.grupo` é preenchido
 * para os avisos antigos que resolveram para um grupo, para o rótulo.
 */
function viewDe(r, destino, autor) {
    const dados = destino.grupo && !r.dados?.grupo ? { ...(r.dados ?? {}), grupo: destino.grupo } : (r.dados ?? null);
    return {
        id: r.id,
        tipo: r.tipo,
        titulo: r.titulo,
        corpo: r.corpo,
        ref_tipo: r.ref_tipo,
        ref_id: r.ref_id,
        dados,
        lente: destino.lente,
        url: destino.url,
        lida: r.lida,
        lida_at: r.lida_at,
        created_at: r.created_at,
        autor,
    };
}
class NotificacaoService {
    /**
     * Create a notification for `usuarioId`. Best-effort: callers wrap this so a
     * notification failure never breaks the main flow. A user is never notified
     * about their own action (createdBy === usuarioId → skipped).
     */
    static async create(input) {
        if (!input.usuarioId)
            return null;
        if (input.createdBy && input.createdBy === input.usuarioId)
            return null;
        // Carimba o grupo em dados.grupo quando a notificação é sobre um grupo,
        // para o sino distinguir avisos de grupo dos pessoais.
        let dados = input.dados ?? null;
        if (input.grupoId) {
            const nome = (await nomesDosGrupos([input.grupoId])).get(input.grupoId);
            if (nome)
                dados = { ...(dados ?? {}), grupo: { id: input.grupoId, nome } };
        }
        const row = await prismaClient_1.prisma.notificacao.create({
            data: {
                usuario_id: input.usuarioId,
                tipo: input.tipo,
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                ref_tipo: input.refTipo ?? null,
                ref_id: input.refId ?? null,
                dados: (dados ?? undefined),
                created_by: input.createdBy ?? null,
            },
            select,
        });
        // Lente + destino do clique — a mesma resolução da listagem, para o
        // push e o sino abrirem exatamente a mesma tela na mesma lente.
        const [destino] = await destinosDe([row]);
        // 11c: push to whichever SSE streams of this user happen to be connected
        // to this Node instance. Best-effort — bus errors must not break the flow.
        try {
            realtimeBus_1.RealtimeBus.emit(input.usuarioId, 'notificacao', viewDe(row, destino, null));
        }
        catch (e) {
            console.error('RealtimeBus emit (notificacao) falhou:', e);
        }
        // Web push nos tipos que pedem ação fora do app (o vendedor está na
        // roça, não com o site aberto). Whitelist de propósito: o sino recebe
        // tudo, o bolso só o que muda o dia. Best-effort, como o bus acima.
        if (PUSH_TIPOS.has(input.tipo) && destino.url) {
            pushService_1.PushService.sendToUser(input.usuarioId, {
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                url: comLente(destino.url, destino.lente),
                tipo: input.tipo,
            }).catch((e) => console.error('PushService (notificacao) falhou:', e));
        }
        // D53: e-mail nos avisos de repasse (categoria com descadastro). O
        // link é o MESMO do push — abre a tela certa na lente certa, e o
        // login preserva o destino. Best-effort, como o push.
        const categoria = exports.EMAIL_CATEGORIA_POR_TIPO[input.tipo];
        if (categoria) {
            emailAvisoService_1.EmailAvisoService.enviar(input.usuarioId, {
                categoria,
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                url: destino.url ? comLente(destino.url, destino.lente) : null,
            }).catch((e) => console.error('EmailAvisoService (notificacao) falhou:', e));
        }
        return { id: row.id };
    }
    /** Best-effort wrapper — logs and swallows errors so emission never throws into a flow. */
    static async emit(input) {
        try {
            await this.create(input);
        }
        catch (e) {
            console.error('NotificacaoService.emit falhou:', e);
        }
    }
    static async list(usuarioId, args) {
        const rows = await prismaClient_1.prisma.notificacao.findMany({
            where: {
                usuario_id: usuarioId,
                ...(args.onlyUnread ? { lida: false } : {}),
                ...(args.before ? { created_at: { lt: args.before } } : {}),
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(args.limit ?? 30, 1), 100),
            select,
        });
        return toView(rows);
    }
    static async unreadCount(usuarioId) {
        return prismaClient_1.prisma.notificacao.count({ where: { usuario_id: usuarioId, lida: false } });
    }
    static async markRead(id, usuarioId) {
        const n = await prismaClient_1.prisma.notificacao.findUnique({ where: { id }, select: { usuario_id: true } });
        if (!n)
            throw new errorHandler_1.NotFoundError('Notificação');
        if (n.usuario_id !== usuarioId)
            throw new errorHandler_1.ForbiddenError('Notificação de outro usuário');
        await prismaClient_1.prisma.notificacao.update({ where: { id }, data: { lida: true, lida_at: new Date() } });
        return { ok: true };
    }
    static async markAllRead(usuarioId) {
        const r = await prismaClient_1.prisma.notificacao.updateMany({
            where: { usuario_id: usuarioId, lida: false },
            data: { lida: true, lida_at: new Date() },
        });
        return { ok: true, atualizadas: r.count };
    }
}
exports.NotificacaoService = NotificacaoService;
//# sourceMappingURL=notificacaoService.js.map