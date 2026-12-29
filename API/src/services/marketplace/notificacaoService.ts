import { prisma } from '../../prismaClient';
import { NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from './marketplaceUtils';
import { RealtimeBus } from './realtimeBus';
import { PushService } from '../infra/pushService';
import { EmailAvisoService } from '../infra/emailAvisoService';

/** Lente pessoal na URL (`?lente=eu`) — o mesmo valor que o front usa. */
const LENTE_PESSOAL = 'eu';

/**
 * Tipos que além do sino ganham WEB PUSH. O critério: notificação que pede
 * AÇÃO com o app fechado (o vendedor está na roça, não com o site aberto).
 *  - comprovante_recebido → o vendedor confere o extrato e dá a baixa;
 *  - pedido_* → o comprador sai da ansiedade do "meu dinheiro sumiu?";
 *  - baixa_lembrete → resumo matinal do que segue aguardando confirmação;
 *  - repasse_* → produtor confirma / admin é avisado da confirmação;
 * O sino recebe tudo; o bolso só o que muda o dia.
 */
const PUSH_TIPOS = new Set([
    'comprovante_recebido', 'comprovante_recusado', 'pagamento_recebido',
    'pedido_pago', 'pedido_separado', 'pedido_conferido', 'pedido_entregue',
    'pedido_revertido', 'pedido_cancelado', 'pedido_reembolsado',
    // D178: a conta de quem vendeu foi bloqueada e o pedido já estava pago.
    'vendedor_suspenso',
    // 2026-12-26: convite para um grupo — só vira acesso quando a pessoa aceita,
    // então ela precisa saber mesmo com o site fechado. Abre Meus grupos.
    'grupo_convite',
    // Entrega que não deu certo: quem comprou precisa saber na hora para
    // combinar outra; quem vende, quando foi outra pessoa que tentou.
    'pedido_entrega_falhou', 'entrega_nao_realizada',
    'reembolso_comprovante', 'reembolso_confirmado', 'reembolso_contestado',
    'baixa_lembrete',
    'repasse_pago', 'repasse_comprovante', 'repasse_confirmado', 'repasse_comprovante_rejeitado', 'repasse_nao_recebido',
    // Atraso do repasse: aviso a quem paga e a quem espera (Termos 9.7).
    'repasse_atrasado', 'quinhao_atrasado',
    // 2026-12-23: a conferência da noite achou conta que não fecha (moderação).
    'conferencia_financas',
    // 2026-12-26: a ligação de uma conta ao banco mudou no arquivo de ambiente.
    'pix_banco_ligacao_mudou',
    // D53: lembretes à gestora (em volta do vencimento), aviso ao
    // produtor no vencimento e lembretes para confirmar o lote.
    'repasse_vence_em_breve', 'repasse_vencido', 'repasse_vencido_7d',
    'quinhao_vencido', 'repasse_confirmar_2d', 'repasse_confirmar_7d', 'repasse_contestar_prazo',
    // D93: mensalidade — a operadora confere o comprovante e acompanha quem
    // vence; o cliente sabe do vencimento, da suspensão e da confirmação.
    'mensalidade_comprovante_recebido', 'mensalidade_vence_operadora',
    'mensalidade_registrada', 'mensalidade_comprovante_recusado',
    'mensalidade_vence', 'mensalidade_vencida', 'mensalidade_suspensa',
    // D95: a moderação pediu um documento a quem quer vender / o documento chegou.
    'vendedor_documento_pedido', 'vendedor_documento_enviado',
    // D125: quem enviou o documento (entregador, ou quem age por um grupo)
    // fica sabendo do resultado no celular.
    'identidade_aprovada', 'identidade_rejeitada',
    // D151: a moderação autorizou a venda (pessoa ou grupo). O tipo é o mesmo
    // da recusa e da revogação, mas só a APROVAÇÃO tem destino (`urlDe`), e
    // sem destino o push não sai — então só ela chega ao celular. D163: o
    // pedido de documento ao grupo também tem destino, e também chega.
    'vendedor_autorizado', 'grupo_vendedor_autorizado',
    // D143: chegou algo para a moderação conferir (pedido de venda, documento
    // de identidade, pedido de sementes, denúncia).
    'moderacao_vendedor_pedido', 'moderacao_grupo_pedido', 'moderacao_identidade_enviada',
    'moderacao_denuncia', 'moderacao_denuncia_usuario',
    'moderacao_entrega_sem_nota', 'moderacao_nota_atrasada',
    // D179: teto de vendas em aberto e "não recebi".
    'moderacao_pedido_grande', 'moderacao_nao_recebi', 'compra_liberada', 'venda_aguarda_liberacao',
    'pedido_nao_entregue', 'devolucao_sem_conta',
    // 2026-12-18: nasceu um alerta de segurança crítico ou de aviso (avisoSegurancaService.ts).
    'seguranca_alerta',
    // A04-1 (2026-12-21): a chave Pix de recebimento mudou.
    'chave_pix_alterada',
]);

/**
 * D53: tipos que também saem por E-MAIL — tudo o que é de repasse, porque o
 * produtor abre o app pouco e a gestora precisa da cobrança onde ela lê.
 * Categoria única de descadastro ('repasses'): cada e-mail traz o link.
 */
export const EMAIL_CATEGORIA_POR_TIPO: Record<string, string> = Object.fromEntries(
    [
        'repasse_pago', 'repasse_comprovante', 'repasse_confirmado', 'repasse_comprovante_rejeitado', 'repasse_nao_recebido',
        'repasse_lembrete', 'repasse_atrasado', 'quinhao_atrasado',
        'repasse_vence_em_breve', 'repasse_vencido', 'repasse_vencido_7d',
        'quinhao_vencido', 'repasse_confirmar_2d', 'repasse_confirmar_7d', 'repasse_contestar_prazo',
    ].map((t) => [t, 'repasses'] as [string, string])
        // D125: o resultado da conferência do documento também vai por e-mail.
        .concat([['identidade_aprovada', 'identidade'], ['identidade_rejeitada', 'identidade']])
        // D178: nota fiscal atrasada, para quem modera.
        .concat([['moderacao_nota_atrasada', 'notas_atrasadas']]),
);

/** Tipos cujo evento o Mercado explica num modal ao abrir o pedido (`&evento=`). */
const comEvento = (tipo: string) => tipo.startsWith('pedido_') || tipo === 'reembolso_comprovante';

/**
 * Destino por TIPO, para os avisos cuja tela não se deduz da referência
 * (lembretes, repasses, avaliação de anúncio). Os demais caem na regra por
 * `ref_tipo` em `urlDe`.
 */
/** Fila da Moderação com o pedido a abrir. Só id com cara de UUID entra no endereço. */
function comPedido(url: string, id: string | null): string {
    return id && /^[0-9a-f-]{36}$/i.test(id) ? `${url}&pedido=${id}` : url;
}

const URL_POR_TIPO: Record<string, (refId: string | null) => string | null> = {
    // Rateio grupo→produtor: repasses têm aba própria (/repasses) — "Meus
    // repasses" (produtor confirma/recusa) e "Repasses do grupo" (admin), as
    // duas DENTRO da lente do grupo.
    // D53: o clique abre o LOTE certo (`lote=`), na face certa (`face=`):
    // o produtor cai em "Meus repasses" com o lote aberto para confirmar ou
    // recusar; a gestora cai em "Repasses do grupo" no lote em questão.
    repasse_pago: (id) => (id ? `/repasses?face=meus&lote=${id}` : '/repasses?face=meus'),
    repasse_comprovante: (id) => (id ? `/repasses?face=meus&lote=${id}` : '/repasses?face=meus'),
    repasse_contestar_prazo: (id) => (id ? `/repasses?face=meus&lote=${id}` : '/repasses?face=meus'),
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
    // Saiu na D174; fica o destino dos avisos antigos.
    repasse_bloqueio_proximo: () => '/repasses?face=grupo',
    // Produtor: "Meus repasses", onde vê o quinhão pendente e confirma quando cair.
    quinhao_atrasado: () => '/repasses?face=meus',
    quinhao_vencido: () => '/repasses?face=meus',
    // Conferência da noite: sem tela própria.
    conferencia_financas: () => '/moderacao',
    // Lembretes sem pedido específico → Vendas feitas.
    nota_lembrete: () => '/mercado?aba=vendas',
    // Avaliação de um anúncio → a página do produto, onde as notas aparecem.
    nova_avaliacao: (id) => (id ? `/produto/${id}` : null),
    // D171: falta o dia do repasse → a seção Repasse das Configurações do grupo.
    repasse_cadastro_faltando: (id) => (id ? `/grupos/${id}?repasse=1` : '/grupos'),
    // Convite → Perfil → Meus grupos, onde a seção Convites vive.
    grupo_convite: () => '/grupos',
    // D93 (2026-11-23): avisos da operadora → aba de administração
    // Mensalidades (aviso de plataforma, sem lente — ver TIPOS_SEMPRE_PESSOAIS).
    mensalidade_comprovante_recebido: () => '/mensalidades',
    mensalidade_vence_operadora: () => '/mensalidades',
    // D95: quem quer vender cai no formulário "Quero vender", onde está a
    // mensagem da moderação e o campo do documento; quem modera, na fila.
    vendedor_documento_pedido: () => '/mercado?vender=1',
    vendedor_documento_enviado: () => '/moderacao?aba=vendedores',
    // D106: correção de CPF — quem modera cai na fila de vendedores (o bloco
    // "Correções de CPF" fica no topo); quem pediu, nas Configurações do perfil.
    cpf_correcao_pedida: () => '/moderacao?aba=vendedores',
    // D143: cada aviso de "chegou algo para conferir" abre a aba da fila dele.
    // D160 (2026-12-20): o aviso leva o id do pedido (`pedido=`); a tela da
    // Moderação abre na fila certa, com o cartão daquele pedido já aberto.
    moderacao_vendedor_pedido: (id) => comPedido('/moderacao?aba=vendedores', id),
    moderacao_grupo_pedido: (id) => comPedido('/moderacao?aba=grupos', id),
    moderacao_identidade_enviada: (id) => comPedido('/moderacao?aba=identidades', id),
    // A fila de sementes saiu (D177); fica o destino dos avisos antigos.
    moderacao_sementes_pedido: () => '/moderacao',
    moderacao_denuncia: () => '/moderacao?aba=denuncias',
    moderacao_denuncia_usuario: () => '/moderacao?aba=denuncias',
    // D178: a parte fiscal tem aba própria (o primeiro tipo é o dos avisos antigos).
    moderacao_entrega_sem_nota: () => '/moderacao?aba=notas',
    moderacao_nota_atrasada: () => '/moderacao?aba=notas',
    // D179: teto de vendas pagas e ainda não entregues.
    moderacao_pedido_grande: () => '/moderacao?aba=abertas',
    moderacao_nao_recebi: () => '/moderacao?aba=abertas',
    compra_liberada: () => '/mercado?carrinho=1',
    venda_aguarda_liberacao: () => '/mercado?aba=vendas',
    // Alerta de segurança → a aba Segurança (abre em Alertas).
    seguranca_alerta: () => '/seguranca',
    chave_pix_alterada: () => '/perfil',
    cpf_correcao_aprovada: () => '/perfil',
    cpf_correcao_recusada: () => '/perfil',
    // D125: a página do entregador mostra o estado do documento de qualquer
    // conta e é onde se envia outro quando o primeiro é recusado.
    identidade_aprovada: () => '/entregador',
    identidade_rejeitada: () => '/entregador',
};

/**
 * Avisos que abrem SEMPRE na lente pessoal, mesmo com `dados.grupo` carimbado:
 *   • o convite é para a pessoa (ela ainda não está no grupo);
 *   • os da operadora das mensalidades abrem uma aba de administração, que
 *     não existe sob lente de grupo — os emitidos antes de 2026-11-23 ainda
 *     trazem o grupo da plataforma carimbado;
 *   • os da moderação (D143) abrem a aba Moderação, que também não existe
 *     sob lente de grupo — sem isto, o aviso do pedido de um grupo jogava a
 *     moderadora para a lente daquele grupo.
 */
const TIPOS_SEMPRE_PESSOAIS: ReadonlySet<string> = new Set([
    'grupo_convite', 'mensalidade_comprovante_recebido', 'mensalidade_vence_operadora',
    'vendedor_documento_enviado', 'cpf_correcao_pedida',
    'moderacao_vendedor_pedido', 'moderacao_grupo_pedido', 'moderacao_identidade_enviada',
    'moderacao_sementes_pedido', 'moderacao_denuncia', 'moderacao_denuncia_usuario',
    'moderacao_entrega_sem_nota', 'moderacao_nota_atrasada', 'moderacao_pedido_grande', 'moderacao_nao_recebi',
    // D179: o carrinho é da pessoa.
    'compra_liberada',
    // A aba Segurança também não existe sob lente de grupo.
    'seguranca_alerta',
]);

type Lado = 'comprador' | 'vendedor' | null;

/**
 * D151 (2026-12-19): avisos de APROVAÇÃO abrem o app com um modal de boas
 * notícias (AvisoDeAprovacao.vue). O link leva o ID do aviso (`aviso=<id>`),
 * não o texto: o app busca o aviso na conta de quem está logado e só então
 * mostra o modal. Um link montado à mão por outra pessoa não acha aviso
 * nenhum e não mostra nada — ninguém consegue fazer a tela dizer "você foi
 * autorizada" a quem não foi.
 */
function comAviso(url: string, id: string | undefined): string {
    if (!id) return url;
    return `${url}${url.includes('?') ? '&' : '?'}aviso=${id}`;
}

/** Quem emite a aprovação de venda carimba `dados.evento = 'aprovada'`. */
export const EVENTO_APROVADA = 'aprovada';
/** A revogação foi revertida: a pessoa ou o grupo volta a vender. */
export const EVENTO_REATIVADA = 'reativada';
/** D163: o pedido de documento ao GRUPO carimba `dados.evento = 'documento_pedido'`. */
export const EVENTO_DOCUMENTO_PEDIDO = 'documento_pedido';

/**
 * Para onde o CLIQUE leva (sino e push), sem a lente — quem a carimba é
 * `comLente`. `lado` só importa para pedidos: o mesmo tipo (ex.:
 * pedido_cancelado) avisa comprador E vendedor, e cada um abre a sua aba —
 * Compras feitas (com o modal do evento) ou Vendas feitas com o pedido aberto.
 * `null` = aviso sem tela própria (o clique só marca como lido).
 */
function urlDe(n: { id?: string; tipo: string; ref_tipo: string | null; ref_id: string | null; dados?: any }, lado: Lado): string | null {
    // D151: aprovações abrem com o modal (ver `comAviso`). A identidade segue
    // caindo na página do documento; a venda, em Vendas (2026-12-27, pedido
    // dela), na lente da pessoa ou na do grupo que foi autorizado.
    if (n.tipo === 'identidade_aprovada') return comAviso('/entregador', n.id);
    if (n.tipo === 'vendedor_autorizado' && n.dados?.evento === EVENTO_APROVADA) {
        return comAviso('/mercado?aba=vendas', n.id);
    }
    if (n.tipo === 'grupo_vendedor_autorizado' && n.dados?.evento === EVENTO_APROVADA) {
        return comAviso('/mercado?aba=vendas', n.id);
    }
    // Autorização devolvida depois de uma revogação: também é aprovação.
    if ((n.tipo === 'vendedor_autorizado' || n.tipo === 'grupo_vendedor_autorizado') && n.dados?.evento === EVENTO_REATIVADA) {
        return '/mercado?aba=vendas';
    }
    // D163 (2026-12-24, pedido dela): a moderação pediu um documento ao GRUPO.
    // Mesmo endereço do pedido feito à pessoa (`vendedor_documento_pedido`);
    // a lente do grupo, carimbada no aviso, faz o Mercado abrir o "Vender pelo
    // grupo" em vez do "Quero vender".
    if (n.tipo === 'grupo_vendedor_autorizado' && n.dados?.evento === EVENTO_DOCUMENTO_PEDIDO) {
        return '/mercado?vender=1';
    }
    const porTipo = URL_POR_TIPO[n.tipo];
    if (porTipo) return porTipo(n.ref_id);
    const id = n.ref_id;
    switch (n.ref_tipo) {
        case 'compra':
            if (!id) return '/mercado';
            if (lado === 'comprador') return comEvento(n.tipo) ? `/mercado?compra=${id}&evento=${n.tipo}` : `/mercado?compra=${id}`;
            return `/mercado?venda=${id}`;
        case 'produto_venda':
            // Anúncio aguardando aprovação / aprovado / reprovado → Mercado (Vender).
            return id ? `/mercado?anuncio=${id}` : '/mercado';
        case 'grupo':
            // D93: avisos da mensalidade do GRUPO (confirmada, recusada, vence,
            // venceu, suspensa) → Configurações do grupo, já rolando até a
            // caixa da Mensalidade (`mensalidade=1`), onde se paga.
            if (id && n.tipo.startsWith('mensalidade_')) return `/grupos/${id}?mensalidade=1`;
            // Concessão/revogação/entrada/saída → a página do próprio grupo.
            return id ? `/grupos/${id}` : '/grupos';
        case 'grupo_convite':
            return '/grupos';
        case 'mensalidade':
            // D93: mensalidade da PESSOA → Configurações do perfil, onde ela paga.
            // (A do grupo usa ref 'grupo' e cai na página do grupo, acima.)
            return '/perfil?mensalidade=1';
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
function comLente(url: string, lente: string): string {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}lente=${lente}`;
}

interface NotifRef {
    /** Ausente só em chamadas de teste; com ele as aprovações ganham `aviso=<id>`. */
    id?: string;
    usuario_id: string;
    tipo: string;
    ref_tipo: string | null;
    ref_id: string | null;
    dados: any;
}

export interface Destino {
    /** `'eu'` (lente pessoal) ou o id do grupo em cuja lente o aviso vive. */
    lente: string;
    /** Rota que o clique abre, sem a lente; `null` = sem destino. */
    url: string | null;
    /** Rótulo do grupo para o sino (`dados.grupo`), quando o aviso é de grupo. */
    grupo: { id: string; nome: string } | null;
}

/** Nome atual dos grupos (tabela temporal grupo_nomes) para o rótulo do sino. */
async function nomesDosGrupos(ids: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (ids.length === 0) return out;
    const rows = await prisma.grupo.findMany({
        where: { id: { in: ids } },
        select: { id: true, razao_social: true, grupo_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } },
    });
    for (const g of rows) out.set(g.id, g.grupo_nomes?.[0]?.nome ?? g.razao_social ?? 'Grupo');
    return out;
}

const idsDe = (rows: NotifRef[], refTipo: string) =>
    Array.from(new Set(rows.filter((r) => r.ref_tipo === refTipo && r.ref_id).map((r) => r.ref_id as string)));

/**
 * Resolve, em lote, a LENTE e o DESTINO de cada notificação — a base tanto do
 * push (na criação) quanto do sino (na listagem e no evento em tempo real).
 *
 * A lente vem de `dados.grupo` quando o emissor a carimbou. Quando não
 * carimbou (avisos antigos, anteriores ao carimbo), deduz pela referência:
 * pedido → grupo do LADO de quem recebe (comprador ou vendedor); anúncio →
 * grupo vendedor; grupo/lote de repasse/
 * autorização → o grupo da linha. Sem isso todo aviso antigo virava
 * "pessoal", e quem estava na lente do grupo era jogado para fora dela ao
 * clicar — o pedido "sumia".
 *
 * Exceção por tipo: o CONVITE é para a pessoa (ela ainda não está no grupo),
 * então fica na lente pessoal mesmo com `dados.grupo` preenchido para o rótulo.
 */
export async function destinosDe(rows: NotifRef[]): Promise<Destino[]> {
    const compraIds = Array.from(new Set(idsDe(rows, 'compra')));
    const compras = new Map<string, { usuario_comprador_id: string; grupo_comprador_id: string | null; grupo_vendedor_id: string | null }>();
    if (compraIds.length) {
        for (const c of await prisma.compra.findMany({
            where: { id: { in: compraIds } },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true },
        })) compras.set(c.id, c);
    }
    const grupoDeRef = new Map<string, string | null>(); // `${ref_tipo}:${ref_id}` → grupoId
    const anuncioIds = idsDe(rows, 'produto_venda');
    if (anuncioIds.length) {
        for (const p of await prisma.produtoVenda.findMany({ where: { id: { in: anuncioIds } }, select: { id: true, grupo_vendedor_id: true } })) {
            grupoDeRef.set(`produto_venda:${p.id}`, p.grupo_vendedor_id);
        }
    }
    const loteIds = idsDe(rows, 'grupo_repasse_lote');
    if (loteIds.length) {
        for (const l of await prisma.grupoRepasseLote.findMany({ where: { id: { in: loteIds } }, select: { id: true, grupo_id: true } })) {
            grupoDeRef.set(`grupo_repasse_lote:${l.id}`, l.grupo_id);
        }
    }
    const autIds = idsDe(rows, 'grupo_vendedor_autorizacao');
    if (autIds.length) {
        for (const a of await prisma.grupoVendedorAutorizacao.findMany({ where: { id: { in: autIds } }, select: { id: true, grupo_id: true } })) {
            grupoDeRef.set(`grupo_vendedor_autorizacao:${a.id}`, a.grupo_id);
        }
    }

    const parcial = rows.map((n) => {
        let lado: Lado = null;
        let grupoDaRef: string | null = null;
        if (n.ref_tipo === 'compra' && n.ref_id) {
            const c = compras.get(n.ref_id);
            if (c) {
                lado = c.usuario_comprador_id === n.usuario_id ? 'comprador' : 'vendedor';
                grupoDaRef = lado === 'comprador' ? c.grupo_comprador_id : c.grupo_vendedor_id;
            }
        } else if (n.ref_tipo === 'grupo' && n.ref_id) {
            grupoDaRef = n.ref_id;
        } else if (n.ref_tipo && n.ref_id) {
            grupoDaRef = grupoDeRef.get(`${n.ref_tipo}:${n.ref_id}`) ?? null;
        }
        const carimbado: string | null = typeof n.dados?.grupo?.id === 'string' ? n.dados.grupo.id : null;
        const grupoId = TIPOS_SEMPRE_PESSOAIS.has(n.tipo) ? null : (carimbado ?? grupoDaRef);
        return { n, lado, grupoId, carimbado };
    });

    // Rótulo do grupo para os avisos antigos (sem `dados.grupo`) que resolveram
    // para um grupo — o sino mostra "🏢 Grupo" em vez de "Seu perfil".
    const semRotulo = Array.from(new Set(parcial.filter((p) => p.grupoId && !p.carimbado).map((p) => p.grupoId as string)));
    const nomes = await nomesDosGrupos(semRotulo);

    return parcial.map(({ n, lado, grupoId, carimbado }) => {
        const grupo = grupoId
            ? (carimbado === grupoId && typeof n.dados?.grupo?.nome === 'string'
                ? { id: grupoId, nome: n.dados.grupo.nome as string }
                : { id: grupoId, nome: nomes.get(grupoId) ?? 'Grupo' })
            : null;
        return { lente: grupoId ?? LENTE_PESSOAL, url: urlDe(n, lado), grupo };
    });
}

export interface CreateNotificacaoInput {
    usuarioId: string;
    tipo: string;
    titulo: string;
    corpo?: string | null;
    refTipo?: string | null;
    refId?: string | null;
    dados?: Record<string, unknown> | null;
    /**
     * Quando a notificação é SOBRE um grupo (venda de anúncio do grupo, repasse,
     * concessão de permissão, aprovação de anúncio…), passe o id do grupo. O
     * create() resolve o nome atual e o grava em `dados.grupo` = { id, nome },
     * para o sino rotular de qual grupo é a mensagem — sem isso, avisos de grupo
     * e pessoais se misturam sem distinção. Ausente = notificação pessoal.
     */
    grupoId?: string | null;
    createdBy?: string | null;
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

async function toView(rows: any[]) {
    const [map, destinos] = await Promise.all([
        fetchUserProfiles(rows.map((r) => r.created_by)),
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
function viewDe(r: any, destino: Destino, autor: any) {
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

export class NotificacaoService {
    /**
     * Create a notification for `usuarioId`. Best-effort: callers wrap this so a
     * notification failure never breaks the main flow. A user is never notified
     * about their own action (createdBy === usuarioId → skipped).
     */
    static async create(input: CreateNotificacaoInput) {
        if (!input.usuarioId) return null;
        if (input.createdBy && input.createdBy === input.usuarioId) return null;
        // Carimba o grupo em dados.grupo quando a notificação é sobre um grupo,
        // para o sino distinguir avisos de grupo dos pessoais.
        let dados = input.dados ?? null;
        if (input.grupoId) {
            const nome = (await nomesDosGrupos([input.grupoId])).get(input.grupoId);
            if (nome) dados = { ...(dados ?? {}), grupo: { id: input.grupoId, nome } };
        }
        const row = await prisma.notificacao.create({
            data: {
                usuario_id: input.usuarioId,
                tipo: input.tipo,
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                ref_tipo: input.refTipo ?? null,
                ref_id: input.refId ?? null,
                dados: (dados ?? undefined) as any,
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
            RealtimeBus.emit(input.usuarioId, 'notificacao', viewDe(row, destino, null));
        } catch (e) {
            console.error('RealtimeBus emit (notificacao) falhou:', e);
        }
        // Web push nos tipos que pedem ação fora do app (o vendedor está na
        // roça, não com o site aberto). Whitelist de propósito: o sino recebe
        // tudo, o bolso só o que muda o dia. Best-effort, como o bus acima.
        if (PUSH_TIPOS.has(input.tipo) && destino.url) {
            PushService.sendToUser(input.usuarioId, {
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                url: comLente(destino.url, destino.lente),
                tipo: input.tipo,
            }).catch((e) => console.error('PushService (notificacao) falhou:', e));
        }
        // D53: e-mail nos avisos de repasse (categoria com descadastro). O
        // link é o MESMO do push — abre a tela certa na lente certa, e o
        // login preserva o destino. Best-effort, como o push.
        const categoria = EMAIL_CATEGORIA_POR_TIPO[input.tipo];
        if (categoria) {
            EmailAvisoService.enviar(input.usuarioId, {
                categoria,
                titulo: input.titulo,
                corpo: input.corpo ?? null,
                url: destino.url ? comLente(destino.url, destino.lente) : null,
            }).catch((e) => console.error('EmailAvisoService (notificacao) falhou:', e));
        }
        return { id: row.id };
    }

    /** Best-effort wrapper — logs and swallows errors so emission never throws into a flow. */
    static async emit(input: CreateNotificacaoInput): Promise<void> {
        try {
            await this.create(input);
        } catch (e) {
            console.error('NotificacaoService.emit falhou:', e);
        }
    }

    static async list(usuarioId: string, args: { onlyUnread?: boolean; limit?: number; before?: Date | null }) {
        const rows = await prisma.notificacao.findMany({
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

    static async unreadCount(usuarioId: string): Promise<number> {
        return prisma.notificacao.count({ where: { usuario_id: usuarioId, lida: false } });
    }

    static async markRead(id: string, usuarioId: string) {
        const n = await prisma.notificacao.findUnique({ where: { id }, select: { usuario_id: true } });
        if (!n) throw new NotFoundError('Notificação');
        if (n.usuario_id !== usuarioId) throw new ForbiddenError('Notificação de outro usuário');
        await prisma.notificacao.update({ where: { id }, data: { lida: true, lida_at: new Date() } });
        return { ok: true };
    }

    static async markAllRead(usuarioId: string) {
        const r = await prisma.notificacao.updateMany({
            where: { usuario_id: usuarioId, lida: false },
            data: { lida: true, lida_at: new Date() },
        });
        return { ok: true, atualizadas: r.count };
    }
}
