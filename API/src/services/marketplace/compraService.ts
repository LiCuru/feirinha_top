import QRCode from 'qrcode';
import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError, ConflictError } from '../../middleware/errorHandler';
import { randomUUID } from 'crypto';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { FiscalService, MotivoNota } from '../fiscal/fiscalService';
import { parseChaveNFe, somenteDigitos, formatarCnpj } from '../fiscal/documentos';
import { AccessGrantService } from '../security/accessGrantService';
import { PixManualService } from './pixManualService';
import { ContaBancariaApiService } from './pixBanco/contaBancariaApiService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { NotificacaoService } from './notificacaoService';
import { PlataformaComissaoService } from './plataformaComissaoService';
import { FreteService, FreteEscolha, FreteMetodo } from './freteService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { GrupoRepasseService } from './grupoRepasseService';
import { SpacesService } from '../infra/spacesService';
import { ImageService } from '../content/imageService';
import { CompraBloqueioService, LadoVendedor } from './compraBloqueioService';
import { CompraQuarentenaService } from './compraQuarentenaService';
import { DenunciaService } from '../social/denunciaService';
import { AdminActionLogService } from '../security/adminActionLogService';

// ── About this service ──────────────────────────────────────────────────────
// Phase A multi-variant marketplace. The buyer transacts on a variant
// (produto_unidade_tipo), not on the listing. Stock is claimed per variant
// via SELECT … FOR UPDATE SKIP LOCKED on produto_unidade, which makes
// concurrent buyers race-safe without per-listing serialization.
//
// State machine on each pack (produto_unidade):
//   disponivel ──claim──► reservado ──paid──► vendido ──refund──► devolvido
//                            │
//                            ├──unpaid order expires──► disponivel (expirarPedidosNaoPagos)
//                            └──cancel/refund-while-reservado──► disponivel

const compraSelect = {
    id: true,
    usuario_comprador_id: true,
    usuario_vendedor_id: true,
    grupo_vendedor_id: true,
    status: true,
    payment_method: true,
    total_amount: true,
    timestamp: true,
    paid_at: true,
    frete_metodo: true,
    frete_valor: true,
    frete_servico: true,
    frete_prazo_dias: true,
    frete_rastreio: true,
    frete_custo_real: true,
    frete_custo_pago_por: true,
    frete_comprovante_imagem_id: true,
    frete_comprovante_em: true,
    reembolso_comprovante_imagem_id: true,
    // Histórico append-only dos comprovantes do reembolso (mais recente primeiro).
    reembolso_comprovantes: {
        select: { id: true, imagem_id: true, enviado_em: true, enviado_por: true, e2e_id: true },
        orderBy: { enviado_em: 'desc' as const },
    },
    reembolso_comprovante_em: true,
    reembolso_confirmado_em: true,
    reembolso_contestado_em: true,
    reembolso_contestado_nota: true,
    reembolso_e2e_id: true,
    reembolso_encerrado_auto: true,
    liberacao_prevista: true,
    // Nota fiscal do pedido (snapshot do emitente + chave/arquivo) e
    // comprador em nome de grupo (snapshot do destinatário).
    vendedor_perfil_fiscal: true,
    vendedor_documento: true,
    vendedor_uf: true,
    nota_fiscal_chave: true,
    nota_fiscal_modelo: true,
    nota_fiscal_imagem_id: true,
    nota_fiscal_anexada_em: true,
    nota_fiscal_anexada_por: true,
    nota_fiscal_solicitada_em: true,
    grupo_comprador_id: true,
    comprador_documento: true,
    comprador_razao_social: true,
    eventos: {
        select: { de_status: true, para_status: true, acao: true, ator_id: true, ator_grupo_id: true, nota: true, criado_em: true, imagem: { select: { imagem_url: true } } },
        orderBy: { criado_em: 'asc' as const },
    },
    itens: {
        select: {
            id: true,
            produto_unidade_tipo_id: true,
            post_id: true,
            quantidade: true,
            preco_unitario_snapshot: true,
            quantidade_por_unidade_snapshot: true,
            titulo_snapshot: true,
            unidade_snapshot: true,
            rotulo_snapshot: true,
            nao_entregue: true,
            nao_entregue_informado_at: true,
            nao_entregue_note: true,
        },
    },
    pagamento: {
        select: {
            id: true,
            pix_status: true,
            pix_key: true,
            comprovante_imagem_id: true,
            comprovante_enviado_em: true,
            comprovantes: {
                select: { id: true, imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true, nota: true, e2e_id: true },
                orderBy: { enviado_em: 'desc' as const },
            },
            qr_code_text: true,
            qr_code_image_url: true,
            txid: true,
            pix_amount: true,
            expires_at: true,
            paid_at: true,
            conta_bancaria_api_id: true,
            seller_amount: true,
            platform_amount: true,
            splits: true,
            split_mode: true,
        },
    },
    endereco: {
        select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true },
    },
};

/**
 * WhatsApp PÚBLICO de quem vende — só no modo manual e só enquanto o pedido
 * aguarda pagamento: é o canal do "manda o comprovante aqui". Respeita a
 * escolha de visibilidade (publico=true) do vendedor/grupo; sem número
 * público o front cai no texto genérico ("combine com o vendedor").
 */
/**
 * Quando o bloco de reembolso existe no pedido. 'reembolsado' sempre. Pedido
 * CANCELADO também pode dever dinheiro: no Pix manual o comprador paga direto
 * na chave e anexa o comprovante, e o pedido pode ser cancelado depois disso
 * (desistência, cancelamento pelo vendedor, encerramento automático). Entra
 * quando o vendedor já anexou o comprovante da devolução, ou quando o
 * comprador tem comprovante de pagamento ainda não recusado — a recusa
 * ("não confere") é o vendedor dizendo que não há o que devolver.
 */
function reembolsoAplicavel(c: any): boolean {
    if (c.status === 'reembolsado') return true;
    if (c.status !== 'cancelado') return false;
    if (c.reembolso_comprovante_imagem_id || (c.reembolso_comprovantes?.length ?? 0) > 0) return true;
    const comprovantes: Array<{ rejeitado_em: Date | null }> = c.pagamento?.comprovantes ?? [];
    return comprovantes.some((cp) => !cp.rejeitado_em);
}

async function whatsappVendedor(c: any): Promise<string | null> {
    if (c.pagamento?.split_mode !== 'manual' || c.pagamento?.pix_status === 'paid') return null;
    return whatsappPublicoDoVendedor(c);
}

/** WhatsApp de cada lado do pedido (o chat interno saiu em 2026-10-11).
 *  Vendedor: o número PÚBLICO do grupo, ou o número de quem vende (o
 *  primeiro cadastrado, público ou não — quem vende aceitou ser achado por
 *  quem comprou). Comprador: o primeiro número cadastrado (exigido no
 *  checkout). Só circula dentro do pedido: cada lado vê o do outro. */
async function whatsappDoVendedorParaPedido(c: any): Promise<string | null> {
    if (c.grupo_vendedor_id) return whatsappPublicoDoVendedor(c);
    if (!c.usuario_vendedor_id) return null;
    const w = await prisma.usuarioWhatsapp.findFirst({
        where: { usuario_id: c.usuario_vendedor_id, deleted_at: null },
        orderBy: { added_at: 'asc' },
        select: { whatsapp_number: true },
    });
    return w?.whatsapp_number ?? null;
}
async function whatsappDoComprador(c: any): Promise<string | null> {
    if (!c.usuario_comprador_id) return null;
    const w = await prisma.usuarioWhatsapp.findFirst({
        where: { usuario_id: c.usuario_comprador_id, deleted_at: null },
        orderBy: { added_at: 'asc' },
        select: { whatsapp_number: true },
    });
    return w?.whatsapp_number ?? null;
}

/** Número público de quem vende (grupo ou pessoa), sem depender do modo de
 *  pagamento. */
async function whatsappPublicoDoVendedor(c: any): Promise<string | null> {
    if (c.grupo_vendedor_id) {
        const w = await prisma.grupoWhatsapp.findFirst({
            where: { grupo_id: c.grupo_vendedor_id, publico: true, deleted_at: null },
            orderBy: { added_at: 'asc' },
            select: { whatsapp_number: true },
        });
        return w?.whatsapp_number ?? null;
    }
    if (c.usuario_vendedor_id) {
        const w = await prisma.usuarioWhatsapp.findFirst({
            where: { usuario_id: c.usuario_vendedor_id, publico: true, deleted_at: null },
            orderBy: { added_at: 'asc' },
            select: { whatsapp_number: true },
        });
        return w?.whatsapp_number ?? null;
    }
    return null;
}

/** Comprovantes do Pix (modo manual) — histórico APPEND-ONLY, mais recente
 *  primeiro. As FKs de imagem não têm relação Prisma (padrão repasse.*), então
 *  o join é feito aqui em lote. `comprovante` (o mais recente) mantém a forma
 *  antiga para os consumidores existentes; em cada item do histórico,
 *  `conferido` marca o que já existia na hora da baixa — o material que o
 *  vendedor tinha diante de si ao confirmar. `is_pdf` decide no front entre
 *  <img> inline e botão de download. */
// Motivos enumerados da recusa de comprovante (D37) — chips no front, nunca
// campo aberto obrigatório. 'outro' exige nota.
export const RECUSA_MOTIVOS = ['valor_diferente', 'favorecido_errado', 'nao_esta_no_extrato', 'ilegivel', 'outro'] as const;
export type RecusaMotivo = typeof RECUSA_MOTIVOS[number];
const RECUSA_ROTULO: Record<RecusaMotivo, string> = {
    valor_diferente: 'Valor diferente',
    favorecido_errado: 'Favorecido errado',
    nao_esta_no_extrato: 'Não está no extrato',
    ilegivel: 'Ilegível',
    outro: 'Outro',
};

// Motivos do cancelamento — o "Pedido cancelado" seco acabou (D37).
export const CANCELAMENTO_MOTIVOS = ['comprovante_nao_conferido', 'desistencia', 'sem_estoque', 'outro'] as const;
export type CancelamentoMotivo = typeof CANCELAMENTO_MOTIVOS[number];
const CANCELAMENTO_ROTULO: Record<CancelamentoMotivo, string> = {
    comprovante_nao_conferido: 'Comprovante não conferido',
    desistencia: 'Desistência',
    sem_estoque: 'Sem estoque',
    outro: 'Outro',
};

type ComprovantePixItem = {
    id: string | null; imagem_url: string | null; enviado_em: Date; is_pdf: boolean; conferido: boolean;
    // Recusa pelo vendedor (D37) — o comprovante fica, marcado.
    rejeitado_em: Date | null; motivo: string | null; nota: string | null;
    e2e_id: string | null;
};
interface ComprovanteReembolsoItem {
    id: string | null;
    imagem_url: string | null;
    enviado_em: Date;
    is_pdf: boolean;
    e2e_id: string | null;
    /** Quem anexou (id) — numa venda de grupo, o membro que fez a devolução. */
    enviado_por: string | null;
}

/** Comprovantes do REEMBOLSO — histórico append-only, mais recente primeiro.
 *  Fallback pré-migração: só o ponteiro antigo preenchido → histórico de uma
 *  linha. Cada arquivo sai pelo proxy autenticado por imagem. */
async function comprovantesReembolso(c: any, ctx?: CompraCtx): Promise<ComprovanteReembolsoItem[]> {
    let rows: Array<{ id?: string; imagem_id: string | null; enviado_em: Date; e2e_id?: string | null; enviado_por?: string | null }> = c.reembolso_comprovantes ?? [];
    if (rows.length === 0 && c.reembolso_comprovante_imagem_id) {
        rows = [{ imagem_id: c.reembolso_comprovante_imagem_id, enviado_em: c.reembolso_comprovante_em ?? new Date(0), e2e_id: c.reembolso_e2e_id ?? null, enviado_por: c.usuario_vendedor_id ?? null }];
    }
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.imagem_id).filter((x): x is string => !!x);
    let mime: Map<string, string | null>;
    if (ctx) {
        mime = ctx.imagemMime;
    } else {
        const imgs = ids.length ? await prisma.imagem.findMany({ where: { id: { in: ids } }, select: { id: true, mime_type: true } }) : [];
        mime = new Map(imgs.map((i) => [i.id, i.mime_type]));
    }
    return rows.map((r) => ({
        id: r.id ?? null,
        imagem_url: r.imagem_id ? `/auth/compras/${c.id}/reembolso-comprovantes/${r.imagem_id}/arquivo` : null,
        enviado_em: r.enviado_em,
        is_pdf: (r.imagem_id ? mime.get(r.imagem_id) ?? '' : '').toLowerCase() === 'application/pdf',
        e2e_id: r.e2e_id ?? null,
        enviado_por: r.enviado_por ?? null,
    }));
}

/**
 * Recibo da postagem nos Correios no shape dos comprovantes de Pix (o cliente
 * reusa o mesmo visor nos cards de compra e de venda). `imagem_url` é o proxy
 * autenticado — o arquivo mora no bucket privado.
 */
async function comprovanteFrete(c: any, ctx?: CompraCtx): Promise<{ imagem_url: string; enviado_em: Date; is_pdf: boolean } | null> {
    const id: string | null = c.frete_comprovante_imagem_id ?? null;
    if (!id) return null;
    let mimeType: string | null | undefined;
    if (ctx) {
        mimeType = ctx.imagemMime.get(id);
    } else {
        const img = await prisma.imagem.findUnique({ where: { id }, select: { mime_type: true } });
        mimeType = img?.mime_type;
    }
    return {
        imagem_url: `/auth/compras/${c.id}/frete-comprovante/arquivo`,
        enviado_em: c.frete_comprovante_em ?? c.timestamp ?? new Date(0),
        is_pdf: (mimeType ?? '').toLowerCase() === 'application/pdf',
    };
}

async function comprovantesPix(c: any): Promise<{
    comprovante: ComprovantePixItem | null;
    comprovantes: ComprovantePixItem[];
}> {
    let rows: Array<{ id?: string; imagem_id: string | null; enviado_em: Date; rejeitado_em?: Date | null; motivo?: string | null; nota?: string | null; e2e_id?: string | null }> = c.pagamento?.comprovantes ?? [];
    // Fallback pré-migração: histórico ainda vazio mas com o ponteiro antigo
    // preenchido — trata o slot único como um histórico de uma linha.
    if (rows.length === 0 && c.pagamento?.comprovante_imagem_id) {
        rows = [{ imagem_id: c.pagamento.comprovante_imagem_id, enviado_em: c.pagamento.comprovante_enviado_em }];
    }
    if (rows.length === 0) return { comprovante: null, comprovantes: [] };
    const ids = rows.map((r) => r.imagem_id).filter((x): x is string => !!x);
    const imgs = ids.length
        ? await prisma.imagem.findMany({
              where: { id: { in: ids } },
              select: { id: true, imagem_url: true, mime_type: true },
          })
        : [];
    const byId = new Map(imgs.map((i) => [i.id, i]));
    const paidAt: Date | null = c.pagamento?.paid_at ?? null;
    const comprovantes = rows.map((r) => {
        const img = r.imagem_id ? byId.get(r.imagem_id) : undefined;
        const stored = img?.imagem_url ?? null;
        // Comprovante é documento bancário: o objeto é privado e NUNCA tem URL
        // pública — o que sai daqui é o caminho do proxy autenticado da API.
        // Exceção: data-URI (seed) já é o próprio arquivo, vai como está.
        const url = !stored
            ? null
            : stored.startsWith('data:')
                ? stored
                : `/auth/compras/${c.id}/comprovantes/${r.imagem_id}/arquivo`;
        return {
            id: r.id ?? null,
            imagem_url: url,
            enviado_em: r.enviado_em,
            is_pdf: (img?.mime_type ?? '').toLowerCase() === 'application/pdf',
            conferido: !!paidAt && r.enviado_em <= paidAt,
            rejeitado_em: r.rejeitado_em ?? null,
            motivo: r.motivo ?? null,
            nota: r.nota ?? null,
            e2e_id: r.e2e_id ?? null,
        };
    });
    return { comprovante: comprovantes[0] ?? null, comprovantes };
}

/**
 * Bloco `comprador_grupo` do DTO — só em compra em nome do grupo. O vendedor
 * copia daqui o destinatário da nota (razão social, CNPJ, endereço completo).
 */
function compradorGrupoDto(c: any, nomePessoa: string | null, grupos: Map<string, any>) {
    if (!c.grupo_comprador_id) return null;
    const cnpj = somenteDigitos(c.comprador_documento);
    const e = c.endereco;
    const enderecoCompleto = e
        ? [e.logradouro, e.complemento, e.bairro, e.localidade && e.uf ? `${e.localidade} - ${e.uf}` : e.localidade || e.uf, e.cep ? `CEP ${e.cep}` : null].filter(Boolean).join(', ')
        : null;
    return {
        tipo: 'grupo' as const,
        grupo_id: c.grupo_comprador_id,
        nome: grupos.get(c.grupo_comprador_id)?.nome ?? c.comprador_razao_social ?? null,
        razao_social: c.comprador_razao_social ?? null,
        cnpj: cnpj.length === 14 ? formatarCnpj(cnpj) : null,
        endereco_completo: enderecoCompleto,
        por: nomePessoa,
    };
}

/** Bloco `nota_fiscal` do DTO — mesma regra do aviso de marcarEntregue (`exigida` = a lei exige; não trava). */
function notaFiscalDto(c: any) {
    const compradorCnpj = !!c.comprador_documento && somenteDigitos(c.comprador_documento).length === 14;
    const motivo: MotivoNota = FiscalService.motivoNota({
        vendedorPerfil: c.vendedor_perfil_fiscal,
        freteMetodo: c.frete_metodo,
        compradorCnpj,
        solicitada: !!c.nota_fiscal_solicitada_em,
    });
    const anexada = !!c.nota_fiscal_chave || !!c.nota_fiscal_imagem_id;
    const STATUS_ABERTOS = ['pago', 'separado', 'conferido'];
    return {
        exigida: motivo !== null,
        motivo,
        mensagem: motivo ? FiscalService.mensagemNota(motivo) : null,
        vendedor_perfil_fiscal: c.vendedor_perfil_fiscal ?? 'nao_contribuinte',
        modelo_exigido: FiscalService.modeloExigido(compradorCnpj),
        chave: c.nota_fiscal_chave ?? null,
        modelo: c.nota_fiscal_modelo ?? null,
        tem_arquivo: !!c.nota_fiscal_imagem_id,
        arquivo_url: c.nota_fiscal_imagem_id ? `/auth/compras/${c.id}/nota-fiscal/arquivo` : null,
        anexada,
        anexada_em: c.nota_fiscal_anexada_em ?? null,
        solicitada_em: c.nota_fiscal_solicitada_em ?? null,
        // Pedir só faz sentido quando a nota AINDA não é exigida por outro
        // motivo (Correios, comprador CNPJ, perfil) — senão o botão seria ruído.
        pode_solicitar: motivo === null && !anexada && !c.nota_fiscal_solicitada_em && !compradorCnpj
            && FiscalService.podeSolicitarNota(c.vendedor_perfil_fiscal)
            && STATUS_ABERTOS.includes(c.status),
    };
}

/**
 * Contexto pré-carregado para montar MUITOS pedidos de uma vez (listas):
 * em vez de ~6 consultas por pedido (produtor de cada item, perfis, grupos,
 * perecível, mime do comprovante), uma consulta por tabela para a lista
 * inteira. `toCompra` sem contexto (pedido avulso) continua consultando.
 */
interface CompraCtx {
    sellerByPost: Map<string, string | null>;
    perfis: Map<string, any>;
    grupos: Map<string, any>;
    naoPerecivel: Map<string, boolean>;
    imagemMime: Map<string, string | null>;
}

async function buildCompraCtx(rows: any[]): Promise<CompraCtx> {
    // Snapshot do emitente ausente (vendas antigas) → perfil atual, gravado.
    await FiscalService.preencherSnapshotEmitente(rows);
    const postIds = [...new Set(rows.flatMap((c) => ((c.itens ?? []) as any[]).map((i) => i.post_id)).filter(Boolean))];
    const posts = postIds.length
        ? await prisma.produtoVenda.findMany({ where: { id: { in: postIds } }, select: { id: true, usuario_vendedor_id: true, perecivel: true } })
        : [];
    const sellerByPost = new Map<string, string | null>(posts.map((p) => [p.id, p.usuario_vendedor_id]));
    const perecivelByPost = new Map<string, boolean>(posts.map((p) => [p.id, p.perecivel]));
    const naoPerecivel = new Map<string, boolean>();
    for (const c of rows) {
        naoPerecivel.set(c.id, ((c.itens ?? []) as any[]).some((i) => perecivelByPost.get(i.post_id) === false));
    }
    const userIds: (string | null | undefined)[] = [];
    const grupoIds: (string | null | undefined)[] = [];
    for (const c of rows) {
        userIds.push(c.usuario_comprador_id, c.usuario_vendedor_id);
        for (const e of c.eventos ?? []) userIds.push(e.ator_id);
        for (const r of c.reembolso_comprovantes ?? []) userIds.push(r.enviado_por);
        for (const i of c.itens ?? []) userIds.push(sellerByPost.get(i.post_id));
        const spRaw: any = c.pagamento?.splits ?? null;
        const prods: any[] = Array.isArray(spRaw?.produtores) ? spRaw.produtores : spRaw?.produtor?.id ? [spRaw.produtor] : [];
        for (const p of prods) userIds.push(p.id);
        grupoIds.push(c.grupo_vendedor_id, c.grupo_comprador_id);
    }
    const imagemIds = [...new Set(rows.flatMap((c) => [
        c.reembolso_comprovante_imagem_id,
        c.frete_comprovante_imagem_id,
        ...((c.reembolso_comprovantes ?? []) as any[]).map((r) => r.imagem_id),
    ]).filter(Boolean))] as string[];
    const [perfis, grupos, imagens] = await Promise.all([
        fetchUserProfiles(userIds),
        fetchGrupoRefs(grupoIds),
        imagemIds.length ? prisma.imagem.findMany({ where: { id: { in: imagemIds } }, select: { id: true, mime_type: true } }) : Promise.resolve([]),
    ]);
    return { sellerByPost, perfis, grupos, naoPerecivel, imagemMime: new Map(imagens.map((i) => [i.id, i.mime_type])) };
}

/**
 * `opts.ladoComprador`: o leitor está do lado COMPRADOR. Numa venda de GRUPO
 * o vendedor que ele conhece é o grupo — quem dentro do grupo separou,
 * conferiu, entregou, recusou comprovante ou anexou a devolução é assunto
 * interno: a história sai com o grupo como ator (nome, slug e logo do grupo),
 * e `vendedor` (o produtor) não vai. O lado vendedor continua vendo a pessoa.
 */
async function toCompra(c: any, ctx?: CompraCtx, opts: { ladoComprador?: boolean } = {}) {
    if (!ctx) await FiscalService.preencherSnapshotEmitente([c]);
    const eventos: Array<{
        de_status: string | null; para_status: string; acao: string;
        ator_id: string | null; ator_grupo_id?: string | null; nota: string | null; criado_em: Date;
        imagem?: { imagem_url: string | null } | null;
    }> = c.eventos ?? [];
    // Produtor de cada item (via o anúncio de origem) — numa compra de grupo
    // com vários produtores é o que diz "quem vende o quê" pro comprador.
    const postIds = [...new Set(((c.itens ?? []) as any[]).map((i) => i.post_id).filter(Boolean))];
    const postSellers = ctx
        ? postIds.map((id) => ({ id, usuario_vendedor_id: ctx.sellerByPost.get(id) ?? null }))
        : postIds.length
        ? await prisma.produtoVenda.findMany({
              where: { id: { in: postIds } },
              select: { id: true, usuario_vendedor_id: true },
          })
        : [];
    const sellerByPost = new Map(postSellers.map((p) => [p.id, p.usuario_vendedor_id]));
    // Divisão por produtor congelada em splits.produtores (compras novas);
    // compras antigas caem no `produtor` único.
    const spRaw: any = c.pagamento?.splits ?? null;
    const produtoresSplit: any[] = Array.isArray(spRaw?.produtores)
        ? spRaw.produtores
        : spRaw?.produtor?.id
        ? [spRaw.produtor]
        : [];
    const map = ctx ? ctx.perfis : await fetchUserProfiles([
        c.usuario_comprador_id,
        c.usuario_vendedor_id,
        ...((c.reembolso_comprovantes ?? []) as any[]).map((r) => r.enviado_por),
        ...eventos.map((e) => e.ator_id),
        ...postSellers.map((p) => p.usuario_vendedor_id),
        ...produtoresSplit.map((p) => p.id),
    ]);
    const gruposRef = ctx ? ctx.grupos : await fetchGrupoRefs([c.grupo_vendedor_id, c.grupo_comprador_id]);
    // The latest event that reached a given status drives the per-step who/when.
    // (Latest, not first, so a re-advance after an undo shows the current actor.)
    const latestPara = (status: string) => {
        for (let i = eventos.length - 1; i >= 0; i--) if (eventos[i].para_status === status) return eventos[i];
        return null;
    };
    // Máscara do lado vendedor (venda de grupo lida pelo comprador): qualquer
    // ator que não seja o comprador nem alguém agindo pelo grupo comprador é
    // "o grupo". Sistema (ator nulo) continua nulo.
    const mascararVendedor = !!opts.ladoComprador && !!c.grupo_vendedor_id;
    const grupoVendedorRef = c.grupo_vendedor_id ? gruposRef.get(c.grupo_vendedor_id) ?? null : null;
    const grupoComoAtor = grupoVendedorRef
        ? { id: grupoVendedorRef.id, nome: grupoVendedorRef.nome, username_slug: grupoVendedorRef.username_slug, avatar_url: grupoVendedorRef.logo_url ?? null, grupo: true }
        : null;
    const porDe = (atorId: string | null | undefined, atorGrupoId: string | null | undefined = null) => {
        if (!atorId) return null;
        const ladoComprador = atorId === c.usuario_comprador_id || (!!c.grupo_comprador_id && atorGrupoId === c.grupo_comprador_id);
        if (mascararVendedor && !ladoComprador) return grupoComoAtor;
        return map.get(atorId) ?? null;
    };
    const wfStep = (status: string) => {
        const e = latestPara(status);
        return { at: e?.criado_em ?? null, por: porDe(e?.ator_id, e?.ator_grupo_id), imagem_url: e?.imagem?.imagem_url ?? null };
    };
    let qr_code_base64: string | null = null;
    const copia = c.pagamento?.qr_code_text;
    if (copia && c.pagamento?.pix_status !== 'paid') {
        qr_code_base64 = await QRCode.toDataURL(copia).catch(() => null);
    }
    // Divisão do dinheiro em formato amigável para o checkout e o "Compras
    // feitas": plataforma × grupo × frete (com método) × impostos (estimativa
    // informativa — nada é retido) × produtor. Derivada do JSON `splits`
    // congelado na compra; compras antigas (sem esse shape) devolvem null.
    const sp: any = spRaw;
    const divisao = sp && sp.subtotal_produtos != null
        ? {
              total: decToNum(c.total_amount),
              subtotal_produtos: sp.subtotal_produtos,
              plataforma: { valor: sp.platform?.amount ?? decToNum(c.pagamento?.platform_amount) ?? 0, pct: sp.commission_pct ?? null },
              grupo: sp.grupo
                  ? {
                        id: sp.grupo.id ?? null,
                        nome: gruposRef.get(sp.grupo.id ?? '')?.nome ?? null,
                        valor: sp.grupo.amount ?? 0,
                        pct: sp.grupo_commission_pct ?? null,
                    }
                  : null,
              frete: sp.frete
                  ? {
                        valor: sp.frete.valor,
                        para: sp.frete.para ?? 'produtor',
                        metodo: c.frete_metodo ?? null,
                        servico: c.frete_servico ?? null,
                        prazo_dias: c.frete_prazo_dias ?? null,
                    }
                  : null,
              impostos: sp.impostos ?? { pct: 0, valor: 0, retido: false },
              produtor: {
                  valor: sp.produtor?.amount
                      ?? Math.round(produtoresSplit.reduce((s, p) => s + (p.amount ?? 0), 0) * 100) / 100,
              },
              // Um por produtor, com nome resolvido — é o "para onde vai o seu
              // dinheiro" discriminado numa compra de grupo multi-produtor.
              produtores: produtoresSplit.map((p) => ({
                  id: p.id ?? null,
                  nome: p.id ? map.get(p.id)?.nome ?? map.get(p.id)?.username_slug ?? null : null,
                  valor: p.amount ?? 0,
                  subtotal: p.subtotal ?? null,
              })),
          }
        : null;
    const arrependimento = await CompraService.arrependimentoPublico(c, ctx?.naoPerecivel.get(c.id));
    const reembolsoComprovantes = await comprovantesReembolso(c, ctx);
    const freteComprovante = await comprovanteFrete(c, ctx);
    return {
        id: c.id,
        status: c.status,
        payment_method: c.payment_method,
        total: decToNum(c.total_amount),
        frete: c.frete_metodo
            ? {
                  metodo: c.frete_metodo,
                  valor: decToNum(c.frete_valor),
                  servico: c.frete_servico,
                  prazo_dias: c.frete_prazo_dias,
                  rastreio: c.frete_rastreio ?? null,
                  // Correios: a postagem só fecha com o valor pago no balcão E
                  // o recibo anexado (marcarEntregue exige os dois). O cliente
                  // usa isto para saber se o recibo já está no pedido.
                  custo_real: decToNum(c.frete_custo_real),
                  // Venda de grupo: quem pagou a postagem ('membro' = do
                  // bolso, reembolsável pelo grupo; 'grupo' = caixa do grupo).
                  custo_pago_por: c.frete_custo_pago_por ?? null,
                  comprovante_postagem: !!c.frete_comprovante_imagem_id,
                  // O recibo em si (imagem/PDF via proxy), para os cards de
                  // compra e venda mostrarem no mesmo visor dos comprovantes.
                  comprovante: freteComprovante,
              }
            : null,
        divisao,
        // Reembolso por fora (modo manual): comprovante anexado pelo vendedor
        // e confirmação do comprador. `comprovante` segue o shape dos
        // comprovantes de Pix para reusar o mesmo visor.
        reembolso: reembolsoAplicavel(c)
            ? {
                  // O vigente (mais recente) — forma antiga; e o histórico
                  // completo em `comprovantes`, mais recente primeiro.
                  comprovante: reembolsoComprovantes[0] ?? null,
                  // `por`: quem anexou — na venda de grupo é um membro, não "o vendedor".
                  comprovantes: reembolsoComprovantes.map((cp) => ({ ...cp, por: porDe(cp.enviado_por), enviado_por: mascararVendedor ? null : cp.enviado_por })),
                  confirmado_em: c.reembolso_confirmado_em ?? null,
                  // Contestação ("não recebi") — ver contestarReembolso.
                  contestado_em: c.reembolso_contestado_em ?? null,
                  contestado_nota: c.reembolso_contestado_nota ?? null,
                  // Identificador Pix da transferência, para o comprador
                  // conferir no extrato. NULL se o vendedor não informou.
                  e2e_id: c.reembolso_e2e_id ?? null,
                  encerrado_auto: !!c.reembolso_encerrado_auto,
              }
            : null,
        // Quando o repasse ao vendedor libera (CDC art. 49) — null enquanto
        // o pedido não for entregue.
        liberacao_prevista: c.liberacao_prevista ?? null,
        // Nota fiscal do pedido: exigida? por quê? o que já foi anexado? O
        // comprador pode PEDIR (MEI / produtor dispensado, sem nota ainda).
        nota_fiscal: notaFiscalDto(c),
        // Arrependimento: o comprador pode desistir enquanto a janela estiver
        // aberta (mesmo relógio da liberação). O front mostra o botão "Quero
        // devolver" quando elegivel — a checagem real é do servidor.
        devolucao: {
            elegivel: arrependimento.elegivel,
            ate: arrependimento.ate,
            solicitada: c.status === 'devolucao_solicitada',
        },
        // Arrependimento completo (CDC art. 49): elegível também ANTES da
        // entrega quando há item não perecível; motivo quando não.
        arrependimento,
        pode_arrepender: arrependimento.elegivel,
        criado_em: c.timestamp,
        pago_em: c.paid_at,
        cancelado_em: latestPara('cancelado')?.criado_em ?? null,
        comprador: map.get(c.usuario_comprador_id) ?? null,
        // Compra EM NOME do grupo: o comprador de registro (destinatário da
        // nota) — razão social + CNPJ + endereço do grupo, "por {pessoa}".
        // NULL em compra pessoal. `comprador` acima continua sendo a pessoa.
        comprador_grupo: compradorGrupoDto(c, map.get(c.usuario_comprador_id)?.nome ?? null, gruposRef),
        // Venda de grupo lida pelo comprador: o produtor não vai — o vendedor é
        // o grupo (`grupo_vendedor`); o produtor de cada item segue em `itens`
        // porque é informação pública do anúncio.
        vendedor: c.usuario_vendedor_id && !mascararVendedor ? map.get(c.usuario_vendedor_id) ?? null : null,
        // Grupo dono da venda (anúncio grupo-branded). Numa compra de grupo com
        // vários produtores `vendedor` é NULL e este é o "nome do vendedor".
        grupo_vendedor: c.grupo_vendedor_id ? gruposRef.get(c.grupo_vendedor_id) ?? null : null,
        // Conversa do pedido pelo WhatsApp: o comprador abre o de quem vende
        // (grupo = número público; pessoa = o número de quem vende) e o
        // vendedor abre o de quem comprou (exigido no checkout). Null em
        // pedido antigo ou vendedor sem número.
        contato_whatsapp_vendedor: await whatsappDoVendedorParaPedido(c),
        contato_whatsapp_comprador: await whatsappDoComprador(c),
        // Per-step summary (latest event per status), kept for back-compat with
        // existing consumers. The full ordered timeline — including reverts — is
        // `eventos` below.
        workflow: {
            criado:    { at: c.timestamp, por: map.get(c.usuario_comprador_id) ?? null },
            pago:      wfStep('pago'),
            separado:  wfStep('separado'),
            conferido: wfStep('conferido'),
            entregue:  wfStep('entregue'),
            cancelado: wfStep('cancelado'),
        },
        // Append-only audit timeline (oldest → newest), each entry resolved to
        // the acting profile. `acao: 'reverter'` rows are the undos.
        eventos: eventos.map((e) => ({
            acao: e.acao,
            de_status: e.de_status,
            para_status: e.para_status,
            por: porDe(e.ator_id, e.ator_grupo_id),
            at: e.criado_em,
            nota: e.nota ?? null,
            imagem_url: e.imagem?.imagem_url ?? null,
        })),
        itens: (c.itens ?? []).map((i: any) => ({
            id: i.id,
            produto_unidade_tipo_id: i.produto_unidade_tipo_id,
            post_id: i.post_id,
            // Produtor deste item — discrimina quem vende o quê numa compra de
            // grupo com vários produtores.
            vendedor: sellerByPost.get(i.post_id)
                ? map.get(sellerByPost.get(i.post_id)!) ?? null
                : null,
            titulo: i.titulo_snapshot,
            unidade: i.unidade_snapshot,
            rotulo: i.rotulo_snapshot,
            quantidade: i.quantidade,
            quantidade_por_unidade: decToNum(i.quantidade_por_unidade_snapshot),
            preco_unitario: decToNum(i.preco_unitario_snapshot),
            nao_entregue: !!i.nao_entregue,
            nao_entregue_at: i.nao_entregue_informado_at,
            nao_entregue_note: i.nao_entregue_note ?? null,
        })),
        pix: c.pagamento
            ? {
                  status: c.pagamento.pix_status,
                  copia_cola: c.pagamento.qr_code_text,
                  qr_code_base64,
                  // PNG do QR congelado no bucket privado na criação da
                  // cobrança (auditoria) — lido por GET .../qrcode/arquivo.
                  qr_code_arquivado: !!c.pagamento.qr_code_image_url,
                  txid: c.pagamento.txid,
                  valor: decToNum(c.pagamento.pix_amount),
                  expira_em: c.pagamento.expires_at,
                  pago_em: c.pagamento.paid_at,
                  // Cobrança criada na API do banco de quem vende (2026-10-21):
                  // o banco confirma sozinho — a tela não precisa pedir
                  // comprovante nem o vendedor dar baixa.
                  confirmacao_automatica: !!c.pagamento.conta_bancaria_api_id,
                  // Banco de mentira (dev): o "QR" é a página onde se "paga".
                  simulador_url: /^https?:\/\/.+\/pix-simulador\/pagar\//.test(c.pagamento.qr_code_text ?? '') ? c.pagamento.qr_code_text : null,
                  // Modo manual: o comprador paga DIRETO nesta chave (a do
                  // vendedor/grupo) e manda o comprovante no WhatsApp abaixo
                  // — o vendedor confirma a baixa em "Vendas feitas".
                  chave: c.pagamento.split_mode === 'manual' ? c.pagamento.pix_key ?? null : null,
                  contato_whatsapp: await whatsappVendedor(c),
                  // Comprovantes anexados pelo comprador (modo manual):
                  // `comprovante` = o mais recente (forma antiga); e o
                  // histórico completo em `comprovantes`, com `conferido`
                  // marcando o que o vendedor tinha diante de si na baixa.
                  ...(await comprovantesPix(c)),
                  // Divisão congelada no momento da compra (grupo × produtor ×
                  // frete). split_mode é sempre 'manual': o dinheiro vai direto
                  // à chave de quem vende; a divisão aqui é informativa (o
                  // rateio interno do grupo é o repasse em lote).
                  split: {
                      modo: c.pagamento.split_mode ?? null,
                      vendedor: decToNum(c.pagamento.seller_amount),
                      plataforma: decToNum(c.pagamento.platform_amount),
                      detalhe: c.pagamento.splits ?? null,
                  },
              }
            : null,
        endereco: c.endereco
            ? {
                  id: c.endereco.id,
                  resumo: [c.endereco.logradouro, c.endereco.complemento, c.endereco.bairro, c.endereco.localidade, c.endereco.uf]
                      .filter(Boolean)
                      .join(', '),
                  cep: c.endereco.cep,
                  nome: c.endereco.nome,
              }
            : null,
    };
}

/** WhatsApp obrigatório para comprar (2026-10-11): sem chat interno, é por
 *  ele que o vendedor combina a entrega. O front pede o número junto do
 *  endereço na porta do carrinho; aqui é a garantia. */
async function assertCompradorTemWhatsapp(userId: string): Promise<void> {
    const w = await prisma.usuarioWhatsapp.findFirst({
        where: { usuario_id: userId, deleted_at: null },
        select: { id: true },
    });
    if (!w) throw new ValidationError('Cadastre um WhatsApp para comprar — é por ele que o vendedor combina a entrega com você');
}

async function assertEnderecoOwned(userId: string, enderecoId: string): Promise<void> {
    const link = await prisma.usuarioEndereco.findFirst({
        where: { usuario_id: userId, endereco_id: enderecoId },
        select: { id: true },
    });
    if (!link) throw new ValidationError('Endereço de entrega inválido');
}

/**
 * Atomically claim `n` available units of a variant via SKIP LOCKED. The CTE
 * picks the first N free rows (skipping any other transaction's locks), and
 * the UPDATE flips them to 'reservado' with reservado_por + reservado_em set.
 * Returns the IDs of the units claimed. If fewer than `n` rows came back,
 * the caller must throw → the transaction rolls back and the partial claim
 * disappears.
 */
async function claimUnits(
    tx: Prisma.TransactionClient,
    tipoId: string,
    n: number,
    reservadoPor: string,
): Promise<string[]> {
    // Kept as raw SQL on purpose: `FOR UPDATE SKIP LOCKED` is the concurrency
    // guard that lets parallel buyers claim distinct units without blocking or
    // double-selling. Prisma's query builder has no equivalent, so converting
    // this would reintroduce the race it exists to prevent.
    const picked = await tx.$queryRawUnsafe<{ id: string }[]>(
        `WITH picked AS (
             SELECT id FROM produto_unidade
              WHERE produto_unidade_tipo_id = $1::uuid
                AND status = 'disponivel'
              LIMIT $2::int
              FOR UPDATE SKIP LOCKED
         )
         UPDATE produto_unidade pu
            SET status = 'reservado', reservado_por = $3::uuid, reservado_em = NOW()
           FROM picked p
          WHERE pu.id = p.id
         RETURNING pu.id`,
        tipoId, n, reservadoPor,
    );
    return picked.map((r) => r.id);
}

/**
 * Link a set of reserved units to a compra_produto line (so the order
 * detail can later say "these are the specific packs you bought").
 */
async function linkUnitsToCompraProduto(
    tx: Prisma.TransactionClient,
    unitIds: string[],
    compraProdutoId: string,
): Promise<void> {
    if (unitIds.length === 0) return;
    await tx.produtoUnidade.updateMany({
        where: { id: { in: unitIds } },
        data:  { compra_produto_id: compraProdutoId },
    });
}

/**
 * Flip the units owned by a compra_produto line to a new status. Used on PIX
 * confirmation (reservado → vendido), refund (vendido → devolvido) and
 * cancellation (reservado → disponivel).
 */
async function transitionCompraProdutoUnits(
    tx: Prisma.TransactionClient,
    compraProdutoId: string,
    from: string[],
    to: string,
): Promise<number> {
    const data: Prisma.ProdutoUnidadeUncheckedUpdateManyInput =
        to === 'devolvido'
            ? { status: to, devolvido_em: new Date() }
            : to === 'disponivel'
            ? { status: to, reservado_por: null, reservado_em: null, compra_produto_id: null }
            : { status: to };
    const { count } = await tx.produtoUnidade.updateMany({
        where: { compra_produto_id: compraProdutoId, status: { in: from } },
        data,
    });
    return count;
}

export class CompraService {
    /** Teto por linha do pedido — o mesmo do carrinho (`setCarrinhoItemBody`). */
    static readonly QUANTIDADE_MAX_POR_ITEM = 9999;

    /**
     * D55 — no modo manual o CARRINHO segura o pedido até o comprovante.
     * "Reserva aberta" é o pedido `pending` de Pix manual sem nenhum
     * comprovante: para o comprador ele ainda é carrinho (as linhas ficam lá),
     * e é ele que "Finalizar com PIX" reaproveita (linhas iguais) ou substitui
     * (linhas mudaram). As unidades continuam reservadas — é o que impede
     * outro comprador de levar o estoque enquanto este paga.
     */
    private static reservaAbertaWhere(userId: string): Prisma.CompraWhereInput {
        return {
            usuario_comprador_id: userId,
            status: 'pending',
            pagamento: { is: { split_mode: 'manual', pix_status: 'pending', comprovantes: { none: {} } } },
        };
    }

    /**
     * Tira do carrinho do comprador as linhas que viraram pedido de verdade.
     * No modo PSP isso acontece na transação do checkout; no manual (D55) só
     * quando o comprovante entra ou o vendedor dá a baixa — antes disso o
     * pedido "mora" no carrinho.
     */
    private static async tirarDoCarrinho(
        db: { carrinhoItem: { deleteMany: (args: any) => Promise<unknown> } },
        compradorId: string,
        tipoIds: string[],
    ): Promise<void> {
        if (tipoIds.length === 0) return;
        await db.carrinhoItem.deleteMany({
            where: { usuario_id: compradorId, produto_unidade_tipo_id: { in: tipoIds } },
        });
    }

    // ── D56: freios contra comprovante falso que trava estoque ──────────────

    /** Quarentena de compra (CompraQuarentenaService): não fecha pedido novo. */
    private static async assertCompradorPodeComprar(userId: string): Promise<void> {
        if (await CompraQuarentenaService.estaEmQuarentena(userId)) {
            throw new ForbiddenError('Suas compras estão suspensas temporariamente pela moderação. Se achar que houve engano, responda pelo canal de atendimento.');
        }
    }

    /** Vendedor/grupo que bloqueou este comprador não recebe pedido dele. */
    private static async assertNaoBloqueado(compradorId: string, lado: LadoVendedor): Promise<void> {
        if (await CompraBloqueioService.estaBloqueado(compradorId, lado)) {
            const nome = await CompraBloqueioService.nomeDoLado(lado);
            throw new ForbiddenError(`${nome} não aceita mais pedidos seus.`);
        }
    }

    /**
     * Moderação (moderacao/gerenciar) ou segurança (seguranca/gerenciar|
     * visualizar) — os únicos terceiros que abrem o comprovante de um pedido
     * alheio, com registro em admin_action_log (finalidade: analisar
     * denúncia). Resolve os ids por nome, como adminAuth.
     */
    private static async ehModeracaoOuSeguranca(userId: string): Promise<boolean> {
        const [moderacao, seguranca, gerenciar, visualizar] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'visualizar' }, select: { id: true } }),
        ]);
        const pares: Array<[{ id: string } | null, { id: string } | null]> = [[moderacao, gerenciar], [seguranca, gerenciar], [seguranca, visualizar]];
        for (const [f, a] of pares) {
            if (f && a && (await AccessGrantService.userHasAccess(userId, f.id, a.id))) return true;
        }
        return false;
    }

    /**
     * Cancela os pedidos `pending` de um comprador (unidades voltam), com
     * filtro opcional por lado vendedor e por "tem comprovante recusado".
     * Usado pela suspensão (todos), pela quarentena (os com recusa) e pelo
     * bloqueio do vendedor (os do par). Devolve quantos cancelou.
     */
    static async cancelarPendentesDoComprador(
        compradorId: string,
        nota: string,
        quem: 'vendedor' | 'sistema',
        opts: { lado?: LadoVendedor; comRecusa?: boolean; atorId?: string | null } = {},
    ): Promise<number> {
        const pendentes = await prisma.compra.findMany({
            where: {
                usuario_comprador_id: compradorId,
                status: 'pending',
                ...(opts.lado
                    ? (opts.lado.grupo_vendedor_id
                        ? { grupo_vendedor_id: opts.lado.grupo_vendedor_id }
                        : { usuario_vendedor_id: opts.lado.usuario_vendedor_id, grupo_vendedor_id: null })
                    : {}),
                ...(opts.comRecusa ? { pagamento: { is: { comprovantes: { some: { rejeitado_em: { not: null } } } } } } : {}),
            },
            select: { id: true, status: true },
        });
        let n = 0;
        for (const c of pendentes) {
            try {
                await this.executarCancelamento(c.id, c.status, opts.atorId ?? null, 'comprovante_nao_conferido', nota, quem);
                n++;
            } catch (e) {
                console.error(`cancelarPendentesDoComprador: falha na compra ${c.id}`, e);
            }
        }
        return n;
    }

    /**
     * Coloca a conta em quarentena de compra e cancela os pedidos pendentes
     * dela que já têm comprovante recusado (os presos). `por` NULL = sistema.
     */
    static async colocarEmQuarentena(userId: string, motivo: string, por: string | null, ip?: string | null): Promise<{ colocado: boolean; cancelados: number }> {
        const colocado = await CompraQuarentenaService.colocar(userId, motivo, por, ip);
        const cancelados = await this.cancelarPendentesDoComprador(userId, 'Compras suspensas temporariamente pela moderação.', 'sistema', { comRecusa: true });
        return { colocado, cancelados };
    }

    /**
     * Gatilho AUTOMÁTICO da quarentena: comprovantes deste comprador recusados
     * por N vendedores DISTINTOS na janela (padrão 2 em 30 dias) — o padrão do
     * comprovante reciclado. Um vendedor só pode ser engano de chave/valor;
     * dois não. Env MARKETPLACE_QUARENTENA_VENDEDORES_DISTINTOS (≤ 0 desliga)
     * e MARKETPLACE_QUARENTENA_JANELA_DIAS.
     */
    private static async avaliarQuarentenaAutomatica(compradorId: string): Promise<void> {
        const minimo = Number(process.env.MARKETPLACE_QUARENTENA_VENDEDORES_DISTINTOS ?? 2);
        if (!Number.isFinite(minimo) || minimo <= 0) return;
        const dias = Number(process.env.MARKETPLACE_QUARENTENA_JANELA_DIAS ?? 30);
        const corte = new Date(Date.now() - (Number.isFinite(dias) && dias > 0 ? dias : 30) * 24 * 60 * 60 * 1000);
        const recusas = await prisma.pagamentoPixComprovante.findMany({
            where: { rejeitado_em: { gte: corte }, pagamento: { compra: { usuario_comprador_id: compradorId } } },
            select: { pagamento: { select: { compra: { select: { usuario_vendedor_id: true, grupo_vendedor_id: true } } } } },
        });
        const lados = new Set(recusas.map((r) => {
            const c = r.pagamento.compra;
            return c.grupo_vendedor_id ? `g:${c.grupo_vendedor_id}` : `u:${c.usuario_vendedor_id ?? ''}`;
        }));
        if (lados.size < minimo) return;
        if (await CompraQuarentenaService.estaEmQuarentena(compradorId)) return;
        await this.colocarEmQuarentena(
            compradorId,
            `Comprovantes de Pix seus foram recusados por ${lados.size} vendedores diferentes nos últimos ${dias} dias.`,
            null,
        );
        console.log(`[CompraService] Quarentena de compra automática: comprador=${compradorId} vendedores_distintos=${lados.size}`);
    }

    /**
     * Teto de pedidos NÃO PAGOS por conta. Fazer um pedido não custa nada e
     * reserva estoque na hora; sem teto, uma conta só reservava a feira
     * inteira e as unidades ficavam presas até a expiração
     * (`expirarPedidosNaoPagos`).
     *
     * Conta TODO pedido `pending` — com ou sem comprovante (D56). A versão
     * anterior excluía quem já tinha anexado comprovante ("fez a parte
     * dele"), e isso era a porta do golpe: anexar qualquer imagem tirava o
     * pedido da conta e o teto deixava de existir. Quem compra de boa fé
     * raramente passa de um punhado de pedidos aguardando conferência.
     *
     * Env MARKETPLACE_MAX_PEDIDOS_PENDENTES (padrão 10; ≤ 0 desliga). Um
     * carrinho fechado por quem não deve nada passa inteiro, mesmo com mais
     * vendedores que o teto: o limite é contra acumular, não contra a compra
     * grande de uma vez (o carrinho já é limitado a 50 linhas).
     */
    private static async assertLimitePedidosPendentes(userId: string, novos: number, ignorar: string[] = []): Promise<void> {
        const limite = Number(process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES ?? 10);
        if (!Number.isFinite(limite) || limite <= 0) return;
        const abertos = await prisma.compra.count({
            where: {
                usuario_comprador_id: userId,
                status: 'pending',
                // Reservas que este mesmo checkout vai cancelar (D55) não contam
                // contra quem só está refazendo o Pix do carrinho.
                ...(ignorar.length ? { id: { notIn: ignorar } } : {}),
            },
        });
        if (abertos > 0 && abertos + novos > limite) {
            // Quem já anexou comprovante (não recusado) pode ter pago: a
            // pendência é a confirmação pelo vendedor, não o pagamento. Dizer
            // "aguardando pagamento" para essa pessoa estaria errado.
            const emConferencia = await prisma.compra.count({
                where: {
                    usuario_comprador_id: userId,
                    status: 'pending',
                    ...(ignorar.length ? { id: { notIn: ignorar } } : {}),
                    pagamento: { is: { comprovantes: { some: { rejeitado_em: null } } } },
                },
            });
            const semPagamento = abertos - emConferencia;
            const n = (q: number, s: string, p: string) => `${q} ${q === 1 ? s : p}`;
            let msg: string;
            if (semPagamento === 0) {
                msg = `Você tem ${n(emConferencia, 'pedido', 'pedidos')} com pagamento pendente de confirmação pelo vendedor. `
                    + 'Aguarde a confirmação ou cancele os pedidos em aberto antes de fazer um novo.';
            } else if (emConferencia === 0) {
                msg = `Você tem ${n(semPagamento, 'pedido aguardando', 'pedidos aguardando')} pagamento. `
                    + 'Pague ou cancele os pedidos em aberto antes de fazer um novo.';
            } else {
                msg = `Você tem ${n(abertos, 'pedido em aberto', 'pedidos em aberto')}: `
                    + `${semPagamento} aguardando pagamento e ${emConferencia} com pagamento pendente de confirmação pelo vendedor. `
                    + 'Pague, aguarde a confirmação ou cancele os pedidos em aberto antes de fazer um novo.';
            }
            // Código próprio: o frontend mostra este aviso num modal (a pessoa
            // precisa parar e ler), não num toast que some sozinho.
            const err = new ValidationError(msg);
            err.code = 'LIMITE_PEDIDOS_PENDENTES';
            throw err;
        }
    }

    /**
     * Place an order for a single variant.
     *   1. Validate the variant + the buyer isn't the seller + endereço.
     *   2. Gera o BR Code Pix estático para a chave do vendedor/grupo.
     *   3. In one transaction: SKIP LOCKED claim N units → create compra +
     *      compra_produto + pagamento_pix → link the claimed units to the
     *      line. If the claim returns < N, throw to roll back.
     */
    static async create(userId: string, input: {
        produto_unidade_tipo_id: string;
        quantidade?: number | null;
        endereco_id?: string | null;
        frete_metodo?: FreteMetodo | null;
    }) {
        const tipo = await prisma.produtoUnidadeTipo.findUnique({
            where: { id: input.produto_unidade_tipo_id },
            select: {
                id: true,
                ativo: true,
                deleted_at: true,
                quantidade_por_unidade: true,
                rotulo: true,
                produto: {
                    select: {
                        id: true,
                        ativo: true,
                        aprovado_em: true,
                        interno: true,
                        usuario_vendedor_id: true,
                        grupo_vendedor_id: true,
                        responsavel_pessoa_id: true,
                        do_grupo: true,
                        enviavel_correios: true,
                        peso_gramas: true,
                        altura_cm: true,
                        largura_cm: true,
                        comprimento_cm: true,
                        titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                        descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    },
                },
                unidade: { select: { unidade: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        if (!tipo || tipo.deleted_at || !tipo.ativo) throw new NotFoundError('Variante');
        if (!tipo.produto.ativo) throw new ValidationError('Produto indisponível');
        // Anúncio de grupo editado volta à fila de aprovação e some das
        // vitrines — mas quem já o tinha no carrinho (ou monta o POST à mão)
        // chegava aqui e fechava a compra mesmo assim. A venda só vale com o
        // endosso do grupo em pé.
        if (tipo.produto.grupo_vendedor_id && !tipo.produto.aprovado_em) {
            throw new ValidationError('Este anúncio aguarda a aprovação do grupo e não está à venda no momento');
        }
        // Anúncio interno (2026-10-23): só o sistema vende nele (assinatura).
        if (tipo.produto.interno) throw new ValidationError('Este anúncio é interno e não é vendido pelo app');
        // D48: grupo com repasse atrasado não vende. A vitrine já o esconde;
        // aqui é o link direto / carrinho antigo. Sem valores: a dívida do
        // grupo é assunto de quem gere o grupo, não do comprador.
        if (tipo.produto.grupo_vendedor_id && (await GrupoRepasseService.emAtraso(tipo.produto.grupo_vendedor_id))) {
            throw new ValidationError('Este anúncio está suspenso no momento: o grupo vendedor tem repasses pendentes com quem produziu');
        }
        if (tipo.produto.usuario_vendedor_id === userId) {
            throw new ValidationError('Você não pode comprar seu próprio produto');
        }
        // D56: quarentena de compra e bloqueio pelo vendedor barram o pedido.
        await this.assertCompradorPodeComprar(userId);
        await this.assertNaoBloqueado(userId, { usuario_vendedor_id: tipo.produto.usuario_vendedor_id, grupo_vendedor_id: tipo.produto.grupo_vendedor_id });
        const quantidade = input.quantidade ?? 1;
        if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > CompraService.QUANTIDADE_MAX_POR_ITEM) {
            throw new ValidationError('Quantidade inválida');
        }
        if (input.endereco_id) await assertEnderecoOwned(userId, input.endereco_id);
        await assertCompradorTemWhatsapp(userId);
        await this.assertLimitePedidosPendentes(userId, 1);

        const preco = decToNum(tipo.precos?.[0]?.preco_unitario);
        if (preco == null || preco <= 0) throw new ValidationError('Variante sem preço definido');
        const titulo = tipo.produto.titulos?.[0]?.titulo ?? 'Produto';
        const subtotal = Math.round(preco * quantidade * 100) / 100;

        // Entrega — sempre resolvida no servidor, nunca pelo cliente. Sem
        // `frete_metodo` o pedido é a RETIRADA combinada com o vendedor, e
        // retirada é tão regional quanto a entrega local: as duas valem só na
        // área que o vendedor atende (município de origem + cidades
        // declaradas). Por isso ela também passa pelo FreteService — antes
        // "sem método" pulava a checagem inteira, e era por essa porta que um
        // comprador de outra cidade fechava uma compra que o vendedor não tem
        // como cumprir. Endereço é obrigatório: sem destino não há como
        // afirmar cobertura.
        const metodo: FreteMetodo = input.frete_metodo ?? 'retirada';
        if (!input.endereco_id) {
            throw new ValidationError(
                input.frete_metodo
                    ? 'Escolha um endereço de entrega para calcular o frete'
                    : 'Escolha um endereço para conferirmos se o vendedor atende sua região',
            );
        }
        const destino = await FreteService.destinoDoComprador(userId, input.endereco_id);
        const frete = await FreteService.resolverEscolha(
            tipo.produto.usuario_vendedor_id,
            tipo.produto.grupo_vendedor_id,
            [FreteService.itemAvaliado({ id: tipo.id, quantidade, titulo, produto: tipo.produto })],
            destino,
            metodo,
        );

        const split = await this.computeSplit(
            [{ sellerId: tipo.produto.usuario_vendedor_id, pessoaId: tipo.produto.responsavel_pessoa_id, subtotal, doGrupo: tipo.produto.do_grupo, postId: tipo.produto.id }],
            tipo.produto.grupo_vendedor_id,
            frete?.valor ?? 0,
        );

        const { charge, pix_key, conta_bancaria_api_id } = await this.criarCobrancaPix(split, tipo.produto.grupo_vendedor_id);
        // Snapshot do emitente esperado (perfil/documento/UF da venda).
        const emitente = await FiscalService.snapshotEmitente(tipo.produto.usuario_vendedor_id, tipo.produto.grupo_vendedor_id);

        const compra = await prisma.$transaction(async (tx) => {
            // 1. SKIP LOCKED claim. If we can't get all N, abort → the rest
            //    of the transaction never runs.
            const unitIds = await claimUnits(tx, tipo.id, quantidade, userId);
            if (unitIds.length < quantidade) {
                throw new ConflictError('Quantidade indisponível em estoque');
            }
            const c = await tx.compra.create({
                data: {
                    usuario_comprador_id: userId,
                    usuario_vendedor_id: tipo.produto.usuario_vendedor_id,
                    grupo_vendedor_id: tipo.produto.grupo_vendedor_id,
                    status: 'pending',
                    payment_method: 'pix',
                    total_amount: split.total,
                    endereco_id: input.endereco_id || null,
                    frete_metodo: frete?.metodo ?? null,
                    frete_valor: frete?.valor ?? null,
                    frete_servico: frete?.servico ?? null,
                    frete_prazo_dias: frete?.prazo_dias ?? null,
                    ...emitente,
                },
                select: { id: true },
            });
            await this.logEvento(tx, c.id, null, 'pending', 'criar', userId);
            const cp = await tx.compraProduto.create({
                data: {
                    compra_id: c.id,
                    post_id: tipo.produto.id,
                    produto_unidade_tipo_id: tipo.id,
                    quantidade,
                    preco_unitario_snapshot: preco,
                    quantidade_por_unidade_snapshot: tipo.quantidade_por_unidade,
                    titulo_snapshot: titulo,
                    descricao_snapshot: tipo.produto.descricoes?.[0]?.descricao ?? null,
                    unidade_snapshot: tipo.unidade?.unidade ?? null,
                    rotulo_snapshot: tipo.rotulo,
                },
                select: { id: true },
            });
            await linkUnitsToCompraProduto(tx, unitIds, cp.id);
            await tx.pagamentoPix.create({
                data: {
                    compra_id: c.id,
                    pix_key,
                    pix_amount: split.total,
                    pix_status: 'pending',
                    txid: charge.txid,
                    qr_code_text: charge.pixCopiaCola,
                    expires_at: new Date(Date.now() + charge.expiracaoSegundos * 1000),
                    seller_amount: split.seller_amount,
                    platform_amount: split.platform_amount,
                    splits: split.splits,
                    split_mode: 'manual',
                    conta_bancaria_api_id,
                },
            });
            return c;
        });
        // Fora da transação: I/O de rede não segura lock, e falha de bucket
        // não desfaz a compra (best-effort, logado).
        await this.arquivarQrCobranca(compra.id, charge.pixCopiaCola);
        return this.getById(compra.id, userId);
    }

    /**
     * Arquiva o PNG do QR da cobrança no bucket privado e grava a KEY em
     * pagamento_pix.qr_code_image_url — o QR exatamente como o comprador viu,
     * congelado para auditoria. Best-effort: null/erro viram só log.
     */
    private static async arquivarQrCobranca(compraId: string, copiaCola: string | null | undefined): Promise<void> {
        if (!copiaCola) return;
        const key = await PixQrArquivoService.arquivar({ pasta: 'pagamentos', id: compraId, copiaCola });
        if (!key) return;
        await prisma.pagamentoPix
            .update({ where: { compra_id: compraId }, data: { qr_code_image_url: key } })
            .catch((err: any) => console.error(`[CompraService] QR arquivado mas pointer não gravado (compra=${compraId}): ${err?.message}`));
    }

    /**
     * Freeze the payment split for one compra at purchase time.
     *
     * `produtoresInput` = um par (produtor, subtotal) por produtor da compra.
     * Vendas pessoais têm exatamente um; uma compra grupo-branded pode juntar
     * itens de VÁRIOS produtores do mesmo grupo (um pagamento só).
     *
     * Division of the subtotal (produtos, SEM frete):
     *   plataforma : 0 — D40: a feirinha vive de mensalidade, não de
     *                comissão (env MARKETPLACE_COMMISSION_PCT só em dev/teste)
     *   grupo      : latest grupo_commission.commission_percent — only for
     *                group-branded listings (grupoId set); the percent is set
     *                by the grupo's managers on the grupo profile
     *   produtores : o restante, rateado na proporção do subtotal de cada um
     *                (residual no último, para as partes somarem exatamente)
     *
     * `freteValor` fica FORA da base de comissão: soma no total e é creditado
     * 100% a quem organiza a entrega — o GRUPO numa venda grupo-branded,
     * senão o produtor único.
     *
     * Tier 1 gate: every produtor must have a Pix key before buyers can order
     * (and the grupo too when its cut is > 0) — otherwise there is no way to
     * pay the repasse. Skippable in dev via MARKETPLACE_EXIGIR_PIX_VENDEDOR=false.
     */
    /** Público desde 2026-10-23: a venda interna da assinatura (AssinaturaVendaService) congela o mesmo split. */
    static async computeSplit(
        produtoresInput: Array<{ sellerId: string | null; pessoaId?: string | null; subtotal: number; doGrupo?: boolean | null; postId?: string | null }>,
        grupoId: string | null = null,
        freteValor = 0,
        /** D71: parte do grupo congelada (venda interna da assinatura: a da indicação). */
        opts: { grupoPercentFixo?: number | null } = {},
    ) {
        // D42: o quinhão é da PESSOA responsável do anúncio quando há uma
        // (com ou sem conta); sem responsável vale quem publicou. Merge por
        // favorecido (dois itens da mesma pessoa na mesma compra).
        // 2026-10-20: item de anúncio DO GRUPO não tem produtor — o subtotal
        // dele vai inteiro para o grupo (`grupo.proprios`), fora do rateio e
        // da porcentagem; nada dele entra em Repasses.
        const proprios: { post_id: string | null; subtotal: number }[] = [];
        // `postIds`: os anúncios que compõem cada favorecido (2026-10-20) — o
        // comprovante do lote marca "meu" por aqui, não pela dona atual.
        const porProdutor = new Map<string, { sellerId: string | null; pessoaId: string | null; subtotal: number; postIds: string[] }>();
        for (const p of produtoresInput) {
            if (grupoId && p.doGrupo) {
                const cur = proprios.find((x) => x.post_id === (p.postId ?? null));
                if (cur) cur.subtotal = Math.round((cur.subtotal + p.subtotal) * 100) / 100;
                else proprios.push({ post_id: p.postId ?? null, subtotal: Math.round(p.subtotal * 100) / 100 });
                continue;
            }
            const pessoaId = grupoId ? (p.pessoaId ?? null) : null;
            const key = pessoaId ? `p:${pessoaId}` : `u:${p.sellerId ?? ''}`;
            const cur = porProdutor.get(key) ?? { sellerId: p.sellerId, pessoaId, subtotal: 0, postIds: [] };
            cur.subtotal += p.subtotal;
            if (p.postId && !cur.postIds.includes(p.postId)) cur.postIds.push(p.postId);
            porProdutor.set(key, cur);
        }
        const pessoaIds = [...porProdutor.values()].map((e) => e.pessoaId).filter((x): x is string => !!x);
        const pessoas = pessoaIds.length
            ? await prisma.grupoPessoa.findMany({
                  where: { id: { in: pessoaIds } },
                  select: { id: true, nome: true, pix_key: true, usuario_id: true, usuario: { select: { pix_key: true, cpf: true, usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } } } } },
              })
            : [];
        const pessoaById = new Map(pessoas.map((p) => [p.id, p]));
        const entradas = [...porProdutor.values()].map((e) => {
            const pessoa = e.pessoaId ? pessoaById.get(e.pessoaId) ?? null : null;
            return {
                // Com pessoa, o "id" (conta) é a conta VINCULADA à pessoa — nunca
                // quem publicou; sem conta fica null e o repasse é por pessoa_id.
                sellerId: pessoa ? pessoa.usuario_id : e.sellerId,
                pessoaId: pessoa ? pessoa.id : null,
                pessoa,
                subtotal: Math.round(e.subtotal * 100) / 100,
                postIds: e.postIds,
            };
        });
        // `subtotal` = o dos PRODUTORES (base da porcentagem e do rateio);
        // `proprio` = o dos anúncios do grupo; `subtotal_produtos` = a soma.
        const subtotal = Math.round(entradas.reduce((s, e) => s + e.subtotal, 0) * 100) / 100;
        const proprio = Math.round(proprios.reduce((s, e) => s + e.subtotal, 0) * 100) / 100;
        const subtotalProdutos = Math.round((subtotal + proprio) * 100) / 100;

        const [vendedoresConta, grupo] = await Promise.all([
            Promise.all(entradas.map((e) =>
                e.sellerId && !e.pessoa
                    ? prisma.usuario.findUnique({
                          where: { id: e.sellerId },
                          select: { pix_key: true, cpf: true },
                      })
                    : Promise.resolve(null),
            )),
            grupoId
                ? prisma.grupo.findUnique({
                      where: { id: grupoId },
                      select: {
                          pix_key: true,
                          cnpj: true,
                          grupo_commissions: {
                              orderBy: { created_at: 'desc' as const },
                              take: 1,
                              select: { commission_percent: true },
                          },
                      },
                  })
                : Promise.resolve(null),
        ]);

        // Chave/conta de cada favorecido: da pessoa (a própria chave, senão a
        // da conta vinculada) ou da conta de quem publicou.
        const vendedores = entradas.map((e, i) => e.pessoa
            ? {
                  pix_key: e.pessoa.pix_key ?? e.pessoa.usuario?.pix_key ?? null,
                  cpf: e.pessoa.usuario?.cpf ?? null,
              }
            : vendedoresConta[i]);

        const exigirPix = process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR !== 'false';
        // Venda do GRUPO: o dinheiro entra na conta do grupo e o repasse ao
        // produtor é interno (D42) — a chave dele não bloqueia a venda. Venda
        // pessoal: quem vende precisa de onde receber.
        for (let i = 0; i < entradas.length; i++) {
            if (exigirPix && !grupoId && entradas[i].sellerId && !vendedores[i]?.pix_key) {
                throw new ValidationError(
                    'Um dos vendedores ainda não configurou o recebimento (chave Pix). Avise-o para completar o cadastro.',
                );
            }
        }

        const platformPct = await PlataformaComissaoService.currentPercent();
        const grupoPct = grupo
            ? Math.min(Math.max(opts.grupoPercentFixo ?? decToNum(grupo.grupo_commissions[0]?.commission_percent) ?? 0, 0), 100 - platformPct)
            : 0;
        // O grupo recebe dinheiro quando tem comissão OU quando há frete numa
        // venda grupo-branded (o frete é dele) — nos dois casos precisa de Pix.
        if (exigirPix && grupo && !grupo.pix_key && (grupoPct > 0 || proprio > 0 || (freteValor || 0) > 0)) {
            throw new ValidationError(
                'O grupo deste anúncio ainda não configurou a chave Pix para receber sua parte.',
            );
        }

        const frete = Math.round((freteValor || 0) * 100) / 100;
        const total = Math.round((subtotalProdutos + frete) * 100) / 100;
        // O frete vai para quem organiza a entrega: o GRUPO numa venda
        // grupo-branded, senão o produtor (único, nesse caso).
        const freteDoGrupo = Boolean(grupoId);
        // Comissões incidem só sobre o SUBTOTAL dos produtos.
        const platform_amount = Math.round(subtotal * (platformPct / 100) * 100) / 100;
        const grupo_amount = Math.round((subtotal * (grupoPct / 100) + proprio + (freteDoGrupo ? frete : 0)) * 100) / 100;
        // O bolo dos produtores é o residual — as partes sempre somam o total.
        const produtores_total = Math.round((total - platform_amount - grupo_amount) * 100) / 100;
        // Rateio proporcional ao subtotal de cada produtor; o último leva o
        // residual de arredondamento para fechar o centavo.
        const produtor_amounts: number[] = [];
        let acumulado = 0;
        for (let i = 0; i < entradas.length; i++) {
            const amount = i === entradas.length - 1
                ? Math.round((produtores_total - acumulado) * 100) / 100
                : Math.round(produtores_total * (subtotal > 0 ? entradas[i].subtotal / subtotal : 1 / entradas.length) * 100) / 100;
            produtor_amounts.push(amount);
            acumulado = Math.round((acumulado + amount) * 100) / 100;
        }
        const produtor_amount = produtores_total;
        // seller_amount mantém a semântica antiga da coluna: tudo que não é
        // da plataforma (produtores + grupo).
        const seller_amount = Math.round((produtores_total + grupo_amount) * 100) / 100;

        // Estimativa INFORMATIVA de impostos (MARKETPLACE_IMPOSTOS_PCT, default
        // 0): nada é retido — vendedores da feirinha são em geral produtores
        // rurais PF não contribuintes. Quando > 0, o valor é exibido como
        // "incluído na parte do produtor/grupo", nunca subtraído do total.
        const impostosPct = Math.min(Math.max(Number(process.env.MARKETPLACE_IMPOSTOS_PCT ?? 0) || 0, 0), 100);
        const impostos_amount = Math.round(subtotalProdutos * (impostosPct / 100) * 100) / 100;

        const unico = entradas.length === 1 ? entradas[0] : null;
        return {
            total,
            seller_amount,
            platform_amount,
            splits: {
                commission_pct: platformPct,
                grupo_commission_pct: grupoPct,
                subtotal_produtos: subtotalProdutos,
                frete: frete > 0 ? { valor: frete, para: freteDoGrupo ? 'grupo' : 'produtor' } : null,
                // Informativo — nada é retido; estimativa incluída nos repasses.
                impostos: { pct: impostosPct, valor: impostos_amount, retido: false },
                // `produtor` mantido para consumidores antigos: presente só
                // quando há UM produtor; a forma canônica agora é `produtores`.
                produtor: unico
                    ? { id: unico.sellerId, pix_key: vendedores[0]?.pix_key ?? null, amount: produtor_amount }
                    : null,
                produtores: entradas.map((e, i) => ({
                    id: e.sellerId,
                    // D42: pessoa do grupo favorecida (com ou sem conta) + nome
                    // congelado, para o repasse saber a quem pagar mesmo sem conta.
                    pessoa_id: e.pessoaId,
                    nome: e.pessoa ? (e.pessoa.usuario?.usuario_nomes?.[0]?.nome ?? e.pessoa.nome) : null,
                    pix_key: vendedores[i]?.pix_key ?? null,
                    subtotal: e.subtotal,
                    amount: produtor_amounts[i],
                    // Anúncios deste favorecido na compra (2026-10-20): o destaque
                    // "meu" do comprovante do lote lê daqui, congelado — trocar a
                    // dona do anúncio depois não mexe no que já foi vendido.
                    post_ids: e.postIds,
                })),
                grupo: grupoId
                    // `proprio`/`proprios` (2026-10-20): o que veio de anúncios do
                    // grupo — sem produtor, sem repasse; por anúncio, para a
                    // visão Comissão não ratear isso como quinhão.
                    ? { id: grupoId, pix_key: grupo?.pix_key ?? null, amount: grupo_amount, proprio, proprios }
                    : null,
                platform: { amount: platform_amount },
            },
        };
    }

    /**
     * A cobrança Pix de uma compra: BR Code estático direto para a chave de
     * quem organiza a venda — o GRUPO numa venda grupo-branded (é dele o
     * frete e o rateio interno), senão o produtor único. A plataforma nunca
     * recebe o dinheiro, então não há split executável: split_mode 'manual'
     * registra a divisão congelada em `splits` como informativa.
     *
     * Devolve também a pix_key a gravar no pagamento — a chave do favorecido
     * (o comprador paga NELA).
     */
    private static async criarCobrancaPix(
        split: Awaited<ReturnType<typeof CompraService.computeSplit>>,
        grupoId: string | null,
    ): Promise<{
        charge: { txid: string; pixCopiaCola: string; expiracaoSegundos: number };
        pix_key: string | null;
        /** Conta com API Pix que criou a cobrança no banco (null = BR Code estático). */
        conta_bancaria_api_id: string | null;
    }> {
        const chave = grupoId ? split.splits.grupo?.pix_key : split.splits.produtor?.pix_key;
        if (!chave) {
            // O gate do computeSplit não exige a chave do grupo quando a
            // comissão e o frete são zero — aqui ela é sempre necessária:
            // é para ela que o comprador vai transferir.
            throw new ValidationError(
                grupoId
                    ? 'O grupo deste anúncio ainda não configurou a chave Pix para receber pagamentos.'
                    : 'O vendedor ainda não configurou a chave Pix para receber pagamentos.',
            );
        }
        let nome: string | null = null;
        if (grupoId) {
            nome = (await fetchGrupoRefs([grupoId])).get(grupoId)?.nome ?? null;
        } else if (split.splits.produtor?.id) {
            const perfil = (await fetchUserProfiles([split.splits.produtor.id])).get(split.splits.produtor.id);
            nome = perfil?.nome ?? perfil?.username_slug ?? null;
        }
        const charge = PixManualService.criarCobranca({
            valorCentavos: Math.round(split.total * 100),
            chave,
            nome,
        });
        // 2026-10-21: se a favorecida ligou a conta com API Pix, a cobrança
        // nasce no banco DELA com o MESMO txid (QR dinâmico) e o pagamento é
        // confirmado pelo banco. A chave passa a ser a registrada nesse banco.
        // Falha no banco = cai no BR Code estático; a venda não é bloqueada.
        const conta = await ContaBancariaApiService.contaAtivaDoFavorecido(
            grupoId ? { grupoId } : { usuarioId: split.splits.produtor?.id ?? '' },
        );
        if (conta) {
            const noBanco = await ContaBancariaApiService.criarCobrancaNoBanco(conta, {
                txid: charge.txid,
                valorCentavos: Math.round(split.total * 100),
                expiracaoSegundos: charge.expiracaoSegundos,
                descricao: `Feirinha Top — pedido ${charge.txid.slice(0, 8)}`,
            });
            if (noBanco) {
                return {
                    charge: { ...charge, pixCopiaCola: noBanco.pixCopiaCola },
                    pix_key: conta.chave_pix,
                    conta_bancaria_api_id: conta.id,
                };
            }
        }
        return { charge, pix_key: chave, conta_bancaria_api_id: null };
    }

    /**
     * Checkout a multi-variant cart. Items are grouped by seller (one compra
     * per seller). Within each seller-group, each cart line corresponds to
     * one variant, claimed atomically.
     */
    static async createFromCart(
        userId: string,
        cart: { produto_unidade_tipo_id: string; quantidade?: number | null }[],
        enderecoId?: string | null,
        fretes: FreteEscolha[] = [],
        grupoCompradorId: string | null = null,
    ) {
        if (!Array.isArray(cart) || cart.length === 0) throw new ValidationError('Carrinho vazio');
        // Compra EM NOME DO GRUPO (CNPJ): ato explícito — o id vem do body,
        // nunca do header de lente. Quem clica precisa de compras/gerenciar
        // no grupo; o grupo precisa de CNPJ; o endereço é do grupo.
        const grupoComprador = grupoCompradorId ? await this.resolverGrupoComprador(userId, grupoCompradorId) : null;
        // Endereço obrigatório: mesmo sem escolha de frete a compra é uma
        // retirada combinada, e retirada só vale na área que o vendedor
        // atende — sem destino não dá para conferir isso (ver `create`).
        if (!enderecoId) {
            throw new ValidationError(
                fretes.length > 0
                    ? 'Escolha um endereço de entrega para calcular o frete'
                    : 'Escolha um endereço para conferirmos se os vendedores atendem sua região',
            );
        }
        if (!grupoComprador) await assertEnderecoOwned(userId, enderecoId);
        // Mesmo em compra pelo grupo: quem clica é quem o vendedor vai chamar.
        await assertCompradorTemWhatsapp(userId);

        // Merge duplicate cart lines for the same variant by summing quantities.
        const merged = new Map<string, number>();
        for (const it of cart) {
            const qty = it.quantidade ?? 1;
            if (!Number.isInteger(qty) || qty < 1) throw new ValidationError('Quantidade inválida');
            merged.set(it.produto_unidade_tipo_id, (merged.get(it.produto_unidade_tipo_id) ?? 0) + qty);
        }
        for (const total of merged.values()) {
            if (total > CompraService.QUANTIDADE_MAX_POR_ITEM) throw new ValidationError('Quantidade inválida');
        }
        const tipoIds = [...merged.keys()];
        const tipos = await prisma.produtoUnidadeTipo.findMany({
            where: { id: { in: tipoIds } },
            select: {
                id: true,
                ativo: true,
                deleted_at: true,
                quantidade_por_unidade: true,
                rotulo: true,
                produto: {
                    select: {
                        id: true,
                        ativo: true,
                        aprovado_em: true,
                        interno: true,
                        usuario_vendedor_id: true,
                        grupo_vendedor_id: true,
                        responsavel_pessoa_id: true,
                        do_grupo: true,
                        enviavel_correios: true,
                        peso_gramas: true,
                        altura_cm: true,
                        largura_cm: true,
                        comprimento_cm: true,
                        titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                        descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    },
                },
                unidade: { select: { unidade: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        const byId = new Map(tipos.map((t) => [t.id, t]));

        for (const id of tipoIds) {
            const t = byId.get(id);
            if (!t || t.deleted_at || !t.ativo) throw new NotFoundError('Variante');
            if (!t.produto.ativo) throw new ValidationError('Produto indisponível');
            // Mesma regra da compra avulsa: anúncio de grupo de volta à fila
            // de aprovação não fecha compra, mesmo já estando no carrinho.
            if (t.produto.grupo_vendedor_id && !t.produto.aprovado_em) {
                const titulo = t.produto.titulos?.[0]?.titulo ?? 'Produto';
                throw new ValidationError(`“${titulo}” aguarda a aprovação do grupo e não está à venda no momento`);
            }
            if (t.produto.interno) throw new ValidationError('Este anúncio é interno e não é vendido pelo app');
            // D48: mesma trava da compra avulsa — grupo em atraso não vende.
            if (t.produto.grupo_vendedor_id && (await GrupoRepasseService.emAtraso(t.produto.grupo_vendedor_id))) {
                const titulo = t.produto.titulos?.[0]?.titulo ?? 'Produto';
                throw new ValidationError(`“${titulo}” está suspenso no momento: o grupo vendedor tem repasses pendentes com quem produziu`);
            }
            if (t.produto.usuario_vendedor_id === userId) {
                throw new ValidationError('Você não pode comprar seu próprio produto');
            }
            const preco = decToNum(t.precos?.[0]?.preco_unitario);
            if (preco == null || preco <= 0) throw new ValidationError('Variante sem preço definido');
        }
        // D56: quarentena de compra (conta) e bloqueio pelo vendedor (por lado).
        await this.assertCompradorPodeComprar(userId);
        for (const id of tipoIds) {
            const pr = byId.get(id)!.produto;
            await this.assertNaoBloqueado(userId, { usuario_vendedor_id: pr.usuario_vendedor_id, grupo_vendedor_id: pr.grupo_vendedor_id });
        }
        if (grupoComprador) {
            await this.assertItensCompraveisPeloGrupo(
                grupoComprador.id,
                tipoIds.map((id) => {
                    const p = byId.get(id)!.produto;
                    return { usuario_vendedor_id: p.usuario_vendedor_id, grupo_vendedor_id: p.grupo_vendedor_id, titulo: p.titulos?.[0]?.titulo ?? 'Produto' };
                }),
            );
        }

        // Partition: anúncios grupo-branded agrupam pelo GRUPO — itens de
        // produtores diferentes do mesmo grupo fecham numa compra só (um
        // pagamento, um frete: a entrega é do grupo), com o split
        // discriminando a parte de cada produtor. Anúncios pessoais agrupam
        // pelo vendedor, e nunca compartilham cobrança com os do grupo.
        const groups = new Map<string, { grupoId: string | null; ids: string[] }>();
        for (const id of tipoIds) {
            const p = byId.get(id)!.produto;
            const key = p.grupo_vendedor_id ? `g:${p.grupo_vendedor_id}` : `u:${p.usuario_vendedor_id ?? ''}`;
            const g = groups.get(key) ?? { grupoId: p.grupo_vendedor_id, ids: [] };
            g.ids.push(id);
            groups.set(key, g);
        }
        // Venda grupo-branded casa só pelo grupo (o usuario do aval é NULL);
        // venda pessoal casa pelo vendedor.
        const escolhaDe = (sellerId: string | null, grupoId: string | null) =>
            fretes.find((f) =>
                grupoId
                    ? (f.grupo_vendedor_id ?? null) === grupoId
                    : (f.grupo_vendedor_id ?? null) === null &&
                      (f.usuario_vendedor_id ?? null) === (sellerId ?? null),
            ) ?? null;

        // D55 — modo manual: "Finalizar com PIX" de novo para as MESMAS linhas
        // (mesmo endereço, mesmo frete, mesma lente) devolve a reserva aberta
        // que já existe, com o mesmo Pix — a pessoa só fechou o modal e voltou.
        // Se as linhas mudaram (quantidade, item a mais ou a menos), a reserva
        // antiga é cancelada na transação abaixo (unidades voltam) e nasce uma
        // nova. Sem isso, cada reabertura do carrinho geraria um Pix e uma
        // reserva a mais do mesmo pedido.
        const reutilizadas: string[] = [];
        const substituidas: string[] = [];
        const gruposParaCriar = [...groups.entries()].map(([key, g]) => ({
            grupoId: g.grupoId,
            ids: g.ids,
            sellerKeyId: key.startsWith('u:') ? key.slice(2) || null : null,
        }));
        {
            const abertas = await prisma.compra.findMany({
                where: { ...this.reservaAbertaWhere(userId), itens: { some: { produto_unidade_tipo_id: { in: tipoIds } } } },
                select: {
                    id: true, endereco_id: true, grupo_comprador_id: true, frete_metodo: true,
                    pagamento: { select: { expires_at: true } },
                    itens: { select: { produto_unidade_tipo_id: true, quantidade: true } },
                },
            });
            const agora = Date.now();
            for (const aberta of abertas) {
                const linhas = new Map(aberta.itens.map((i) => [i.produto_unidade_tipo_id, i.quantidade]));
                const idx = gruposParaCriar.findIndex((g) => g.ids.some((id) => linhas.has(id)));
                const g = idx >= 0 ? gruposParaCriar[idx] : null;
                const metodoPedido = g ? (escolhaDe(g.grupoId ? null : g.sellerKeyId, g.grupoId)?.metodo ?? 'retirada') : null;
                const igual = !!g
                    && g.ids.length === linhas.size
                    && g.ids.every((id) => linhas.get(id) === merged.get(id))
                    && (aberta.endereco_id ?? null) === (enderecoId ?? null)
                    && (aberta.grupo_comprador_id ?? null) === (grupoComprador?.id ?? null)
                    && (aberta.frete_metodo ?? 'retirada') === metodoPedido
                    && !!aberta.pagamento?.expires_at && aberta.pagamento.expires_at.getTime() > agora;
                if (igual) {
                    reutilizadas.push(aberta.id);
                    gruposParaCriar.splice(idx, 1);
                } else {
                    substituidas.push(aberta.id);
                }
            }
        }
        // Um pedido por grupo de venda: é isso que este checkout vai abrir.
        await this.assertLimitePedidosPendentes(userId, gruposParaCriar.length, substituidas);
        if (gruposParaCriar.length === 0 && substituidas.length === 0) {
            return Promise.all(reutilizadas.map((id) => this.getById(id, userId)));
        }

        // Destino resolvido uma vez — vale para TODOS os grupos de venda, com
        // ou sem escolha de frete (o default é retirada, que também é aferida
        // contra a área atendida).
        const destino = await FreteService.destinoDoComprador(userId, enderecoId, grupoComprador?.id ?? null);

        const plans: Array<{
            sellerId: string | null;
            grupoId: string | null;
            total: number;
            frete: { metodo: string; valor: number; servico: string; prazo_dias: number | null } | null;
            itens: {
                tipo: typeof tipos[number];
                quantidade: number;
                preco: number;
            }[];
            split: Awaited<ReturnType<typeof CompraService.computeSplit>>;
            charge: { txid: string; pixCopiaCola: string; expiracaoSegundos: number };
            pix_key: string | null;
            conta_bancaria_api_id: string | null;
            emitente: Awaited<ReturnType<typeof FiscalService.snapshotEmitente>>;
        }> = [];
        for (const { grupoId, ids: groupIds } of gruposParaCriar) {
            const itens = groupIds.map((id) => {
                const t = byId.get(id)!;
                const preco = decToNum(t.precos[0].preco_unitario)!;
                return { tipo: t, quantidade: merged.get(id)!, preco };
            });

            // Subtotal por PRODUTOR — alimenta o split discriminado. Numa
            // compra de grupo pode haver vários; em compra pessoal, um só.
            const produtores = itens.map((i) => ({
                sellerId: i.tipo.produto.usuario_vendedor_id,
                pessoaId: i.tipo.produto.responsavel_pessoa_id,
                subtotal: Math.round(i.preco * i.quantidade * 100) / 100,
                // 2026-10-20: anúncio do grupo — sem produtor no split.
                doGrupo: i.tipo.produto.do_grupo,
                postId: i.tipo.produto.id,
            }));
            // usuario_vendedor_id da compra: o produtor quando é um só; NULL
            // numa compra de grupo multi-produtor (o "vendedor" é o grupo).
            const distintos = [...new Set(produtores.map((p) => p.sellerId).filter(Boolean))];
            const sellerId = distintos.length === 1 ? (distintos[0] as string) : null;

            // Frete deste grupo de venda. Sem escolha explícita o pedido é a
            // retirada combinada com o vendedor — resolvida do mesmo jeito,
            // para que a área atendida seja conferida também aí. Grupos de
            // venda grupo-branded casam a escolha pelo grupoId (o FreteService
            // avalia com usuario_vendedor_id NULL nesses casos).
            const escolha = escolhaDe(grupoId ? null : sellerId, grupoId);
            const frete: typeof plans[number]['frete'] = await FreteService.resolverEscolha(
                grupoId ? null : sellerId, grupoId,
                itens.map((i) => FreteService.itemAvaliado({
                    id: i.tipo.id,
                    quantidade: i.quantidade,
                    titulo: i.tipo.produto.titulos?.[0]?.titulo ?? null,
                    produto: i.tipo.produto,
                })),
                destino,
                escolha?.metodo ?? 'retirada',
            );

            const split = await this.computeSplit(produtores, grupoId, frete?.valor ?? 0);
            const { charge, pix_key, conta_bancaria_api_id } = await this.criarCobrancaPix(split, grupoId);
            // Snapshot do emitente esperado: o grupo (grupo-branded) ou o produtor.
            const emitente = await FiscalService.snapshotEmitente(grupoId ? null : sellerId, grupoId);
            plans.push({ sellerId, grupoId, total: split.total, frete, itens, split, charge, pix_key, conta_bancaria_api_id, emitente });
        }

        const createdIds = await prisma.$transaction(async (tx) => {
            const out: string[] = [];
            // D55: reservas abertas cujas linhas mudaram saem primeiro, para as
            // unidades voltarem a 'disponivel' antes do claim das novas. Ator =
            // o próprio comprador (foi o carrinho dele que mudou); sem aviso a
            // ninguém — o vendedor não tinha nada a fazer com uma reserva sem
            // comprovante.
            for (const id of substituidas) {
                await tx.compra.update({ where: { id }, data: { status: 'cancelado' } });
                await this.logEvento(tx, id, 'pending', 'cancelado', 'cancelar', userId, 'Pix refeito a partir do carrinho — as linhas do pedido mudaram', null, grupoComprador?.id ?? null);
                const antigos = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
                for (const it of antigos) {
                    await transitionCompraProdutoUnits(tx, it.id, ['reservado'], 'disponivel');
                }
            }
            for (const plan of plans) {
                const c = await tx.compra.create({
                    data: {
                        usuario_comprador_id: userId,
                        usuario_vendedor_id: plan.sellerId,
                        grupo_vendedor_id: plan.grupoId,
                        status: 'pending',
                        payment_method: 'pix',
                        total_amount: plan.total,
                        endereco_id: enderecoId || null,
                        frete_metodo: plan.frete?.metodo ?? null,
                        frete_valor: plan.frete?.valor ?? null,
                        frete_servico: plan.frete?.servico ?? null,
                        frete_prazo_dias: plan.frete?.prazo_dias ?? null,
                        ...plan.emitente,
                        // Comprador de registro em compra de grupo: snapshot do
                        // destinatário da nota (CNPJ + razão social).
                        ...(grupoComprador ? {
                            grupo_comprador_id: grupoComprador.id,
                            comprador_documento: grupoComprador.cnpj,
                            comprador_razao_social: grupoComprador.razao_social,
                        } : {}),
                    },
                    select: { id: true },
                });
                await this.logEvento(tx, c.id, null, 'pending', 'criar', userId, null, null, grupoComprador?.id ?? null);
                for (const item of plan.itens) {
                    const unitIds = await claimUnits(tx, item.tipo.id, item.quantidade, userId);
                    if (unitIds.length < item.quantidade) {
                        throw new ConflictError('Quantidade indisponível em estoque');
                    }
                    const cp = await tx.compraProduto.create({
                        data: {
                            compra_id: c.id,
                            post_id: item.tipo.produto.id,
                            produto_unidade_tipo_id: item.tipo.id,
                            quantidade: item.quantidade,
                            preco_unitario_snapshot: item.preco,
                            quantidade_por_unidade_snapshot: item.tipo.quantidade_por_unidade,
                            titulo_snapshot: item.tipo.produto.titulos?.[0]?.titulo ?? 'Produto',
                            descricao_snapshot: item.tipo.produto.descricoes?.[0]?.descricao ?? null,
                            unidade_snapshot: item.tipo.unidade?.unidade ?? null,
                            rotulo_snapshot: item.tipo.rotulo,
                        },
                        select: { id: true },
                    });
                    await linkUnitsToCompraProduto(tx, unitIds, cp.id);
                }
                await tx.pagamentoPix.create({
                    data: {
                        compra_id: c.id,
                        pix_key: plan.pix_key,
                        pix_amount: plan.total,
                        pix_status: 'pending',
                        txid: plan.charge.txid,
                        qr_code_text: plan.charge.pixCopiaCola,
                        expires_at: new Date(Date.now() + plan.charge.expiracaoSegundos * 1000),
                        seller_amount: plan.split.seller_amount,
                        platform_amount: plan.split.platform_amount,
                        splits: plan.split.splits,
                        split_mode: 'manual',
                        conta_bancaria_api_id: plan.conta_bancaria_api_id,
                    },
                });
                out.push(c.id);
            }
            // Pedido fechado (PSP): as linhas que viraram compra saem do
            // carrinho (D55): as linhas FICAM — o pedido ainda é carrinho até
            // o comprovante entrar (anexarComprovante) ou o vendedor dar a
            // baixa (markPaidByTxid) — e a reserva aberta é reaproveitada ou
            // substituída acima, então não há segundo Pix do mesmo pedido.
            return out;
        });

        // createdIds segue a ordem de `plans` (um push por plano, na mesma
        // iteração). Fora da transação, best-effort — ver arquivarQrCobranca.
        await Promise.all(createdIds.map((id, i) => this.arquivarQrCobranca(id, plans[i]?.charge.pixCopiaCola)));
        return Promise.all([...createdIds, ...reutilizadas].map((id) => this.getById(id, userId)));
    }

    static async getById(id: string, userId: string) {
        const c = await prisma.compra.findUnique({ where: { id }, select: compraSelect });
        if (!c) throw new NotFoundError('Pedido');
        // `podeEntregar` (not `isSellerParty`) so a member holding only the
        // `entrega_<metodo> / entregar` grant can read the order they just
        // checked out — marcarEntregue returns this very payload.
        if (
            !(await this.podeAtuarComoComprador(c, userId, 'visualizar')) &&
            !(await this.podeEntregar(
                { id: c.id, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id, frete_metodo: c.frete_metodo },
                userId,
            ))
        ) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        // Lado comprador puro (não é parte vendedora): numa venda de grupo a
        // história sai com o grupo como ator — ver toCompra.
        const ladoComprador = !(await this.isSellerParty(c, userId)) && (await this.podeAtuarComoComprador(c, userId, 'visualizar'));
        return toCompra(c, undefined, { ladoComprador });
    }

    /**
     * Minhas compras (sem lente): só as compras PESSOAIS de quem pede —
     * `grupo_comprador_id IS NULL`. Sob a lente (`grupoId`, já autorizado por
     * compras/visualizar no controller): só as compras EM NOME daquele grupo.
     * Nunca união — a compra do grupo não aparece na lista pessoal de quem
     * clicou.
     */
    static async listMine(userId: string, grupoId: string | null = null) {
        const rows = await prisma.compra.findMany({
            where: grupoId ? { grupo_comprador_id: grupoId } : { usuario_comprador_id: userId, grupo_comprador_id: null },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        const ctx = await buildCompraCtx(rows);
        return Promise.all(rows.map((r) => toCompra(r, ctx, { ladoComprador: true })));
    }

    // ── Compra em nome do grupo ─────────────────────────────────────────────

    /**
     * Resolve o grupo comprador do checkout: grant `compras/gerenciar` de quem
     * clica (403), grupo existente com CNPJ válido (422). Devolve o snapshot
     * do destinatário da nota.
     */
    private static async resolverGrupoComprador(userId: string, grupoId: string): Promise<{ id: string; cnpj: string; razao_social: string }> {
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true, cnpj: true, razao_social: true, grupo_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } });
        if (!g) throw new NotFoundError('Grupo');
        if (!(await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'compras', 'gerenciar'))) {
            throw new ForbiddenError('Você não tem permissão para comprar em nome deste grupo (compras / gerenciar)');
        }
        const cnpj = somenteDigitos(g.cnpj);
        if (cnpj.length !== 14) throw new ValidationError('Este grupo não tem CNPJ cadastrado — a compra em nome do grupo exige CNPJ (cadastro fiscal do grupo)');
        return { id: g.id, cnpj, razao_social: (g.razao_social ?? g.grupo_nomes?.[0]?.nome ?? '').slice(0, 120) };
    }

    /**
     * Regras dos itens numa compra em nome do grupo:
     *   • AUTO-COMPRA: nenhum anúncio do próprio grupo, e nenhum produtor que
     *     seja membro do grupo vendendo pessoalmente — "um grupo não compra de
     *     si mesmo" (a nota seria do grupo para o grupo);
     *   • vendedor INFORMAL (nao_contribuinte) não emite nota — comprador CNPJ
     *     precisa de nota, então o item é recusado com a lista.
     */
    private static async assertItensCompraveisPeloGrupo(
        grupoId: string,
        itens: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; titulo: string }[],
    ): Promise<void> {
        if (itens.some((i) => i.grupo_vendedor_id === grupoId)) {
            throw new ValidationError('Um grupo não pode comprar de si mesmo');
        }
        const produtores = [...new Set(itens.map((i) => i.usuario_vendedor_id).filter((x): x is string => !!x))];
        for (const p of produtores) {
            if (await GrupoAuthService.isMembro(p, grupoId)) {
                throw new ValidationError('Um grupo não pode comprar de si mesmo — um dos produtos é de um membro do grupo');
            }
        }
        const perfis = await FiscalService.fetchIdentidadesPublicas(produtores, itens.map((i) => i.grupo_vendedor_id));
        const informais = itens.filter((i) => {
            const perfil = i.grupo_vendedor_id
                ? perfis.grupos.get(i.grupo_vendedor_id)?.perfil_fiscal
                : perfis.usuarios.get(i.usuario_vendedor_id ?? '')?.perfil_fiscal;
            return (perfil ?? 'nao_contribuinte') === 'nao_contribuinte';
        });
        if (informais.length) {
            const lista = [...new Set(informais.map((i) => i.titulo))].join(', ');
            throw new ValidationError(`Compra em nome do grupo precisa de nota fiscal, e estes itens são de vendedor que não emite nota: ${lista}. Remova-os ou compre como pessoa.`);
        }
    }

    static async listSales(userId: string, grupoId: string | null = null) {
        // Lens partition (mirrors the finance resumo): grupo context lists
        // only sales that include the grupo's listings; personal context lists
        // the user's sales EXCLUDING those — a member's individual products
        // never appear in the grupo's "Vendas feitas" and vice-versa.
        const grupoPosts = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: { not: null } },
            select: { id: true },
        });
        const grupoPostIds = grupoPosts.map((p) => p.id);
        const rows = await prisma.compra.findMany({
            where: grupoId
                ? { itens: { some: { post_id: { in: grupoPostIds } } } }
                : {
                    usuario_vendedor_id: userId,
                    ...(grupoPostIds.length
                        ? { itens: { none: { post_id: { in: grupoPostIds } } } }
                        : {}),
                },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        const ctx = await buildCompraCtx(rows);
        return Promise.all(rows.map((r) => toCompra(r, ctx)));
    }

    /** Paid orders still awaiting their hand-off to the buyer. */
    private static readonly AGUARDANDO_ENTREGA = ['pago', 'separado', 'conferido'];

    /**
     * De quais estados cada etapa do workflow do vendedor pode partir. Tudo
     * exige pedido PAGO; nada parte de 'entregue' (a entrega não se desfaz nem
     * se repete) nem de 'pending'. Conferida por `transicionar`.
     */
    private static readonly ORIGENS_DA_ETAPA: Record<string, readonly string[]> = {
        separar:  ['pago'],
        conferir: ['pago', 'separado'],
        entregar: ['pago', 'separado', 'conferido'],
        reverter: ['separado', 'conferido'],
    };

    /** Funcionalidade que autoriza o hand-off de cada método de entrega. */
    static readonly ENTREGA_FUNCIONALIDADE: Record<FreteMetodo, string> = {
        local: 'entrega_local',
        correios: 'entrega_correios',
        retirada: 'entrega_retirada',
    };

    /** The compra→partition where-clause shared by the entrega queries (same
     *  lens rule as listSales: grupo context = the grupo's listings only,
     *  personal context = the user's sales excluding those). */
    private static async entregasPartition(userId: string, grupoId: string | null) {
        const grupoPosts = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: { not: null } },
            select: { id: true },
        });
        const grupoPostIds = grupoPosts.map((p) => p.id);
        return grupoId
            ? { itens: { some: { post_id: { in: grupoPostIds } } } }
            : {
                usuario_vendedor_id: userId,
                ...(grupoPostIds.length ? { itens: { none: { post_id: { in: grupoPostIds } } } } : {}),
            };
    }

    /**
     * A fila de hand-off da aba Entregas: compras pagas ainda não entregues,
     * mais antigas primeiro, enxutas de propósito — quem entrega precisa do
     * comprador, do endereço e do método, não do pix/split/auditoria.
     * O filtro por método é opcional (`?metodo=local|correios|retirada`).
     */
    static async listEntregas(userId: string, grupoId: string | null = null, metodo: FreteMetodo | null = null) {
        const partition = await this.entregasPartition(userId, grupoId);
        const rows = await prisma.compra.findMany({
            where: {
                status: { in: this.AGUARDANDO_ENTREGA },
                frete_metodo: metodo ?? { not: null },
                ...partition,
            },
            orderBy: { timestamp: 'asc' },
            select: {
                id: true,
                usuario_comprador_id: true,
                status: true,
                timestamp: true,
                total_amount: true,
                frete_metodo: true,
                frete_valor: true,
                frete_comprovante_imagem_id: true,
                usuario_vendedor_id: true, grupo_vendedor_id: true,
                vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true,
                nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_imagem_id: true, nota_fiscal_anexada_em: true,
                endereco: { select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true } },
                _count: { select: { itens: true } },
            },
        });
        await FiscalService.preencherSnapshotEmitente(rows);
        const perfis = await fetchUserProfiles(rows.map((r) => r.usuario_comprador_id));
        // WhatsApp de quem comprou, para o "Conversar com o cliente" do card da
        // fila (quem entrega combina horário/ponto de encontro por lá). Num
        // lote só: o primeiro número vivo de cada comprador, como no card de
        // venda (whatsappDoComprador).
        const compradorIds = [...new Set(rows.map((r) => r.usuario_comprador_id))];
        const whatsapps = compradorIds.length
            ? await prisma.usuarioWhatsapp.findMany({
                  where: { usuario_id: { in: compradorIds }, deleted_at: null },
                  orderBy: { added_at: 'asc' },
                  select: { usuario_id: true, whatsapp_number: true },
              })
            : [];
        const whatsappPorComprador = new Map<string, string>();
        for (const w of whatsapps) if (!whatsappPorComprador.has(w.usuario_id)) whatsappPorComprador.set(w.usuario_id, w.whatsapp_number);
        return rows.map((r) => ({
            id: r.id,
            // Nota fiscal: a baixa (entregue/postado) exige quando `exigida`.
            nota_fiscal: notaFiscalDto(r),
            status: r.status,
            criado_em: r.timestamp,
            total: decToNum(r.total_amount),
            comprador: perfis.get(r.usuario_comprador_id) ?? null,
            contato_whatsapp_comprador: whatsappPorComprador.get(r.usuario_comprador_id) ?? null,
            endereco: r.endereco
                ? {
                      id: r.endereco.id,
                      resumo: [r.endereco.logradouro, r.endereco.complemento, r.endereco.bairro, r.endereco.localidade, r.endereco.uf]
                          .filter(Boolean)
                          .join(', '),
                      cep: r.endereco.cep,
                      nome: r.endereco.nome,
                  }
                : null,
            frete_metodo: r.frete_metodo,
            frete_valor: decToNum(r.frete_valor),
            // Correios: o recibo da postagem já está no pedido? (a baixa exige)
            comprovante_postagem: !!r.frete_comprovante_imagem_id,
            itens_count: r._count.itens,
        }));
    }

    /**
     * Histórico da aba Entregas: pedidos entregues, quem entregou cada um (o
     * ator do último evento `entregar` — a única fonte de "quem entregou" que
     * existe) e o resumo por entregador. O valor "a receber" de um entregador
     * soma só o frete das entregas na cidade: retirada não tem frete e o
     * frete de Correios paga a postagem, não a pessoa.
     */
    static async historicoEntregas(userId: string, grupoId: string | null = null, metodo: FreteMetodo | null = null) {
        const partition = await this.entregasPartition(userId, grupoId);
        const rows = await prisma.compra.findMany({
            where: {
                status: 'entregue',
                frete_metodo: metodo ?? { not: null },
                ...partition,
            },
            orderBy: { timestamp: 'desc' },
            select: {
                id: true,
                usuario_comprador_id: true,
                frete_metodo: true,
                frete_valor: true,
                frete_rastreio: true,
                frete_custo_real: true,
                frete_custo_pago_por: true,
                frete_comprovante_imagem_id: true,
                frete_comprovante_em: true,
                endereco: { select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true } },
                itens: { select: { id: true, titulo_snapshot: true, quantidade: true, unidade_snapshot: true } },
                // Todos os passos do workflow, não só a baixa: o histórico
                // mostra quem separou / conferiu / entregou cada pedido.
                eventos: {
                    where: { acao: { in: ['separar', 'conferir', 'entregar'] } },
                    orderBy: { criado_em: 'asc' },
                    select: { acao: true, ator_id: true, criado_em: true },
                },
            },
        });
        const perfis = await fetchUserProfiles([
            ...rows.map((r) => r.usuario_comprador_id),
            ...rows.flatMap((r) => r.eventos.map((e) => e.ator_id)),
        ]);
        // Comprovantes da postagem: só o mime importa aqui (imagem × PDF muda
        // como o cliente exibe); o arquivo em si sai pelo proxy autenticado.
        const comprovanteIds = rows.map((r) => r.frete_comprovante_imagem_id).filter((v): v is string => !!v);
        const comprovantes = comprovanteIds.length
            ? await prisma.imagem.findMany({ where: { id: { in: comprovanteIds }, deleted: false }, select: { id: true, mime_type: true } })
            : [];
        const mimePorImagem = new Map(comprovantes.map((i) => [i.id, i.mime_type ?? '']));
        const entregas = rows.map((r) => {
            // Último evento de cada ação — mesmo critério do workflow de
            // Vendas feitas: um re-avanço depois de um reverter mostra o
            // ator atual, não o da primeira tentativa.
            const ultimo = (acao: string) => {
                for (let i = r.eventos.length - 1; i >= 0; i--) if (r.eventos[i].acao === acao) return r.eventos[i];
                return null;
            };
            const passo = (acao: string) => {
                const e = ultimo(acao);
                return e ? { em: e.criado_em, por: e.ator_id ? (perfis.get(e.ator_id) ?? null) : null } : null;
            };
            const entregue = ultimo('entregar');
            return {
                id: r.id,
                comprador: perfis.get(r.usuario_comprador_id) ?? null,
                endereco: r.endereco
                    ? {
                          id: r.endereco.id,
                          resumo: [r.endereco.logradouro, r.endereco.complemento, r.endereco.bairro, r.endereco.localidade, r.endereco.uf]
                              .filter(Boolean)
                              .join(', '),
                          cep: r.endereco.cep,
                          nome: r.endereco.nome,
                      }
                    : null,
                frete_metodo: r.frete_metodo,
                frete_valor: decToNum(r.frete_valor),
                frete_rastreio: r.frete_rastreio,
                // O que foi pago no balcão dos Correios ao postar (método
                // correios) e o recibo anexado. Numa venda de grupo,
                // `frete_custo_pago_por` diz se saiu do bolso do membro
                // ('membro' — o grupo reembolsa pela tela Repasses) ou do
                // caixa do grupo ('grupo').
                frete_custo_real: decToNum(r.frete_custo_real),
                frete_custo_pago_por: r.frete_custo_pago_por ?? null,
                frete_comprovante: r.frete_comprovante_imagem_id && mimePorImagem.has(r.frete_comprovante_imagem_id)
                    ? {
                          imagem_url: `/auth/compras/${r.id}/frete-comprovante/arquivo`,
                          enviado_em: r.frete_comprovante_em ?? entregue?.criado_em ?? new Date(0),
                          is_pdf: mimePorImagem.get(r.frete_comprovante_imagem_id)!.toLowerCase() === 'application/pdf',
                      }
                    : null,
                itens: r.itens.map((i) => ({
                    id: i.id, titulo: i.titulo_snapshot, quantidade: i.quantidade, unidade: i.unidade_snapshot,
                })),
                entregue_em: entregue?.criado_em ?? null,
                entregador: entregue?.ator_id ? (perfis.get(entregue.ator_id) ?? null) : null,
                workflow: {
                    separado: passo('separar'),
                    conferido: passo('conferir'),
                    entregue: passo('entregar'),
                },
            };
        });
        // Resumo por entregador. Chave 'sistema' agrupa entregas estampadas
        // sem ator (eventos de sistema/webhook) para o total ainda fechar.
        const porEntregador = new Map<string, {
            entregador: unknown | null;
            total: number;
            por_metodo: Record<string, number>;
            a_receber: number;
        }>();
        for (const e of entregas) {
            const key = (e.entregador as { id?: string } | null)?.id ?? 'sistema';
            const atual = porEntregador.get(key) ?? {
                entregador: e.entregador,
                total: 0,
                por_metodo: { local: 0, correios: 0, retirada: 0 },
                a_receber: 0,
            };
            atual.total += 1;
            if (e.frete_metodo) atual.por_metodo[e.frete_metodo] = (atual.por_metodo[e.frete_metodo] ?? 0) + 1;
            if (e.frete_metodo === 'local') {
                atual.a_receber = Math.round((atual.a_receber + (e.frete_valor ?? 0)) * 100) / 100;
            }
            porEntregador.set(key, atual);
        }
        return {
            entregas,
            entregadores: [...porEntregador.values()].sort((a, b) => b.total - a.total),
        };
    }

    /**
     * Append one row to compra_status_evento. Takes a Prisma client OR a
     * transaction client (structural type) so callers can log inside the same
     * tx that mutates the order. `atorId` NULL = a system/webhook event.
     */
    private static async logEvento(
        db: { compraStatusEvento: { create: (args: any) => Promise<unknown> } },
        compraId: string, deStatus: string | null, paraStatus: string,
        acao: string, atorId: string | null, nota: string | null = null,
        imagemId: string | null = null, atorGrupoId: string | null = null,
    ): Promise<void> {
        await db.compraStatusEvento.create({
            data: { compra_id: compraId, de_status: deStatus, para_status: paraStatus, acao, ator_id: atorId, ator_grupo_id: atorGrupoId, nota, imagem_id: imagemId },
        });
    }

    /**
     * Update compra.status (the cache) and append the matching audit event in one
     * transaction. Reads the current status inside the tx so the event's
     * de_status is accurate. Used by the simple status transitions.
     */
    private static async transicionar(id: string, paraStatus: string, acao: string, atorId: string | null, nota: string | null = null, imagemId: string | null = null, atorGrupoId: string | null = null): Promise<void> {
        await prisma.$transaction(async (tx) => {
            const cur = await tx.compra.findUnique({ where: { id }, select: { status: true } });
            if (!cur) throw new NotFoundError('Pedido');
            // Estados terminais/disputa não aceitam os passos do workflow do
            // vendedor: marcarEntregue num pedido com devolução solicitada
            // apagaria a solicitação silenciosamente.
            const TRAVADOS = ['cancelado', 'reembolsado', 'devolucao_solicitada'];
            const ACOES_DE_DEVOLUCAO = ['solicitar_devolucao', 'aceitar_devolucao'];
            if (TRAVADOS.includes(cur.status) && !ACOES_DE_DEVOLUCAO.includes(acao)) {
                throw new ValidationError(`Pedido está "${cur.status}" — etapa não pode ser alterada`);
            }
            // Cada passo do vendedor só parte dos estados de onde faz sentido
            // (lido AQUI, dentro da transação). Sem esta tabela qualquer salto
            // era aceito: "separar" um pedido já entregue o tirava de
            // 'entregue' e abria o cancelamento de um pedido pago; "entregar"
            // de novo trocava quem recebe o repasse do frete; "entregar" um
            // pedido não pago o dava por entregue.
            const origens = CompraService.ORIGENS_DA_ETAPA[acao];
            if (origens && !origens.includes(cur.status)) {
                throw new ValidationError(`Pedido está "${cur.status}" — esta etapa não se aplica`);
            }
            await tx.compra.update({ where: { id }, data: { status: paraStatus } });
            await this.logEvento(tx, id, cur.status, paraStatus, acao, atorId, nota, imagemId, atorGrupoId);
        });
    }

    static async marcarSeparado(id: string, userId: string) {
        await this.assertSeller(id, userId);
        await this.transicionar(id, 'separado', 'separar', userId);
        const res = await this.getById(id, userId);
        await this.notifyBuyers(id, userId, 'pedido_separado', 'Pedido separado', 'Seu pedido foi separado pelo vendedor.');
        return res;
    }
    static async marcarConferido(id: string, userId: string, imagemId: string | null = null) {
        await this.assertSeller(id, userId);
        // Foto opcional da conferência: registro do estado da mercadoria antes
        // de sair para entrega (evidência contra fotos adulteradas por IA em
        // disputas). Precisa ser uma imagem do PRÓPRIO vendedor — anexar a
        // imagem de outra pessoa forjaria a autoria da evidência.
        if (imagemId != null) {
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
                throw new ValidationError('imagem_id inválido');
            }
            const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
            if (!img || img.deleted || img.uploaded_by !== userId) {
                throw new ValidationError('Imagem da conferência inválida — envie a foto pela sua conta e tente de novo');
            }
        }
        await this.transicionar(id, 'conferido', 'conferir', userId, null, imagemId);
        const res = await this.getById(id, userId);
        await this.notifyBuyers(id, userId, 'pedido_conferido', 'Pedido conferido', 'Seu pedido foi conferido e está pronto.');
        return res;
    }
    static async marcarEntregue(id: string, userId: string, rastreio: string | null = null, custoFrete: number | null = null, custoPagoPor: string | null = null) {
        // Código de rastreio (método correios, onde a baixa = postado).
        // Obrigatório no Correios (junto com o valor pago e o recibo — ver
        // abaixo); o formato é validado ANTES da transição: código inválido
        // não pode deixar o pedido marcado entregue com o erro voltando pro
        // cliente.
        const codigo = (rastreio ?? '').trim().toUpperCase();
        if (codigo && (codigo.length > 30 || !/^[A-Z0-9]+$/.test(codigo))) {
            throw new ValidationError('Código de rastreio inválido — use só letras e números (ex.: AA123456789BR)');
        }
        // Quanto o vendedor pagou no balcão dos Correios — alimenta o card de
        // Frete do Gastos. Mesma regra do rastreio: validado antes da
        // transição, gravado depois dela.
        let custo: number | null = null;
        if (custoFrete != null) {
            custo = Number(custoFrete);
            if (!Number.isFinite(custo) || custo < 0 || custo > 100_000) {
                throw new ValidationError('Valor pago nos Correios inválido');
            }
            custo = Math.round(custo * 100) / 100;
        }
        // Venda de GRUPO pelos Correios: quem pagou a postagem. 'membro' (do
        // próprio bolso) vira pendência de reembolso em Repasses do grupo;
        // 'grupo' (caixa do grupo) não gera nada. Validado antes da transição.
        const pagoPor = (custoPagoPor ?? '').trim().toLowerCase() || null;
        if (pagoPor && pagoPor !== 'grupo' && pagoPor !== 'membro') {
            throw new ValidationError("Quem pagou a postagem: informe 'grupo' ou 'membro'");
        }
        await this.assertPodeEntregar(id, userId);
        // Correios: a baixa é a POSTAGEM, e a postagem só fecha com a conta
        // completa — o código de rastreio (a resposta ao comprador para "cadê
        // meu pedido?"), o valor pago no balcão (agora ou já gravado) e o
        // recibo anexado ao pedido (POST /frete-comprovante/arquivo, antes
        // desta chamada). Sem os três, o Histórico ficaria com uma postagem
        // sem rastro nem prova do que saiu do caixa. Validado ANTES da
        // transição.
        const atual = await prisma.compra.findUnique({
            where: { id },
            select: {
                id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                frete_metodo: true, frete_rastreio: true, frete_custo_real: true, frete_custo_pago_por: true, frete_comprovante_imagem_id: true,
                vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true,
                nota_fiscal_chave: true, nota_fiscal_imagem_id: true,
            },
        });
        if (!atual) throw new NotFoundError('Pedido');
        await FiscalService.preencherSnapshotEmitente([atual]);
        // Nota fiscal: AVISO SEM TRAVA (2026-09-26). A obrigação segue o
        // perfil do emitente na venda, Correios, comprador CNPJ ou pedido do
        // comprador — mas a plataforma é intermediária: informa e registra que
        // informou, não bloqueia a baixa (a entrega/postagem já aconteceu no
        // mundo físico; travar só prendia o pedido). O evento
        // `entregue_sem_nota` é a evidência de diligência: a vendedora foi
        // avisada e seguiu; a nota continua anexável depois.
        const motivoNotaAusente = (() => {
            const motivo = FiscalService.motivoNota({
                vendedorPerfil: atual.vendedor_perfil_fiscal,
                freteMetodo: atual.frete_metodo,
                compradorCnpj: !!atual.comprador_documento && somenteDigitos(atual.comprador_documento).length === 14,
                solicitada: !!atual.nota_fiscal_solicitada_em,
            });
            return motivo && !atual.nota_fiscal_chave && !atual.nota_fiscal_imagem_id ? motivo : null;
        })();
        if (atual?.frete_metodo === 'correios') {
            if (!codigo && !atual.frete_rastreio) {
                throw new ValidationError('Informe o código de rastreio dos Correios para registrar a postagem');
            }
            if (custo == null && atual.frete_custo_real == null) {
                throw new ValidationError('Informe quanto você pagou nos Correios para registrar a postagem');
            }
            if (!atual.frete_comprovante_imagem_id) {
                throw new ValidationError('Anexe o comprovante dos Correios (recibo da postagem) para registrar a postagem');
            }
            // Só numa venda de grupo existe alguém a reembolsar: na venda
            // pessoal o frete entrou na conta de quem postou.
            if (atual.grupo_vendedor_id && !pagoPor && !atual.frete_custo_pago_por) {
                throw new ValidationError('Informe quem pagou a postagem: do seu bolso ou com dinheiro do grupo');
            }
        }
        await this.transicionar(id, 'entregue', 'entregar', userId);
        if (motivoNotaAusente) {
            await this.logEvento(prisma, id, 'entregue', 'entregue', 'entregue_sem_nota', userId, `aviso: ${motivoNotaAusente} — ${FiscalService.mensagemNota(motivoNotaAusente)}`);
        }
        // `pagoPor` só faz sentido numa venda de grupo pelos Correios — fora
        // disso é ignorado, para a coluna nunca dizer algo sobre um frete que
        // não existe.
        const gravarPagoPor = pagoPor && atual.grupo_vendedor_id && atual.frete_metodo === 'correios' ? pagoPor : null;
        if (codigo || custo != null || gravarPagoPor) {
            await prisma.compra.update({
                where: { id },
                data: {
                    ...(codigo ? { frete_rastreio: codigo } : {}),
                    ...(custo != null ? { frete_custo_real: custo } : {}),
                    ...(gravarPagoPor ? { frete_custo_pago_por: gravarPagoPor } : {}),
                },
            });
        }
        await this.estamparLiberacao(id);
        const res = await this.getById(id, userId);
        await this.notifyBuyers(id, userId, 'pedido_entregue', 'Pedido entregue', 'Seu pedido foi marcado como entregue.');
        return res;
    }

    // ── Nota fiscal do pedido ────────────────────────────────────────────────

    /**
     * Anexa a nota fiscal ao pedido: chave de acesso (44 dígitos) e/ou o
     * arquivo (PDF/foto no bucket privado). Quem pode: o mesmo gate de
     * marcarEntregue (seller party ou titular de `entregar` no grupo). A
     * chave é conferida offline — DV, UF = UF do emitente na venda, documento
     * do emitente = documento da venda (CNPJ 14 dígitos; CPF: 11 últimos —
     * TODO [contador] layout do emitente na NFP-e), modelo 55/65 (comprador
     * CNPJ exige 55), competência ≤ mês atual. Reenviar substitui. Evento
     * `anexar_nota` com de_status = para_status; comprador é notificado.
     */
    static async anexarNotaFiscal(compraId: string, userId: string, input: { chave?: string | null; imagemId?: string | null }) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, frete_metodo: true,
                vendedor_documento: true, vendedor_uf: true, comprador_documento: true,
                nota_fiscal_chave: true, nota_fiscal_imagem_id: true, nota_fiscal_modelo: true,
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para anexar a nota fiscal deste pedido');
        }
        if (['pending', 'cancelado', 'reembolsado'].includes(c.status)) {
            throw new ValidationError('A nota fiscal só pode ser anexada a um pedido pago');
        }
        const chaveRaw = (input.chave ?? '').trim();
        const imagemId = input.imagemId ?? null;
        if (!chaveRaw && !imagemId) throw new ValidationError('Informe a chave de acesso da nota ou anexe o arquivo');

        let chave: string | null = null;
        let modelo: string | null = null;
        if (chaveRaw) {
            const parsed = parseChaveNFe(chaveRaw);
            if (!parsed) throw new ValidationError('Chave de acesso inválida — são 44 dígitos (estão no DANFE/cupom e no PDF da nota)');
            if (!parsed.dvValido) throw new ValidationError('Chave de acesso inválida — dígito verificador não confere; confira os 44 dígitos');
            if (c.vendedor_uf && parsed.uf && parsed.uf !== c.vendedor_uf) {
                throw new ValidationError(`A chave é de uma nota emitida em ${parsed.uf}, mas o vendedor deste pedido é de ${c.vendedor_uf}`);
            }
            const docVenda = somenteDigitos(c.vendedor_documento);
            if (docVenda) {
                const emitenteOk = docVenda.length === 14
                    ? parsed.emitente === docVenda
                    // CPF (NFP-e): o campo do emitente tem 14 posições; compara os 11 últimos dígitos. TODO [contador] confirmar layout.
                    : parsed.emitente.slice(-11) === docVenda;
                if (!emitenteOk) throw new ValidationError('O emitente da chave não é o documento cadastrado do vendedor deste pedido');
            }
            if (parsed.modelo !== '55' && parsed.modelo !== '65') {
                throw new ValidationError('A chave precisa ser de NF-e (modelo 55) ou NFC-e (modelo 65)');
            }
            const compradorCnpj = !!c.comprador_documento && somenteDigitos(c.comprador_documento).length === 14;
            const exigido = FiscalService.modeloExigido(compradorCnpj);
            if (exigido && parsed.modelo !== exigido) {
                throw new ValidationError('Compra em nome de empresa exige NF-e (modelo 55) — NFC-e (65) é só para consumidor final');
            }
            // AAMM ≤ mês atual (nota do futuro é chave digitada errada).
            const agora = new Date();
            const atualAAMM = `${String(agora.getFullYear()).slice(2)}${String(agora.getMonth() + 1).padStart(2, '0')}`;
            if (parsed.anoMes > atualAAMM) throw new ValidationError('A competência (ano/mês) da chave está no futuro — confira os dígitos');
            chave = parsed.chave;
            modelo = parsed.modelo;
        }
        if (imagemId) {
            const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
            if (!img || img.deleted || img.uploaded_by !== userId) {
                throw new ValidationError('Arquivo inválido — envie a nota pela sua conta e tente de novo');
            }
        }
        const agora = new Date();
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id: compraId },
                data: {
                    ...(chave ? { nota_fiscal_chave: chave, nota_fiscal_modelo: modelo } : {}),
                    ...(imagemId ? { nota_fiscal_imagem_id: imagemId } : {}),
                    nota_fiscal_anexada_em: agora,
                    nota_fiscal_anexada_por: userId,
                },
            });
            await this.logEvento(tx, compraId, c.status, c.status, 'anexar_nota', userId, chave ? `chave ${chave}` : 'arquivo');
        });
        console.log(`[CompraService] Nota fiscal anexada: compra=${compraId} chave=${chave ?? '-'} imagem=${imagemId ?? '-'} por=${userId}`);
        await this.notifyBuyers(compraId, userId, 'nota_anexada', 'Nota fiscal anexada', 'O vendedor anexou a nota fiscal do seu pedido.');
        return this.getById(compraId, userId);
    }

    /**
     * Serve o arquivo da nota (bucket privado). Quem vê: comprador (ou membro
     * `compras/visualizar` do grupo comprador), seller party / quem vê a
     * entrega, e operador (`moderacao/gerenciar`).
     */
    static async getNotaFiscalArquivo(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true, nota_fiscal_imagem_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        const pode = (await this.podeAtuarComoComprador(c, userId, 'visualizar'))
            || (await this.podeVerEntrega(c, userId))
            || (await this.isOperador(userId));
        if (!pode) throw new ForbiddenError('Você não tem acesso a esta nota fiscal');
        if (!c.nota_fiscal_imagem_id) throw new NotFoundError('Nota fiscal');
        console.log(`[CompraService] Nota fiscal servida: compra=${compraId} imagem=${c.nota_fiscal_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.nota_fiscal_imagem_id);
    }

    /**
     * Comprador PEDE nota fiscal (direito dele) — só faz sentido para o
     * emitente dispensado (MEI; produtor com IE quando a dispensa estadual
     * está confirmada): a partir daqui a nota vira obrigatória antes de
     * 'entregue'. Idempotente; sem efeito com nota já anexada.
     */
    static async solicitarNotaFiscal(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_chave: true, nota_fiscal_imagem_id: true, nota_fiscal_solicitada_em: true },
        });
        if (c) await FiscalService.preencherSnapshotEmitente([c]);
        if (!c) throw new NotFoundError('Pedido');
        await this.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (c.nota_fiscal_solicitada_em) return this.getById(compraId, userId);
        if (c.nota_fiscal_chave || c.nota_fiscal_imagem_id) throw new ValidationError('Este pedido já tem nota fiscal anexada');
        if (!FiscalService.podeSolicitarNota(c.vendedor_perfil_fiscal)) {
            throw new ValidationError(
                c.vendedor_perfil_fiscal === 'nao_contribuinte'
                    ? 'Este vendedor não emite nota fiscal (venda informal, só CPF)'
                    : 'Este vendedor já é obrigado a emitir nota neste pedido — ela será anexada antes da entrega',
            );
        }
        if (!['pago', 'separado', 'conferido'].includes(c.status)) {
            throw new ValidationError('A nota só pode ser pedida em um pedido pago e ainda não entregue');
        }
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({ where: { id: compraId }, data: { nota_fiscal_solicitada_em: new Date() } });
            await this.logEvento(tx, compraId, c.status, c.status, 'solicitar_nota', userId, null, null, c.grupo_comprador_id);
        });
        await this.notifySellers(compraId, c.usuario_vendedor_id, userId, 'nota_solicitada', 'Comprador pediu nota fiscal', 'O comprador pediu a nota fiscal deste pedido — anexe a chave ou o arquivo ao pedido.');
        return this.getById(compraId, userId);
    }

    /** Operador da plataforma (grant moderacao/gerenciar). */
    private static async isOperador(userId: string): Promise<boolean> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a) return false;
        return AccessGrantService.userHasAccess(userId, f.id, a.id);
    }

    /**
     * Quem age como COMPRADOR de um pedido: a pessoa que comprou, ou — em
     * compra em nome de grupo — membro com `compras/<nivel>` no grupo
     * comprador (`visualizar` lê; `gerenciar` age).
     */
    private static async podeAtuarComoComprador(
        c: { usuario_comprador_id: string; grupo_comprador_id: string | null },
        userId: string,
        nivel: 'visualizar' | 'gerenciar',
    ): Promise<boolean> {
        if (c.usuario_comprador_id === userId && !c.grupo_comprador_id) return true;
        if (c.grupo_comprador_id) {
            if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_comprador_id, 'compras', nivel)) return true;
            // Quem clicou sempre pode LER a própria compra.
            if (nivel === 'visualizar' && c.usuario_comprador_id === userId) return true;
        }
        return false;
    }

    private static async assertPodeAtuarComoComprador(
        c: { usuario_comprador_id: string; grupo_comprador_id: string | null },
        userId: string,
        nivel: 'visualizar' | 'gerenciar',
    ): Promise<void> {
        if (!(await this.podeAtuarComoComprador(c, userId, nivel))) {
            throw new ForbiddenError(
                c.grupo_comprador_id
                    ? (nivel === 'gerenciar' ? 'Você não tem permissão para agir nas compras deste grupo' : 'Você não tem acesso às compras deste grupo')
                    : 'Apenas o comprador pode fazer isso',
            );
        }
    }

    /**
     * Notifica o lado COMPRADOR: a pessoa que comprou e, em compra em nome de
     * grupo, os membros com `compras/gerenciar` (dedupe).
     */
    private static async notifyBuyers(compraId: string, actorId: string, tipo: string, titulo: string, corpo: string): Promise<void> {
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { usuario_comprador_id: true, grupo_comprador_id: true } });
        if (!c) return;
        const alvos = new Set<string>([c.usuario_comprador_id]);
        if (c.grupo_comprador_id) {
            for (const id of await GrupoAuthService.usuariosComGrant(c.grupo_comprador_id, 'compras', 'gerenciar')) alvos.add(id);
        }
        // Compra em nome de grupo: o aviso é sobre a compra do grupo — rotula
        // todos os destinatários (inclusive quem clicou) com o grupo.
        for (const alvo of alvos) await this.notify(alvo, actorId, tipo, titulo, corpo, compraId, c.grupo_comprador_id ?? null);
    }

    /**
     * Linhas do CSV fiscal do operador (plano B.5): uma por pedido pago no
     * período — vendedor (perfil, documento), comprador (documento se CNPJ),
     * valores, datas, chave/modelo/arquivo da nota.
     */
    static async linhasCsvFiscal(de: Date, ate: Date) {
        return this.csvFiscalLinhas({ paid_at: { gte: de, lte: ate } });
    }

    /**
     * Mesmas colunas do CSV do operador, restritas às vendas de quem exporta:
     * sob a lente, as vendas do grupo; fora dela, as pessoais (mesma partição
     * de listSales/entregas, para o arquivo bater com a tela "Vendas feitas").
     * Pedido pago no período — é o que o contador precisa.
     */
    static async linhasCsvVendas(userId: string, grupoId: string | null, de: Date, ate: Date) {
        const partition = await this.entregasPartition(userId, grupoId);
        return this.csvFiscalLinhas({ ...partition, paid_at: { gte: de, lte: ate } });
    }

    private static async csvFiscalLinhas(where: Record<string, unknown>) {
        const rows = await prisma.compra.findMany({
            where,
            orderBy: { paid_at: 'asc' },
            select: {
                id: true, status: true, paid_at: true, total_amount: true, frete_metodo: true, frete_valor: true,
                usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true,
                vendedor_perfil_fiscal: true, vendedor_documento: true, vendedor_uf: true,
                comprador_documento: true, comprador_razao_social: true,
                nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_imagem_id: true, nota_fiscal_anexada_em: true, nota_fiscal_solicitada_em: true,
                eventos: { where: { para_status: 'entregue', acao: 'entregar' }, orderBy: { criado_em: 'desc' as const }, take: 1, select: { criado_em: true } },
            },
        });
        const [perfis, grupos] = await Promise.all([
            fetchUserProfiles(rows.flatMap((r) => [r.usuario_vendedor_id, r.usuario_comprador_id])),
            fetchGrupoRefs(rows.flatMap((r) => [r.grupo_vendedor_id, r.grupo_comprador_id])),
        ]);
        const doc = (d: string | null) => { const x = somenteDigitos(d); return x.length === 14 ? formatarCnpj(x) : x; };
        return rows.map((r) => ({
            pedido_id: r.id,
            status: r.status,
            pago_em: r.paid_at?.toISOString() ?? '',
            entregue_em: r.eventos[0]?.criado_em?.toISOString() ?? '',
            vendedor: r.grupo_vendedor_id ? (grupos.get(r.grupo_vendedor_id)?.nome ?? '') : (perfis.get(r.usuario_vendedor_id ?? '')?.nome ?? ''),
            vendedor_tipo: r.grupo_vendedor_id ? 'grupo' : 'pessoa',
            vendedor_perfil_fiscal: r.vendedor_perfil_fiscal ?? '',
            vendedor_documento: doc(r.vendedor_documento),
            vendedor_uf: r.vendedor_uf ?? '',
            comprador: r.grupo_comprador_id ? (r.comprador_razao_social ?? grupos.get(r.grupo_comprador_id)?.nome ?? '') : (perfis.get(r.usuario_comprador_id)?.nome ?? ''),
            comprador_tipo: r.grupo_comprador_id ? 'grupo' : 'pessoa',
            comprador_documento: doc(r.comprador_documento),
            total: decToNum(r.total_amount) ?? 0,
            frete_metodo: r.frete_metodo ?? '',
            frete_valor: decToNum(r.frete_valor) ?? 0,
            nota_chave: r.nota_fiscal_chave ?? '',
            nota_modelo: r.nota_fiscal_modelo ?? '',
            nota_arquivo: r.nota_fiscal_imagem_id ? 'sim' : 'nao',
            nota_anexada_em: r.nota_fiscal_anexada_em?.toISOString() ?? '',
            nota_solicitada_em: r.nota_fiscal_solicitada_em?.toISOString() ?? '',
        }));
    }

    /**
     * Anexa o recibo da postagem nos Correios ao pedido (método correios).
     * Quem pode: quem pode dar a baixa deste pedido (seller party ou titular
     * de `entrega_correios / entregar` no grupo) — o mesmo gate de
     * marcarEntregue, porque o comprovante nasce no mesmo gesto (o valor pago
     * no balcão). Aceito antes E depois da baixa: quem esqueceu de anexar na
     * hora acrescenta pelo Histórico de entregas. Um por pedido — reenviar
     * substitui o ponteiro (o arquivo anterior fica órfão no bucket privado).
     * A imagem tem que ser upload do PRÓPRIO usuário (mesma regra da foto de
     * conferência): anexar o arquivo de outra pessoa forjaria a autoria.
     */
    /**
     * Desfaz uma confirmação MANUAL de pagamento (vendedor marcou "recebi" por
     * engano): pedido volta a 'pending', cobrança a 'pending', unidades de
     * 'vendido' para 'reservado'. Tudo numa transação, com evento 'reverter'.
     */
    private static async desfazerPagamentoManual(id: string, userId: string): Promise<void> {
        await prisma.$transaction(async (tx) => {
            const pag = await tx.pagamentoPix.findUnique({
                where: { compra_id: id },
                select: { id: true, pix_status: true, last_webhook_type: true },
            });
            if (!pag || pag.pix_status !== 'paid') throw new ValidationError('Este pedido não tem pagamento confirmado');
            if (pag.last_webhook_type !== 'manual') {
                throw new ValidationError('Este pagamento foi confirmado pelo banco e não pode ser desfeito por aqui');
            }
            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: { pix_status: 'pending', paid_at: null, last_webhook_type: 'manual_desfeito', last_webhook_at: new Date() },
            });
            await tx.compra.update({ where: { id }, data: { status: 'pending', paid_at: null } });
            await this.logEvento(tx, id, 'pago', 'pending', 'reverter', userId);
            const itens = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
            for (const item of itens) {
                await transitionCompraProdutoUnits(tx, item.id, ['vendido'], 'reservado');
            }
        });
    }

    /**
     * Comprovante do REEMBOLSO (transferência feita por fora, modo manual):
     * anexado por quem vende, num pedido já 'reembolsado'. Reenviar substitui
     * e zera a confirmação do comprador. Avisa o comprador (sino + push) para
     * ele conferir e confirmar.
     */
    static async anexarComprovanteReembolso(compraId: string, userId: string, imagemId: string, e2eId: string | null = null) {
        await this.validarImagemComprovante(imagemId, userId);
        const e2e = await this.normalizarE2eReembolso(e2eId, compraId);
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_vendedor_id: true, status: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode anexar o comprovante do reembolso');
        }
        // Cancelado entra: no Pix manual o comprador pode ter pago antes do
        // cancelamento, e a devolução precisa de prova do mesmo jeito.
        if (!['reembolsado', 'cancelado'].includes(c.status)) {
            throw new ValidationError('O comprovante do reembolso só se aplica a pedidos reembolsados ou cancelados');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { mime_type: true } });
        const agora = new Date();
        let linhaId = '';
        await prisma.$transaction(async (tx) => {
            // Histórico append-only: o anterior fica (errou o arquivo? o certo
            // entra ao lado, e os dois lados veem a história inteira).
            const linha = await tx.compraReembolsoComprovante.create({
                data: { compra_id: compraId, imagem_id: imagemId, enviado_em: agora, enviado_por: userId, e2e_id: e2e },
                select: { id: true },
            });
            linhaId = linha.id;
            await tx.compra.update({
                where: { id: compraId },
                // Ponteiro para o mais recente. Novo comprovante = nova rodada:
                // zera confirmação E contestação (a contestação anterior fica
                // no histórico de eventos).
                data: {
                    reembolso_comprovante_imagem_id: imagemId, reembolso_comprovante_em: agora, reembolso_e2e_id: e2e,
                    reembolso_confirmado_em: null, reembolso_contestado_em: null, reembolso_contestado_nota: null, reembolso_encerrado_auto: false,
                },
            });
        });
        console.log(`[CompraService] Comprovante de reembolso anexado: compra=${compraId} imagem=${imagemId} por=${userId}`);
        await this.notifyBuyers(
            compraId, userId, 'reembolso_comprovante', 'Comprovante do reembolso',
            'O vendedor anexou o comprovante do seu reembolso. Confira no pedido e confirme quando o dinheiro cair na sua conta.',
        );
        return {
            id: linhaId,
            imagem_url: `/auth/compras/${compraId}/reembolso-comprovantes/${imagemId}/arquivo`,
            enviado_em: agora,
            is_pdf: (img?.mime_type ?? '').toLowerCase() === 'application/pdf',
            e2e_id: e2e,
        };
    }

    /** Serve UM comprovante do histórico do reembolso — comprador ou parte
     *  vendedora. O imagemId tem que pertencer ao histórico DESTA compra. */
    static async getComprovanteReembolsoArquivoPorImagem(compraId: string, imagemId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true,
                reembolso_comprovante_imagem_id: true,
                reembolso_comprovantes: { select: { imagem_id: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Você não tem acesso a este comprovante');
        }
        const ids = new Set(c.reembolso_comprovantes.map((r) => r.imagem_id));
        if (c.reembolso_comprovante_imagem_id) ids.add(c.reembolso_comprovante_imagem_id);
        if (!ids.has(imagemId)) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante de reembolso servido: compra=${compraId} imagem=${imagemId} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(imagemId);
    }

    /** Serve o comprovante do reembolso — comprador ou parte vendedora. */
    static async getComprovanteReembolsoArquivo(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, reembolso_comprovante_imagem_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Você não tem acesso a este comprovante');
        }
        if (!c.reembolso_comprovante_imagem_id) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante de reembolso servido: compra=${compraId} imagem=${c.reembolso_comprovante_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.reembolso_comprovante_imagem_id);
    }

    /** Comprador confirma que o reembolso caiu na conta. Avisa o vendedor. */
    static async confirmarReembolsoRecebido(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, status: true, reembolso_comprovante_imagem_id: true, reembolso_confirmado_em: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        await this.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (!['reembolsado', 'cancelado'].includes(c.status)) throw new ValidationError('Este pedido não foi reembolsado');
        if (!c.reembolso_comprovante_imagem_id) throw new ValidationError('Aguarde o vendedor anexar o comprovante do reembolso');
        if (c.reembolso_confirmado_em) throw new ValidationError('Reembolso já confirmado');
        // Confirmar depois de contestar é permitido e encerra a disputa — a
        // contestação fica só no histórico de eventos.
        await prisma.compra.update({
            where: { id: compraId },
            data: { reembolso_confirmado_em: new Date(), reembolso_contestado_em: null, reembolso_contestado_nota: null },
        });
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            'reembolso_confirmado', 'Reembolso confirmado', 'O comprador confirmou que recebeu o reembolso.',
        );
        return this.getById(compraId, userId);
    }

    /**
     * Comprador contesta o reembolso ("não recebi"). Flag SOBRE 'reembolsado'
     * — o status não muda, estoque/repasse/finanças não se movem; igual ao
     * `nao_entregue` sobre 'entregue'. A plataforma não arbitra: registra,
     * avisa a parte vendedora (o grupo enxerga pelo card de Vendas) e trava
     * o encerramento automático até o vendedor reenviar comprovante (nova
     * rodada) ou o comprador confirmar. Silêncio nunca vira contestação.
     */
    static async contestarReembolso(compraId: string, userId: string, nota: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, status: true, reembolso_comprovante_imagem_id: true, reembolso_confirmado_em: true, reembolso_contestado_em: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        await this.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (!['reembolsado', 'cancelado'].includes(c.status)) throw new ValidationError('Este pedido não foi reembolsado');
        if (!c.reembolso_comprovante_imagem_id) throw new ValidationError('Aguarde o vendedor anexar o comprovante do reembolso');
        if (c.reembolso_confirmado_em) throw new ValidationError('Reembolso já confirmado');
        if (c.reembolso_contestado_em) throw new ValidationError('Reembolso já contestado — aguarde o vendedor reenviar o comprovante');
        const notaLimpa = nota?.trim() || null;
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id: compraId },
                data: { reembolso_contestado_em: new Date(), reembolso_contestado_nota: notaLimpa },
            });
            await tx.compraStatusEvento.create({
                data: { compra_id: compraId, de_status: c.status, para_status: c.status, acao: 'contestar_reembolso', ator_id: userId, ator_grupo_id: c.grupo_comprador_id, nota: notaLimpa },
            });
        });
        console.log(`[CompraService] Reembolso contestado: compra=${compraId} por=${userId}`);
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            'reembolso_contestado', 'Reembolso contestado', 'O comprador informou que o reembolso não caiu na conta. Confira a transferência e reenvie o comprovante.',
        );
        return this.getById(compraId, userId);
    }

    /**
     * Encerramento AUTOMÁTICO de reembolsos silenciosos: comprovante anexado
     * há mais de N dias, sem confirmação e sem contestação → vale como
     * confirmado. Silêncio do comprador nunca prejudica o vendedor; só a
     * contestação ativa segura o ciclo aberto. Chamado pelo relógio em
     * reembolsoEncerramentoService; falha num pedido não derruba a rodada.
     */
    static async encerrarReembolsosSilenciosos(): Promise<{ encerrados: number }> {
        const dias = Number(process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS ?? 7);
        if (!Number.isFinite(dias) || dias <= 0) return { encerrados: 0 };
        const corte = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
        const pendentes = await prisma.compra.findMany({
            where: {
                status: { in: ['reembolsado', 'cancelado'] },
                reembolso_comprovante_imagem_id: { not: null },
                reembolso_comprovante_em: { lt: corte },
                reembolso_confirmado_em: null,
                reembolso_contestado_em: null,
            },
            select: { id: true, status: true, usuario_vendedor_id: true, usuario_comprador_id: true },
        });
        let encerrados = 0;
        for (const c of pendentes) {
            try {
                await prisma.$transaction(async (tx) => {
                    await tx.compra.update({
                        where: { id: c.id },
                        data: { reembolso_confirmado_em: new Date(), reembolso_encerrado_auto: true },
                    });
                    await tx.compraStatusEvento.create({
                        data: {
                            compra_id: c.id, de_status: c.status, para_status: c.status, acao: 'encerrar_reembolso', ator_id: null,
                            nota: `Encerrado automaticamente: comprador não contestou em ${dias} dia(s).`,
                        },
                    });
                });
                // Mesmo evento da confirmação manual — fecha o ciclo em Vendas
                // sem modal novo. `createdBy` precisa de usuário real: o
                // comprador, em nome de quem o sistema age.
                await this.notifySellers(
                    c.id, c.usuario_vendedor_id, c.usuario_comprador_id,
                    'reembolso_confirmado', 'Reembolso encerrado', `O comprador não contestou o reembolso em ${dias} dia(s) — considerado recebido.`,
                );
                encerrados++;
            } catch (e) {
                console.error(`encerrarReembolsosSilenciosos: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { encerrados };
    }

    static async anexarComprovanteFrete(compraId: string, userId: string, imagemId: string) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
            throw new ValidationError('imagem_id inválido');
        }
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para anexar o comprovante desta postagem');
        }
        if (c.frete_metodo !== 'correios') {
            throw new ValidationError('O comprovante da postagem só se aplica a pedidos enviados pelos Correios');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true, mime_type: true } });
        if (!img || img.deleted || img.uploaded_by !== userId) {
            throw new ValidationError('Comprovante inválido — envie o arquivo pela sua conta e tente de novo');
        }
        const agora = new Date();
        await prisma.compra.update({
            where: { id: compraId },
            data: { frete_comprovante_imagem_id: imagemId, frete_comprovante_em: agora },
        });
        console.log(`[CompraService] Comprovante de postagem anexado: compra=${compraId} imagem=${imagemId} por=${userId}`);
        return {
            imagem_url: `/auth/compras/${compraId}/frete-comprovante/arquivo`,
            enviado_em: agora,
            is_pdf: (img.mime_type ?? '').toLowerCase() === 'application/pdf',
        };
    }

    /**
     * Serve o recibo da postagem (imagem ou PDF) — objeto do bucket privado,
     * sem URL pública. Quem vê: quem vê a entrega no Histórico (quem pode dar
     * baixa neste pedido, ou quem tem `gerenciar` em algum tipo de entrega do
     * grupo vendedor), a parte vendedora e, desde 2026-10-12, o comprador —
     * o recibo aparece no card de Minhas Compras (é a prova de que o pedido
     * foi postado, a resposta para "cadê meu pedido?").
     */
    static async getComprovanteFreteArquivo(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, frete_metodo: true, frete_comprovante_imagem_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (
            !(await this.podeVerEntrega(c, userId))
            && !(await this.podeAtuarComoComprador(c, userId, 'visualizar'))
            && !(await this.isSellerParty(c, userId))
        ) {
            throw new ForbiddenError('Você não tem acesso a este comprovante');
        }
        if (!c.frete_comprovante_imagem_id) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante de postagem servido: compra=${compraId} imagem=${c.frete_comprovante_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.frete_comprovante_imagem_id);
    }

    /**
     * Estampa `liberacao_prevista` na confirmação de entrega — o gatilho do
     * repasse ao vendedor/grupo:
     *
     *   • pedido só com itens PERECÍVEIS (produto_venda.perecivel em todos)
     *     → libera imediatamente: o direito de arrependimento do CDC art. 49
     *     não alcança perecíveis;
     *   • QUALQUER item não perecível no pedido → entrega + 7 dias corridos
     *     (a janela de arrependimento conta do RECEBIMENTO do produto, não do
     *     pagamento — por isso o relógio só começa aqui).
     *
     * Um reembolso dentro da janela simplesmente tira a compra da fila de
     * repasses (o RepasseService filtra por status) — o dinheiro nunca saiu.
     */
    private static async estamparLiberacao(compraId: string): Promise<void> {
        const itens = await prisma.compraProduto.findMany({
            where: { compra_id: compraId },
            select: { post_id: true },
        });
        const produtos = await prisma.produtoVenda.findMany({
            where: { id: { in: itens.map((i) => i.post_id) } },
            select: { perecivel: true },
        });
        const temNaoPerecivel = produtos.some((p) => !p.perecivel);
        const base = new Date();
        const liberacao = temNaoPerecivel
            ? new Date(base.getTime() + 7 * 24 * 60 * 60 * 1000)
            : base;
        await prisma.compra.update({ where: { id: compraId }, data: { liberacao_prevista: liberacao } });
    }

    /**
     * Undo the last seller workflow step (entregue→conferido→separado→pago) so a
     * seller can correct a mis-tick. `pago` is the floor — it's owned by the PIX
     * webhook and never reverted here. The undo is recorded as a `reverter` event
     * (not a column wipe), so the audit timeline keeps the full history.
     * Buyer-reported `nao_entregue` flags are left untouched: reverting a
     * delivery mark shouldn't erase what the buyer reported.
     */
    static async reverterStatus(id: string, userId: string) {
        await this.assertSeller(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: { status: true } });
        if (!c) throw new NotFoundError('Pedido');
        // 'entregue' NÃO se desfaz: a entrega é o gatilho do repasse e do
        // relógio do arrependimento — voltar atrás reabriria dinheiro já em
        // movimento. Erro na entrega vira disputa (não recebi / devolução).
        // 'pago' só se desfaz quando a baixa foi MANUAL (o vendedor confirmou
        // por engano); pago por webhook pertence ao PSP.
        const PREV: Record<string, string> = { pago: 'pending', separado: 'pago', conferido: 'separado' };
        const prev = PREV[c.status];
        if (!prev) {
            throw new ValidationError(c.status === 'entregue'
                ? 'A entrega não pode ser desfeita — se houve erro, trate pela devolução ou pelo "não recebi" do comprador'
                : 'Esta etapa não pode ser desfeita');
        }
        if (c.status === 'pago') {
            await this.desfazerPagamentoManual(id, userId);
        } else {
            await this.transicionar(id, prev, 'reverter', userId);
        }
        const res = await this.getById(id, userId);
        // O comprador já foi avisado da etapa que acabou de ser desfeita —
        // sem este aviso ele ficaria com a informação errada.
        const ROTULO: Record<string, string> = { pago: 'pagamento confirmado', separado: 'separado', conferido: 'conferido' };
        await this.notifyBuyers(
            id, userId, 'pedido_revertido', 'Etapa do pedido desfeita',
            `O vendedor desfez a última etapa — seu pedido voltou para "${ROTULO[prev] ?? prev}".`,
        );
        return res;
    }

    /**
     * Cancel an unpaid order. Releases the reserved units back to disponivel
     * so other buyers can claim them immediately.
     */
    static async cancelar(id: string, userId: string, motivo: CancelamentoMotivo | null = null, nota: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, status: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (
            !(await this.podeAtuarComoComprador(c, userId, 'gerenciar')) &&
            !(await this.isSellerParty({ id, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id }, userId))
        ) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        if (['pago', 'paid', 'entregue', 'cancelado', 'reembolsado', 'devolucao_solicitada'].includes(c.status)) {
            throw new ValidationError('Pedido não pode mais ser cancelado');
        }
        // A regra de verdade é o DINHEIRO, não o rótulo da etapa: pedido com
        // pagamento confirmado nunca é cancelado (sai por reembolso/devolução).
        // A lista acima deixava passar 'separado'/'conferido' — o vendedor
        // recebia o Pix, marcava "separado" e cancelava, e o comprador ficava
        // sem reembolso, sem devolução e sem "não recebi".
        const pagamento = await prisma.pagamentoPix.findUnique({ where: { compra_id: id }, select: { pix_status: true } });
        if (pagamento?.pix_status === 'paid') {
            throw new ValidationError('Pedido com pagamento confirmado não pode ser cancelado — use o reembolso');
        }
        if (motivo === 'outro' && !nota?.trim()) throw new ValidationError('Explique o motivo do cancelamento');
        // Lado comprador = dono pessoal OU gestor de compras do grupo comprador.
        const ladoComprador = await this.podeAtuarComoComprador(c, userId, 'gerenciar');
        const quem = ladoComprador ? 'comprador' : 'vendedor';
        await this.executarCancelamento(id, c.status, userId, motivo, nota, quem, ladoComprador ? c.grupo_comprador_id : null);
        return this.getById(id, userId);
    }

    /**
     * Núcleo do cancelamento — compartilhado por `cancelar` (gesto humano) e
     * pelo encerramento automático de comprovante recusado (atorId NULL =
     * sistema). O motivo vai no evento (nota legível) e no corpo da
     * notificação: o "Pedido cancelado" seco acabou (D37).
     */
    private static async executarCancelamento(
        id: string, statusAtual: string, atorId: string | null,
        motivo: CancelamentoMotivo | null, nota: string | null, quem: 'comprador' | 'vendedor' | 'sistema',
        atorGrupoId: string | null = null,
    ) {
        const notaLimpa = nota?.trim() || null;
        const rotulo = motivo ? CANCELAMENTO_ROTULO[motivo] : null;
        const notaEvento = [rotulo, notaLimpa].filter(Boolean).join(' — ') || null;
        const c = await prisma.compra.findUnique({ where: { id }, select: { usuario_comprador_id: true, usuario_vendedor_id: true, grupo_comprador_id: true } });
        if (!c) throw new NotFoundError('Pedido');
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({ where: { id }, data: { status: 'cancelado' } });
            await tx.compraStatusEvento.create({
                data: { compra_id: id, de_status: statusAtual, para_status: 'cancelado', acao: 'cancelar', ator_id: atorId, ator_grupo_id: atorGrupoId, nota: notaEvento },
            });
            const itens = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
            for (const it of itens) {
                await transitionCompraProdutoUnits(tx, it.id, ['reservado'], 'disponivel');
            }
        });
        const porque = rotulo ? ` Motivo: ${rotulo.toLowerCase()}${notaLimpa ? ` (${notaLimpa})` : ''}.` : '';
        if (quem === 'comprador') {
            await this.notifySellers(id, c.usuario_vendedor_id, atorId ?? c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `O comprador cancelou o pedido.${porque}`);
        } else if (quem === 'vendedor') {
            await this.notifyBuyers(id, atorId ?? c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `O vendedor cancelou o pedido.${porque}`);
        } else {
            // Sistema: avisa os dois lados. O comprador recebe com createdBy
            // NULL (emitir em nome dele mesmo seria suprimido como auto-aviso);
            // os vendedores, em nome do comprador, como no encerramento do
            // reembolso.
            await NotificacaoService.emit({
                usuarioId: c.usuario_comprador_id, tipo: 'pedido_cancelado', titulo: 'Pedido cancelado',
                corpo: `Pedido cancelado automaticamente.${porque} Se ainda quiser, faça um pedido novo.`,
                refTipo: 'compra', refId: id, createdBy: null, grupoId: c.grupo_comprador_id ?? null,
            });
            await this.notifySellers(id, c.usuario_vendedor_id, c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `Pedido cancelado automaticamente.${porque}`);
        }
    }

    /**
     * Vendedor marca um comprovante do comprador como "não confere" (D37):
     * não achou no extrato, valor/favorecido diferente, ilegível. Só seller
     * party, só modo manual, só enquanto o pedido aguarda pagamento (se já
     * deu baixa, o caminho é desfazer a baixa). O pedido NÃO muda de status —
     * a recusa é sobre o comprovante, que fica no histórico marcado; o
     * comprador é avisado e reenvia (linha nova). Espelho de
     * GrupoRepasseService.rejeitarComprovante. Ver docs/COMPROVANTE_PIX_RECUSA.md.
     */
    static async recusarComprovantePix(
        compraId: string, comprovanteId: string, userId: string, motivo: RecusaMotivo, nota: string | null = null,
        opts: { denunciar?: boolean; bloquear?: boolean } = {},
    ) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, status: true,
                pagamento: { select: { id: true, split_mode: true, pix_status: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty({ id: compraId, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id }, userId))) {
            throw new ForbiddenError('Só quem vende pode recusar um comprovante');
        }
        if (c.pagamento?.split_mode !== 'manual') throw new ValidationError('Este pedido não usa pagamento manual');
        if (c.status !== 'pending' || c.pagamento.pix_status === 'paid') {
            throw new ValidationError('O pedido já teve a baixa — para voltar atrás, desfaça a confirmação do pagamento');
        }
        if (!RECUSA_MOTIVOS.includes(motivo)) throw new ValidationError('Motivo inválido');
        const notaLimpa = nota?.trim() || null;
        if (motivo === 'outro' && !notaLimpa) throw new ValidationError('Explique o que não confere');
        const comp = await prisma.pagamentoPixComprovante.findFirst({
            where: { id: comprovanteId, pagamento_pix_id: c.pagamento.id },
            select: { id: true, rejeitado_em: true },
        });
        if (!comp) throw new NotFoundError('Comprovante');
        if (comp.rejeitado_em) throw new ValidationError('Este comprovante já foi recusado');

        const rotulo = RECUSA_ROTULO[motivo];
        await prisma.$transaction(async (tx) => {
            await tx.pagamentoPixComprovante.update({
                where: { id: comp.id },
                data: { rejeitado_em: new Date(), rejeitado_por: userId, motivo, nota: notaLimpa },
            });
            await tx.compraStatusEvento.create({
                data: {
                    compra_id: compraId, de_status: 'pending', para_status: 'pending', acao: 'recusar_comprovante', ator_id: userId,
                    nota: [rotulo, notaLimpa].filter(Boolean).join(' — '),
                },
            });
        });
        console.log(`[CompraService] Comprovante recusado: compra=${compraId} comprovante=${comp.id} por=${userId} motivo=${motivo}`);

        // ── D56: o que a recusa dispara além de marcar o comprovante ─────────
        const lado: LadoVendedor = { usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id };
        const comprador = c.usuario_comprador_id;
        let pedidoCancelado = false;

        // (a) Bloqueio pelo vendedor: quem olhou o extrato tem o fato, não o
        //     indício — age na hora. Bloqueia o par, cancela TODOS os pedidos
        //     pendentes dele com este lado (este incluso; unidades voltam) e
        //     abre a denúncia. Nunca alcança pedido pago (só `pending`).
        if (opts.bloquear) {
            await CompraBloqueioService.bloquear({ compradorId: comprador, lado, criadoPor: userId, compraId, motivo: `Comprovante não confere — ${rotulo}` });
            const nome = await CompraBloqueioService.nomeDoLado(lado);
            const n = await this.cancelarPendentesDoComprador(comprador, `${nome} não aceita mais pedidos seus.`, 'vendedor', { lado, atorId: userId });
            pedidoCancelado = n > 0;
            console.log(`[CompraService] Comprador bloqueado pelo vendedor: comprador=${comprador} por=${userId} cancelados=${n}`);
        }
        // (b) Denúncia ligada ao pedido — a moderação abre pedido e
        //     comprovantes direto da fila. Bloquear implica denunciar. Um
        //     vendedor só denuncia o mesmo comprador uma vez (índice único):
        //     a segunda vez é silenciosa.
        if (opts.denunciar || opts.bloquear) {
            try {
                await DenunciaService.file(userId, 'usuario', comprador, {
                    motivo: 'golpe',
                    detalhe: `[Pedido ${compraId.slice(0, 8)}] Comprovante de Pix não confere: ${rotulo.toLowerCase()}${notaLimpa ? ` — ${notaLimpa}` : ''}.${opts.bloquear ? ' Comprador bloqueado pelo vendedor.' : ''}`,
                    compraId,
                });
            } catch (e) {
                if (!(e instanceof ValidationError)) throw e;
            }
        }
        // (c) Terceira recusa cancela: sem isto o reenvio zerava o relógio das
        //     48h (encerrarPedidosComComprovanteRecusado) e uma conta só
        //     mantinha o estoque preso para sempre, alternando recusa e reenvio.
        //     Env MARKETPLACE_MAX_RECUSAS_COMPROVANTE (padrão 3; ≤ 0 desliga).
        const maxRecusas = Number(process.env.MARKETPLACE_MAX_RECUSAS_COMPROVANTE ?? 3);
        if (!pedidoCancelado && Number.isFinite(maxRecusas) && maxRecusas > 0) {
            const recusas = await prisma.pagamentoPixComprovante.count({ where: { pagamento_pix_id: c.pagamento.id, rejeitado_em: { not: null } } });
            if (recusas >= maxRecusas) {
                await this.executarCancelamento(compraId, 'pending', null, 'comprovante_nao_conferido', `${recusas} comprovantes recusados pelo vendedor.`, 'sistema');
                pedidoCancelado = true;
            }
        }
        // (d) Quarentena automática (2+ vendedores distintos na janela).
        await this.avaliarQuarentenaAutomatica(comprador);

        // Tom: motivo objetivo, sem acusação — a maioria das recusas honestas
        // é chave errada ou valor trocado. Nunca "falso". Com o pedido já
        // cancelado acima o aviso de cancelamento (com motivo) basta.
        if (!pedidoCancelado) {
            await this.notifyBuyers(
                compraId, userId, 'comprovante_recusado', 'Comprovante não confere',
                `O vendedor não encontrou esse pagamento no extrato (${rotulo.toLowerCase()}${notaLimpa ? `: ${notaLimpa}` : ''}). Confira os dados do Pix e envie um comprovante novo.`,
            );
        }
        return this.getById(compraId, userId);
    }

    /**
     * Encerramento AUTOMÁTICO do estoque refém (D37): pedido pending, modo
     * manual, cujo comprovante MAIS RECENTE foi recusado há mais de N horas
     * sem nenhum comprovante posterior → cancela (ator = sistema), libera as
     * unidades reservadas, avisa os dois lados com o motivo. Pedido sem
     * comprovante nenhum fica com a expiração da cobrança, não com isto.
     * Chamado pelo relógio em comprovanteRecusadoService.
     */
    static async encerrarPedidosComComprovanteRecusado(): Promise<{ encerrados: number }> {
        const horas = Number(process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS ?? 48);
        if (!Number.isFinite(horas) || horas <= 0) return { encerrados: 0 };
        const corte = new Date(Date.now() - horas * 60 * 60 * 1000);
        const candidatos = await prisma.compra.findMany({
            where: {
                status: 'pending',
                pagamento: { is: { split_mode: 'manual', pix_status: 'pending', comprovantes: { some: { rejeitado_em: { lt: corte } } } } },
            },
            select: {
                id: true, status: true,
                pagamento: { select: { comprovantes: { select: { rejeitado_em: true }, orderBy: { enviado_em: 'desc' as const }, take: 1 } } },
            },
        });
        let encerrados = 0;
        for (const c of candidatos) {
            const ultimo = c.pagamento?.comprovantes[0];
            if (!ultimo?.rejeitado_em || ultimo.rejeitado_em >= corte) continue;
            try {
                await this.executarCancelamento(
                    c.id, c.status, null, 'comprovante_nao_conferido',
                    `Sem comprovante novo em ${horas}h após a recusa.`, 'sistema',
                );
                encerrados++;
            } catch (e) {
                console.error(`encerrarPedidosComComprovanteRecusado: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { encerrados };
    }

    static async reportarNaoEntregue(compraId: string, itemId: string, userId: string, note: string | null) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, status: true },
        });
        if (!compra) throw new NotFoundError('Pedido');
        await this.assertPodeAtuarComoComprador(compra, userId, 'gerenciar');
        if (compra.status !== 'entregue') throw new ValidationError('Só é possível reportar após a entrega');

        const item = await prisma.compraProduto.findFirst({
            where: { id: itemId, compra_id: compraId },
            select: { id: true },
        });
        if (!item) throw new NotFoundError('Item do pedido');

        await prisma.compraProduto.update({
            where: { id: item.id },
            data: {
                nao_entregue: true,
                nao_entregue_informado_por: userId,
                nao_entregue_informado_at: new Date(),
                nao_entregue_note: note?.trim() || null,
            },
        });
        await this.notifySellers(compraId, compra.usuario_vendedor_id, userId, 'pedido_nao_entregue', 'Item não recebido', 'O comprador reportou um item como não entregue.');
        return this.getById(compraId, userId);
    }

    /**
     * Refund a paid order. Flips the order to 'reembolsado', the PIX to
     * 'refunded', and marks every owned produto_unidade as 'devolvido'. The
     * units are NOT re-added to disponivel — a devolvido unit is consumed
     * stock; the seller can call ProdutoVendaService.addUnits if they want
     * to re-list it.
     */
    static async refund(compraId: string, userId: string, imagemId: string | null = null, e2eId: string | null = null) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                pagamento: { select: { end_to_end_id: true, split_mode: true } },
            },
        });
        if (!compra) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty(compra, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode reembolsar');
        }
        // O dinheiro volta por uma transferência feita POR FORA — e o pedido
        // só vira 'reembolsado' (estoque devolvido, comprador avisado) com a
        // prova dessa transferência em mãos. Antes o status mudava no toque e
        // o comprovante era opcional depois: um toque acidental já avisava o
        // comprador de um reembolso que não existia.
        if (!imagemId) {
            throw new ValidationError('Anexe o comprovante da transferência do reembolso para confirmar');
        }
        if (imagemId) await this.validarImagemComprovante(imagemId, userId);
        const e2e = imagemId ? await this.normalizarE2eReembolso(e2eId, compraId) : null;
        return this.executarReembolso(
            compraId, userId,
            imagemId
                ? 'Seu pagamento foi reembolsado pelo vendedor. O comprovante da devolução está no pedido — confirme quando o dinheiro cair na sua conta.'
                : 'Seu pagamento foi reembolsado pelo vendedor.',
            imagemId,
            e2e,
        );
    }

    /** Comprovante (imagem/PDF privado) precisa existir e ser de quem anexa. */
    private static async validarImagemComprovante(imagemId: string, userId: string) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
            throw new ValidationError('imagem_id inválido');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
        if (!img || img.deleted || img.uploaded_by !== userId) {
            throw new ValidationError('Comprovante inválido — envie o arquivo pela sua conta e tente de novo');
        }
    }

    /** Identificador Pix (E2E): E + ISPB(8) + AAAAMMDDhhmm(12) + 11 alfanuméricos. */
    private static readonly E2E_RE = /^E\d{8}\d{12}[A-Za-z0-9]{11}$/;

    /**
     * E2E informado junto com o comprovante do reembolso. Opcional (parte do
     * público não acha o E2E no app do banco — exigir travaria reembolsos
     * honestos); quando vem, precisa ter formato de Pix e ser inédito: o
     * mesmo identificador reaproveitado em outro pedido — como reembolso ou
     * como pagamento original — é o sinal barato de comprovante reciclado.
     * O servidor não verifica a transferência; é o comprador quem confere
     * o E2E no extrato.
     */
    private static async normalizarE2eReembolso(raw: string | null | undefined, compraId: string): Promise<string | null> {
        return this.normalizarE2e(raw, { compraId, reembolsoDe: compraId });
    }

    /**
     * Régua única do E2E nas duas pernas (pagamento do comprador, D37, e
     * reembolso do vendedor, D36): formato de Pix e inédito em QUALQUER
     * lugar — comprovante de pagamento de qualquer pedido, reembolso de outro
     * pedido, ou end_to_end_id de cobrança via PSP. `reembolsoDe` isenta o
     * próprio pedido no reembolso (reenvio com o mesmo E2E é legítimo).
     */
    private static async normalizarE2e(raw: string | null | undefined, ctx: { compraId: string; reembolsoDe?: string }): Promise<string | null> {
        const e2e = (raw ?? '').trim().toUpperCase();
        if (!e2e) return null;
        if (!this.E2E_RE.test(e2e)) throw new ValidationError('Identificador Pix (E2E) inválido — confira no comprovante: começa com E e tem 32 caracteres');
        const [reembolso, pagamento, comprovante] = await Promise.all([
            prisma.compra.findFirst({ where: { reembolso_e2e_id: e2e, ...(ctx.reembolsoDe ? { id: { not: ctx.reembolsoDe } } : {}) }, select: { id: true } }),
            prisma.pagamentoPix.findFirst({ where: { end_to_end_id: e2e }, select: { id: true } }),
            prisma.pagamentoPixComprovante.findFirst({ where: { e2e_id: e2e }, select: { id: true } }),
        ]);
        if (reembolso || pagamento || comprovante) throw new ValidationError('Este identificador Pix já foi usado em outro pedido');
        return e2e;
    }

    /**
     * Núcleo do reembolso — compartilhado pelo refund do vendedor e pelo
     * aceite AUTOMÁTICO de devoluções (atorId NULL = sistema, mesmo padrão do
     * webhook em markPaidByTxid). Devolve o pix_amount INTEIRO (CDC: inclusive
     * frete), fecha em 'reembolsado' e marca as unidades como devolvidas.
     */
    private static async executarReembolso(compraId: string, atorId: string | null, corpoNotificacao: string, imagemId: string | null = null, e2eId: string | null = null) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true,
                usuario_vendedor_id: true,
                usuario_comprador_id: true,
                status: true,
                pagamento: { select: { id: true, end_to_end_id: true, pix_amount: true, pix_status: true, splits: true, split_mode: true } },
            },
        });
        if (!compra) throw new NotFoundError('Pedido');
        // 'devolucao_solicitada' entra aqui: aceitar a devolução do CDC art. 49
        // desemboca neste mesmo reembolso (aceitarDevolucao chama refund).
        if (!['pago', 'separado', 'conferido', 'devolucao_solicitada'].includes(compra.status)) {
            throw new ValidationError('Só pedidos pagos (não entregues) ou com devolução solicitada podem ser reembolsados');
        }

        const pag = compra.pagamento;
        if (!pag) throw new ValidationError('Pagamento não encontrado');
        if (pag.pix_status === 'refunded') throw new ValidationError('Pedido já reembolsado');

        const valor = decToNum(pag.pix_amount) ?? 0;
        // O dinheiro nunca passou pela plataforma: o pedido fecha em
        // 'reembolsado' e a devolução é uma transferência feita pelo vendedor
        // por fora (com o comprovante anexado ao pedido).
        const result = { id: randomUUID().replace(/-/g, ''), status: 'MANUAL' };

        await prisma.$transaction(async (tx) => {
            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: {
                    pix_status: 'refunded',
                    splits: {
                        ...((pag.splits as Record<string, unknown>) ?? {}),
                        refund: { id: result.id, status: result.status, valor, at: new Date().toISOString() },
                    },
                },
            });
            const agora = new Date();
            await tx.compra.update({
                where: { id: compraId },
                data: {
                    status: 'reembolsado',
                    // Comprovante da transferência, quando veio junto (modo
                    // manual): mesma transação que a mudança de status.
                    ...(imagemId ? { reembolso_comprovante_imagem_id: imagemId, reembolso_comprovante_em: agora, reembolso_confirmado_em: null, reembolso_e2e_id: e2eId } : {}),
                },
            });
            if (imagemId) {
                await tx.compraReembolsoComprovante.create({
                    data: { compra_id: compraId, imagem_id: imagemId, enviado_em: agora, enviado_por: atorId, e2e_id: e2eId },
                });
            }
            await this.logEvento(tx, compraId, compra.status, 'reembolsado', 'reembolsar', atorId);
            const itens = await tx.compraProduto.findMany({ where: { compra_id: compraId }, select: { id: true } });
            for (const it of itens) {
                await transitionCompraProdutoUnits(tx, it.id, ['vendido', 'reservado'], 'devolvido');
            }
        });
        // `createdBy` da notificação precisa de um usuário real; no aceite
        // automático (ator NULL) creditamos ao vendedor — é em nome dele que o
        // sistema age.
        await this.notifyBuyers(
            compraId,
            atorId ?? compra.usuario_vendedor_id ?? compra.usuario_comprador_id,
            'pedido_reembolsado', 'Pedido reembolsado', corpoNotificacao,
        );
        return this.getById(compraId, compra.usuario_comprador_id);
    }

    /**
     * Aceite AUTOMÁTICO de devoluções silenciosas — o "seguro" do art. 49:
     * sem ele, um vendedor que simplesmente ignora a solicitação deixaria o
     * dinheiro do comprador preso para sempre.
     *
     * Varre pedidos em 'devolucao_solicitada' cuja solicitação (evento
     * `solicitar_devolucao` mais recente) tem mais de N dias
     * (MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS, default 3; valor ≤ 0 desliga) e
     * executa o reembolso como SISTEMA (ator NULL no audit, nota explicando).
     * Falha em um pedido não derruba a varredura — fica
     * para a próxima rodada.
     */
    static async autoAceitarDevolucoesSilenciosas(): Promise<{ aceitas: number }> {
        const dias = Number(process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS ?? 3);
        if (!Number.isFinite(dias) || dias <= 0) return { aceitas: 0 };
        const corte = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);

        const pendentes = await prisma.compra.findMany({
            where: { status: 'devolucao_solicitada' },
            select: {
                id: true,
                usuario_vendedor_id: true,
                usuario_comprador_id: true,
                eventos: {
                    where: { acao: 'solicitar_devolucao' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { criado_em: true },
                },
            },
        });

        let aceitas = 0;
        for (const c of pendentes) {
            const solicitadaEm = c.eventos[0]?.criado_em;
            if (!solicitadaEm || solicitadaEm > corte) continue;
            try {
                // Evento de aceite com ator NULL (sistema) + nota — mesmo shape
                // do aceite manual, então o Histórico lê igual.
                await prisma.compraStatusEvento.create({
                    data: {
                        compra_id: c.id,
                        de_status: 'devolucao_solicitada',
                        para_status: 'devolucao_solicitada',
                        acao: 'aceitar_devolucao',
                        ator_id: null,
                        nota: `Aceite automático: vendedor não respondeu em ${dias} dia(s) (CDC art. 49).`,
                    },
                });
                await this.executarReembolso(
                    c.id, null,
                    `Devolução aceita automaticamente após ${dias} dia(s) sem resposta do vendedor. Reembolso integral a caminho.`,
                );
                // O vendedor também fica sabendo que o sistema agiu por ele.
                await this.notify(
                    c.usuario_vendedor_id, c.usuario_comprador_id,
                    'devolucao_auto_aceita', 'Devolução aceita automaticamente',
                    `A devolução foi aceita pelo sistema após ${dias} dia(s) sem resposta (CDC art. 49) e o pedido foi reembolsado.`,
                    c.id,
                );
                aceitas++;
            } catch (e) {
                console.error(`autoAceitarDevolucoesSilenciosas: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { aceitas };
    }

    // ── Arrependimento (CDC art. 49) ───────────────────────────────────────────
    //
    // O comprador pode desistir de um pedido ENTREGUE enquanto a janela de
    // arrependimento estiver aberta — exatamente o intervalo em que o repasse
    // ao vendedor fica retido (`liberacao_prevista`, estampada na entrega:
    // perecíveis liberam na hora ⇒ janela zero; qualquer item não perecível ⇒
    // 7 dias corridos do recebimento). Fluxo:
    //
    //   entregue ──solicitar──► devolucao_solicitada ──aceitar──► reembolsado
    //
    // NÃO existe "recusar": o arrependimento do art. 49 é direito potestativo
    // do consumidor — o fornecedor não pode negá-lo. O aceite do vendedor
    // existe só para coordenar a logística (receber o produto de volta; pelo
    // entendimento dominante o retorno é às custas do vendedor), combinada no
    // chat do pedido. Abuso claro (produto consumido, golpe) não bloqueia o
    // reembolso — o vendedor denuncia o comprador (denúncia de usuário) e a
    // moderação decide sobre a conta.
    //
    // Enquanto 'devolucao_solicitada', a compra sai da fila de repasses
    // (RepasseService filtra status 'entregue') — o dinheiro não anda até o
    // reembolso resolver.

    /** Algum item do pedido NÃO é perecível? (só esses têm a janela do art. 49). */
    private static async temItemNaoPerecivel(compraId: string): Promise<boolean> {
        const itens = await prisma.compraProduto.findMany({ where: { compra_id: compraId }, select: { post_id: true } });
        if (!itens.length) return false;
        const n = await prisma.produtoVenda.count({ where: { id: { in: itens.map((i) => i.post_id) }, perecivel: false } });
        return n > 0;
    }

    /**
     * Arrependimento (CDC art. 49) — elegibilidade e motivo de inelegibilidade:
     *   • compra em nome de grupo (CNPJ) → 'empresa' (o art. 49 é do consumidor PF);
     *   • não pago → 'nao_pago';
     *   • só perecíveis → 'perecivel';
     *   • pago/separado/conferido com item não perecível → elegível (a janela
     *     nem começou — desistir antes de receber é sempre dentro do prazo);
     *   • entregue → elegível até liberacao_prevista; depois 'janela_encerrada'.
     */
    private static async arrependimentoDe(c: {
        id: string; status: string; liberacao_prevista: Date | null; grupo_comprador_id: string | null;
        pagamento?: { pix_status: string | null } | null;
    }, naoPerecivelPre?: boolean): Promise<{ elegivel: boolean; ate: Date | null; motivo_inelegivel: 'perecivel' | 'janela_encerrada' | 'empresa' | 'nao_pago' | null; texto: string }> {
        if (c.grupo_comprador_id) {
            return { elegivel: false, ate: null, motivo_inelegivel: 'empresa', texto: 'Compra em nome de empresa não tem direito de arrependimento (CDC art. 49); use devolução por defeito.' };
        }
        if (c.pagamento && c.pagamento.pix_status !== 'paid') {
            return { elegivel: false, ate: null, motivo_inelegivel: 'nao_pago', texto: 'Pedido sem pagamento confirmado.' };
        }
        const naoPerecivel = naoPerecivelPre ?? (await this.temItemNaoPerecivel(c.id));
        if (!naoPerecivel) {
            return { elegivel: false, ate: null, motivo_inelegivel: 'perecivel', texto: 'Itens perecíveis não têm a janela de 7 dias de arrependimento (CDC art. 49).' };
        }
        if (['pago', 'separado', 'conferido'].includes(c.status)) {
            return { elegivel: true, ate: null, motivo_inelegivel: null, texto: 'Você pode desistir da compra a qualquer momento antes de receber (CDC art. 49).' };
        }
        if (c.status === 'entregue' && c.liberacao_prevista && c.liberacao_prevista > new Date()) {
            return { elegivel: true, ate: c.liberacao_prevista, motivo_inelegivel: null, texto: 'Você pode desistir em até 7 dias após receber (CDC art. 49).' };
        }
        if (c.status === 'entregue') {
            return { elegivel: false, ate: c.liberacao_prevista ?? null, motivo_inelegivel: 'janela_encerrada', texto: 'Janela de arrependimento encerrada (7 dias do recebimento — CDC art. 49).' };
        }
        return { elegivel: false, ate: null, motivo_inelegivel: null, texto: '' };
    }

    /** Ponte para o DTO (toCompra é função de módulo). */
    static arrependimentoPublico(c: Parameters<typeof CompraService.arrependimentoDe>[0], naoPerecivelPre?: boolean) {
        return this.arrependimentoDe(c, naoPerecivelPre);
    }

    /** Comprador solicita a devolução dentro da janela. `motivo` é opcional —
     *  o art. 49 não exige justificativa. */
    static async solicitarDevolucao(compraId: string, userId: string, motivo: string | null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_comprador_id: true, usuario_vendedor_id: true, grupo_comprador_id: true,
                status: true, liberacao_prevista: true,
                pagamento: { select: { pix_status: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (c.usuario_comprador_id !== userId) throw new ForbiddenError('Apenas o comprador pode solicitar a devolução');
        // Compra em nome de grupo (CNPJ): o art. 49 é do consumidor pessoa
        // física — vale só a devolução por vício/defeito (fora deste fluxo).
        if (c.grupo_comprador_id) {
            throw new ValidationError('Compra empresarial não tem direito de arrependimento (CDC art. 49); use devolução por defeito');
        }
        if (c.pagamento?.pix_status !== 'paid') throw new ValidationError('Pedido sem pagamento confirmado');
        const arr = await this.arrependimentoDe(c);
        if (!arr.elegivel) {
            throw new ValidationError(
                arr.motivo_inelegivel === 'perecivel'
                    ? 'Pedido só com itens perecíveis não tem janela de arrependimento (CDC art. 49)'
                    : arr.motivo_inelegivel === 'janela_encerrada'
                        ? 'Janela de arrependimento encerrada (7 dias do recebimento — CDC art. 49)'
                        : 'Este pedido não pode entrar em devolução agora',
            );
        }
        const nota = (motivo ?? '').trim().slice(0, 2000) || null;
        await this.transicionar(compraId, 'devolucao_solicitada', 'solicitar_devolucao', userId, nota);
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId, 'devolucao_solicitada', 'Devolução solicitada',
            'O comprador desistiu da compra (CDC art. 49). Combine a devolução pelo chat e aceite para reembolsar.',
        );
        return this.getById(compraId, userId);
    }

    /** Vendedor aceita a devolução → reembolso integral (produtos + frete). */
    static async aceitarDevolucao(compraId: string, userId: string, imagemId: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, status: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode aceitar a devolução');
        }
        if (c.status !== 'devolucao_solicitada') throw new ValidationError('Não há devolução solicitada neste pedido');
        // O evento de aceite entra no audit; o refund fecha em 'reembolsado',
        // devolve o pix_amount INTEIRO (CDC: inclusive frete) e marca as
        // unidades como devolvidas.
        await prisma.compraStatusEvento.create({
            data: { compra_id: compraId, de_status: 'devolucao_solicitada', para_status: 'devolucao_solicitada', acao: 'aceitar_devolucao', ator_id: userId },
        });
        return this.refund(compraId, userId, imagemId);
    }


    private static async notify(
        recipientId: string | null | undefined,
        actorId: string,
        tipo: string,
        titulo: string,
        corpo: string,
        compraId: string,
        grupoId: string | null = null,
    ): Promise<void> {
        if (!recipientId) return;
        await NotificacaoService.emit({
            usuarioId: recipientId, tipo, titulo, corpo, refTipo: 'compra', refId: compraId, createdBy: actorId, grupoId,
        });
    }

    /**
     * Quem age como "vendedor" de um pedido:
     *   • o vendedor de registro (usuario_vendedor_id) — vendas pessoais e
     *     vendas de grupo com um único produtor;
     *   • numa venda GRUPO-BRANDED (grupo_vendedor_id set — inclusive as
     *     multi-produtor, onde usuario_vendedor_id é NULL): qualquer produtor
     *     de um item do pedido, ou qualquer membro com o grant
     *     `produtos / gerenciar` no grupo (é o grupo quem organiza a entrega).
     */
    private static async isSellerParty(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null },
        userId: string,
    ): Promise<boolean> {
        if (c.usuario_vendedor_id === userId) return true;
        if (!c.grupo_vendedor_id) return false;
        if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, 'produtos', 'gerenciar')) return true;
        const item = await prisma.compraProduto.findFirst({
            where: { compra_id: c.id, tipo: { produto: { usuario_vendedor_id: userId } } },
            select: { id: true },
        });
        return !!item;
    }

    private static async assertSeller(id: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode atualizar o pedido');
        }
    }

    /**
     * Quem pode dar o hand-off (marcar entregue) de um pedido: qualquer
     * seller party, ou — numa venda de grupo — o titular do grant
     * `entrega_<metodo> / entregar` correspondente ao frete da compra
     * (gerenciar implica entregar; ver GrupoAuthService.hasGrupoGrant).
     * Os demais passos do workflow (separar/conferir/reverter) continuam
     * exclusivos do vendedor — entregar é a única responsabilidade delegada.
     */
    private static async podeEntregar(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; frete_metodo: string | null },
        userId: string,
    ): Promise<boolean> {
        if (await this.isSellerParty(c, userId)) return true;
        if (!c.grupo_vendedor_id || !c.frete_metodo) return false;
        const func = this.ENTREGA_FUNCIONALIDADE[c.frete_metodo as FreteMetodo];
        if (!func) return false;
        return GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, func, 'entregar');
    }

    /**
     * Quem vê os detalhes de uma entrega (ex.: o recibo da postagem): quem
     * pode dar a baixa dela, ou — numa venda de grupo — quem tem `gerenciar`
     * em qualquer tipo de entrega, o mesmo gate do Histórico de entregas
     * (gerenciar entrega na cidade mostra o histórico dos Correios também).
     */
    private static async podeVerEntrega(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; frete_metodo: string | null },
        userId: string,
    ): Promise<boolean> {
        if (await this.podeEntregar(c, userId)) return true;
        if (!c.grupo_vendedor_id) return false;
        for (const func of Object.values(this.ENTREGA_FUNCIONALIDADE)) {
            if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, func, 'gerenciar')) return true;
        }
        return false;
    }

    private static async assertPodeEntregar(id: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para marcar este pedido como entregue');
        }
    }

    /** Produtores distintos dos itens — destinatários das notificações quando
     *  a compra de grupo não tem um vendedor de registro (multi-produtor). */
    private static async produtoresDaCompra(compraId: string): Promise<string[]> {
        const itens = await prisma.compraProduto.findMany({
            where: { compra_id: compraId },
            select: { tipo: { select: { produto: { select: { usuario_vendedor_id: true } } } } },
        });
        return [...new Set(
            itens.map((i) => i.tipo.produto.usuario_vendedor_id).filter((v): v is string => !!v),
        )];
    }

    /** Notifica o(s) vendedor(es) do pedido — o vendedor de registro, ou todos
     *  os produtores dos itens numa compra de grupo multi-produtor. */
    private static async notifySellers(
        compraId: string,
        vendedorId: string | null | undefined,
        actorId: string,
        tipo: string,
        titulo: string,
        corpo: string,
    ): Promise<void> {
        // Venda grupo-branded (grupo_vendedor_id set): o aviso é sobre a venda
        // do grupo — rotula os destinatários com o grupo. Venda pessoal = null.
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { grupo_vendedor_id: true } });
        const grupoId = c?.grupo_vendedor_id ?? null;
        const alvos = vendedorId ? [vendedorId] : await this.produtoresDaCompra(compraId);
        for (const alvo of alvos) {
            await this.notify(alvo, actorId, tipo, titulo, corpo, compraId, grupoId);
        }
    }

    /**
     * Comprador anexa um comprovante do Pix à própria compra (modo manual) —
     * APPEND-ONLY e SÓ ENQUANTO o pedido aguarda pagamento: cada anexo vira
     * uma linha nova no histórico ("trocar" = anexar por cima, os anteriores
     * ficam), e a baixa do vendedor SELA o conjunto — depois dela nada mais
     * entra nem sai: o histórico é exatamente o material que respaldou a
     * confirmação (disputa, auditoria).
     *
     * A imagem precisa ser um upload do PRÓPRIO comprador (uploaded_by):
     * comprovante é documento de quem paga, e o vínculo não pode apontar para
     * a imagem de outra pessoa.
     */
    static async anexarComprovante(compraId: string, userId: string, imagemId: string, e2eId: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                usuario_comprador_id: true,
                grupo_comprador_id: true,
                usuario_vendedor_id: true,
                status: true,
                pagamento: { select: { id: true, split_mode: true, pix_status: true } },
                itens: { select: { produto_unidade_tipo_id: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'gerenciar'))) {
            throw new ForbiddenError('Só o comprador anexa o comprovante do próprio pedido');
        }
        // Gate pelo pagamento da compra (split_mode), não pelo env: pedidos
        // manuais continuam aceitando comprovante mesmo se o modo global for
        // desligado no meio do caminho.
        if (c.pagamento?.split_mode !== 'manual') {
            throw new ValidationError('Este pedido não usa pagamento manual — o comprovante não se aplica');
        }
        if (c.status !== 'pending' || c.pagamento.pix_status === 'paid') {
            throw new ValidationError('O comprovante só pode ser anexado enquanto o pedido aguarda pagamento');
        }
        const img = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { uploaded_by: true, imagem_url: true },
        });
        if (!img) throw new NotFoundError('Imagem');
        if (img.uploaded_by !== userId) throw new ForbiddenError('A imagem não é um upload seu');
        // Comprovante é arquivo do bucket PRIVADO (upload pela rota
        // /comprovante/arquivo). Uma foto pública enviada por POST /imagens
        // teria URL aberta e poderia ser apagada pelo dono depois da baixa.
        if (!ImageService.isPrivada(img.imagem_url)) {
            throw new ValidationError('Envie o comprovante pelo botão de anexar comprovante do pedido');
        }
        // E2E opcional: mesma régua do reembolso (formato + inédito). Não
        // prova nada — vira o código que o vendedor PROCURA no extrato.
        const e2e = await this.normalizarE2e(e2eId, { compraId });

        const agora = new Date();
        await prisma.$transaction([
            prisma.pagamentoPixComprovante.create({
                data: { pagamento_pix_id: c.pagamento.id, imagem_id: imagemId, enviado_em: agora, e2e_id: e2e },
            }),
            // Ponteiro do MAIS RECENTE — é o "tem comprovante?" barato das
            // listas e a forma antiga (`pix.comprovante`) do payload.
            prisma.pagamentoPix.update({
                where: { id: c.pagamento.id },
                data: { comprovante_imagem_id: imagemId, comprovante_enviado_em: agora },
            }),
        ]);
        // D55: com comprovante o pedido deixa de ser carrinho — as linhas saem
        // do carrinho de quem comprou (a cobrança já não é refeita a partir dele).
        await this.tirarDoCarrinho(prisma, c.usuario_comprador_id, c.itens.map((i) => i.produto_unidade_tipo_id));
        // Valor e nome no corpo: o gesto de verificação do vendedor é olhar o
        // PRÓPRIO extrato — com "R$ 27,50 de Pedro" no aviso, achar a linha é
        // um bater de olhos. E o texto manda conferir, nunca presume pago: o
        // comprovante pode ser forjado ou de transferência agendada — a
        // segurança do modo manual É o humano olhando a conta.
        const [comprador, compraTotais] = await Promise.all([
            fetchUserProfiles([userId]),
            prisma.compra.findUnique({ where: { id: compraId }, select: { total_amount: true } }),
        ]);
        const quem = comprador.get(userId)?.nome ?? 'o comprador';
        const valor = compraTotais?.total_amount != null
            ? `R$ ${Number(compraTotais.total_amount).toFixed(2).replace('.', ',')}`
            : 'Pagamento';
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            // Mesmo rótulo do chip de status em Vendas feitas ("Comprovante
            // enviado"): o aviso diz o que ACONTECEU — o comprador mandou o
            // comprovante — e nunca cobra nota fiscal (quem não tem CNPJ não
            // emite; a nota, quando exigida, aparece no próprio pedido).
            'comprovante_recebido', 'Comprovante enviado',
            `${valor} de ${quem} — comprovante anexado. Confira o extrato e confirme em Vendas feitas.`,
        );
        return this.getById(compraId, userId);
    }

    /**
     * Lembrete matinal de baixas pendentes (modo manual): pedidos com
     * comprovante anexado há 2h+ que seguem aguardando a confirmação do
     * vendedor. Um lembrete por pedido por dia (dedupe pela própria tabela de
     * notificação — tipo + ref_id nas últimas 20h), tom neutro de propósito:
     * o comprovante pode não corresponder a dinheiro no extrato, então o
     * texto cobra a CONFERÊNCIA, nunca anuncia pagamento.
     */
    static async lembrarBaixasPendentes(): Promise<number> {
        const pendentes = await prisma.compra.findMany({
            where: {
                status: 'pending',
                pagamento: {
                    is: {
                        split_mode: 'manual',
                        pix_status: 'pending',
                        comprovante_imagem_id: { not: null },
                        comprovante_enviado_em: { lt: new Date(Date.now() - 2 * 3600_000) },
                    },
                },
            },
            select: {
                id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                pagamento: { select: { comprovantes: { select: { rejeitado_em: true }, orderBy: { enviado_em: 'desc' as const }, take: 1 } } },
            },
        });
        let enviados = 0;
        for (const c of pendentes) {
            // Comprovante mais recente recusado pelo vendedor (D37): ele já
            // fez a parte dele — o lembrete se cala até chegar um novo.
            if (c.pagamento?.comprovantes[0]?.rejeitado_em) continue;
            const ja = await prisma.notificacao.findFirst({
                where: {
                    tipo: 'baixa_lembrete',
                    ref_id: c.id,
                    created_at: { gte: new Date(Date.now() - 20 * 3600_000) },
                },
                select: { id: true },
            });
            if (ja) continue;
            const alvos = c.usuario_vendedor_id ? [c.usuario_vendedor_id] : await this.produtoresDaCompra(c.id);
            for (const alvo of alvos) {
                await NotificacaoService.emit({
                    usuarioId: alvo,
                    tipo: 'baixa_lembrete',
                    titulo: 'Pedido aguardando sua confirmação',
                    corpo: 'Há um comprovante esperando conferência — confira o extrato e dê a baixa em Vendas feitas.',
                    refTipo: 'compra',
                    refId: c.id,
                    grupoId: c.grupo_vendedor_id ?? null,
                });
            }
            enviados++;
        }
        return enviados;
    }

    /**
     * Lembrete matinal de NOTAS pendentes: pedidos pagos (ainda não
     * entregues) cuja nota é exigida e não foi anexada — um aviso por
     * vendedor por dia. É lembrete, não cobrança: nada trava sem a nota —
     * vendedor por dia ("{n} pedidos aguardando nota fiscal"), dedupe pela
     * tabela de notificação (tipo `nota_lembrete`, ref = vendedor).
     */
    static async lembrarNotasPendentes(): Promise<number> {
        // Vendas antigas sem snapshot ficariam fora do `not: 'nao_contribuinte'`
        // (NULL não casa): preenche antes, com o perfil atual do emitente.
        await FiscalService.preencherSnapshotEmitente(await prisma.compra.findMany({
            where: { status: { in: ['pago', 'separado', 'conferido'] }, vendedor_perfil_fiscal: null },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, vendedor_perfil_fiscal: true },
        }));
        const abertos = await prisma.compra.findMany({
            where: {
                status: { in: ['pago', 'separado', 'conferido'] },
                nota_fiscal_chave: null,
                nota_fiscal_imagem_id: null,
                vendedor_perfil_fiscal: { not: 'nao_contribuinte' },
            },
            select: { id: true, usuario_vendedor_id: true, frete_metodo: true, vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true },
        });
        const porVendedor = new Map<string, number>();
        for (const c of abertos) {
            const exige = FiscalService.notaObrigatoria({
                vendedorPerfil: c.vendedor_perfil_fiscal,
                freteMetodo: c.frete_metodo,
                compradorCnpj: !!c.comprador_documento && somenteDigitos(c.comprador_documento).length === 14,
                solicitada: !!c.nota_fiscal_solicitada_em,
            });
            if (!exige) continue;
            const alvos = c.usuario_vendedor_id ? [c.usuario_vendedor_id] : await this.produtoresDaCompra(c.id);
            for (const a of alvos) porVendedor.set(a, (porVendedor.get(a) ?? 0) + 1);
        }
        let enviados = 0;
        for (const [vendedorId, n] of porVendedor) {
            const ja = await prisma.notificacao.findFirst({
                where: { tipo: 'nota_lembrete', usuario_id: vendedorId, created_at: { gte: new Date(Date.now() - 20 * 3600_000) } },
                select: { id: true },
            });
            if (ja) continue;
            await NotificacaoService.emit({
                usuarioId: vendedorId,
                tipo: 'nota_lembrete',
                titulo: n === 1 ? '1 pedido aguardando nota fiscal' : `${n} pedidos aguardando nota fiscal`,
                corpo: 'A lei exige nota fiscal nesses pedidos. Anexe a chave de acesso ou o arquivo em Vendas feitas.',
                refTipo: 'usuario',
                refId: vendedorId,
            });
            enviados++;
        }
        return enviados;
    }

    /**
     * Serve os BYTES de um comprovante pelo proxy autenticado — a única forma
     * de ler um comprovante, porque o objeto no bucket é privado e a linha de
     * `imagem` guarda a key, não uma URL.
     *
     * Quem pode: o comprador e o seller party — e só. Entregador com grant
     * `entrega_* / entregar` vê o pedido (getById), mas documento bancário do
     * pagador não é insumo de entrega. Cada leitura fica logada: para um
     * documento com nome/CPF/conta, "quem olhou" é resposta que uma disputa
     * ou uma revisão LGPD vai pedir.
     */
    static async getComprovanteArquivo(compraId: string, imagemId: string, userId: string): Promise<{
        buffer?: Buffer;
        body?: import('stream').Readable;
        contentType: string;
        contentLength?: number;
        isPdf: boolean;
    }> {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true,
                usuario_comprador_id: true,
                grupo_comprador_id: true,
                usuario_vendedor_id: true,
                grupo_vendedor_id: true,
                pagamento: {
                    select: {
                        comprovante_imagem_id: true,
                        comprovantes: { select: { imagem_id: true } },
                    },
                },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
            // D56: moderação/segurança abrem o comprovante de um pedido alheio
            // para analisar denúncia/recusa — com finalidade registrada
            // (LGPD: acesso restrito, com motivo e rastro). Ninguém mais.
            if (!(await this.ehModeracaoOuSeguranca(userId))) {
                throw new ForbiddenError('Você não tem acesso a este comprovante');
            }
            await AdminActionLogService.record({
                adminId: userId, action: 'ver_comprovante_pix', targetType: 'compra', targetId: compraId,
                reason: `Análise de comprovante ${imagemId} (moderação/segurança)`,
            });
        }
        // O imagemId tem que pertencer ao histórico DESTA compra — sem isso a
        // rota viraria um leitor genérico de imagens alheias por id.
        const ids = new Set((c.pagamento?.comprovantes ?? []).map((r) => r.imagem_id));
        if (c.pagamento?.comprovante_imagem_id) ids.add(c.pagamento.comprovante_imagem_id);
        if (!ids.has(imagemId)) throw new NotFoundError('Comprovante');

        const img = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { imagem_url: true, mime_type: true, file_size: true },
        });
        if (!img?.imagem_url) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante servido: compra=${compraId} imagem=${imagemId} leitor=${userId}`);

        const stored = img.imagem_url;
        const isPdf = (img.mime_type ?? '').toLowerCase() === 'application/pdf';
        if (stored.startsWith('data:')) {
            // Seed/legado: o valor guardado É o arquivo (data-URI).
            const virgula = stored.indexOf(',');
            const meta = stored.slice(5, virgula);
            const dados = stored.slice(virgula + 1);
            const base64 = /;base64$/i.test(meta);
            const buffer = Buffer.from(base64 ? dados : decodeURIComponent(dados), base64 ? 'base64' : 'utf8');
            return { buffer, contentType: meta.replace(/;base64$/i, '') || 'application/octet-stream', contentLength: buffer.length, isPdf };
        }
        // Legado: URL pública completa (objetos anteriores à privatização
        // moram no bucket principal). Novo: key nua no bucket privado.
        const legacyKey = stored.startsWith('http') ? SpacesService.extractKeyFromUrl(stored) : null;
        if (stored.startsWith('http') && !legacyKey) throw new NotFoundError('Comprovante');
        const obj = await SpacesService.getPrivateObject(legacyKey ?? stored, !!legacyKey);
        return {
            body: obj.body,
            contentType: obj.contentType ?? img.mime_type ?? 'application/octet-stream',
            contentLength: obj.contentLength ?? (img.file_size != null ? Number(img.file_size) : undefined),
            isPdf,
        };
    }

    /**
     * PNG do QR da cobrança arquivado no bucket privado (auditoria), pelo
     * proxy autenticado. Mesma autorização do comprovante: comprador ou
     * seller party. 404 quando a compra não teve QR arquivado (bucket ausente
     * na criação, ou falha de upload) — o copia-e-cola em texto continua no
     * payload do pedido.
     */
    static async getQrCodeArquivo(compraId: string, userId: string): Promise<{
        body: import('stream').Readable;
        contentType: string;
        contentLength?: number;
    }> {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true,
                usuario_comprador_id: true,
                grupo_comprador_id: true,
                usuario_vendedor_id: true,
                grupo_vendedor_id: true,
                pagamento: { select: { qr_code_image_url: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        const key = c.pagamento?.qr_code_image_url;
        if (!key) throw new NotFoundError('QR Code arquivado');
        console.log(`[CompraService] QR arquivado servido: compra=${compraId} leitor=${userId}`);
        return PixQrArquivoService.ler(key);
    }

    /**
     * Baixa do pagamento: o comprador pagou direto na chave do vendedor/grupo
     * e anexou o comprovante (ou mandou por fora); quem vende confere o
     * extrato e confirma aqui (markPaidByTxid, com ator no evento — a
     * auditoria mostra QUEM deu a baixa).
     *
     * Só um seller party confirma (assertSeller): é quem vê o dinheiro na
     * própria conta — não existe confirmação de graça por terceiros.
     */
    /**
     * Pix pelo Open Finance (2026-10-13): o que o iniciador precisa para
     * disparar o Pix desta compra — e a prova de que quem pede é quem compra.
     * Só pedido `pending` com cobrança `pending`; quem fez o pedido (ou gere
     * as compras do grupo comprador). O nome do recebedor é o mesmo que vai
     * no copia-e-cola.
     */
    static async dadosParaIniciacaoPagamento(compraId: string, userId: string) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true,
                usuario_vendedor_id: true, grupo_vendedor_id: true,
                pagamento: { select: { txid: true, pix_status: true, pix_key: true, pix_amount: true } },
            },
        });
        if (!compra) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(compra, userId, 'gerenciar'))) throw new ForbiddenError('Este pedido não é seu');
        if (compra.status !== 'pending') throw new ValidationError('Este pedido não está aguardando pagamento');
        const pag = compra.pagamento;
        if (!pag?.txid || pag.pix_status !== 'pending') throw new ValidationError('A cobrança deste pedido não está aberta');
        if (!pag.pix_key) throw new ValidationError('A chave Pix de quem vende não está configurada');
        let nome: string | null = null;
        if (compra.grupo_vendedor_id) {
            nome = (await fetchGrupoRefs([compra.grupo_vendedor_id])).get(compra.grupo_vendedor_id)?.nome ?? null;
        } else if (compra.usuario_vendedor_id) {
            const perfil = (await fetchUserProfiles([compra.usuario_vendedor_id])).get(compra.usuario_vendedor_id);
            nome = perfil?.nome ?? perfil?.username_slug ?? null;
        }
        return {
            compraId: compra.id,
            txid: pag.txid,
            chave: pag.pix_key,
            valor: decToNum(pag.pix_amount) ?? 0,
            nomeRecebedor: nome,
        };
    }

    /** Quem pode LER a compra (comprador, ou quem vê as compras do grupo comprador). */
    static async podeLerCompra(c: { usuario_comprador_id: string; grupo_comprador_id: string | null }, userId: string): Promise<boolean> {
        return this.podeAtuarComoComprador(c, userId, 'visualizar');
    }

    /** Baixa vinda do iniciador (Pix liquidado): ator = sistema, E2E do Pix. */
    static async confirmarPagamentoIniciado(txid: string, e2e: string | null, payload: unknown): Promise<boolean> {
        const extra = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : { payload };
        return this.markPaidByTxid(txid, e2e, { origem: 'open_finance', ...extra }, null);
    }

    /**
     * Baixa vinda do BANCO de quem vende (2026-10-21): a cobrança criada na
     * API Pix da favorecida voltou CONCLUIDA na reconsulta. Ator = sistema,
     * E2E do Pix. Só ContaBancariaApiService chama — depois de conferir no
     * banco, nunca pelo corpo do webhook.
     */
    static async confirmarPagamentoPeloBanco(txid: string, e2e: string | null, payload: Record<string, unknown>): Promise<boolean> {
        return this.markPaidByTxid(txid, e2e, payload, null);
    }

    /**
     * "Já caiu?" — a tela do comprador perguntando pela cobrança do pedido.
     * Com conta bancária ligada, confere no banco sob demanda (com freio de
     * 10 s por cobrança) para a confirmação aparecer sem esperar o webhook.
     */
    static async situacaoPagamento(compraId: string, userId: string): Promise<{ status: string | null; confirmacao_automatica: boolean; pago_em: Date | null; compra_status: string }> {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                status: true, usuario_comprador_id: true, grupo_comprador_id: true,
                pagamento: { select: { txid: true, pix_amount: true, conta_bancaria_api_id: true, pix_status: true, paid_at: true } },
            },
        });
        if (!compra) throw new NotFoundError('Pedido');
        if (!(await this.podeLerCompra(compra, userId))) throw new NotFoundError('Pedido');
        let pag = compra.pagamento;
        if (pag && pag.conta_bancaria_api_id && pag.pix_status === 'pending' && compra.status === 'pending') {
            if (await ContaBancariaApiService.conferirSobDemanda(pag)) {
                const de = await prisma.compra.findUnique({ where: { id: compraId }, select: { status: true, pagamento: { select: { txid: true, pix_amount: true, conta_bancaria_api_id: true, pix_status: true, paid_at: true } } } });
                if (de) { compra.status = de.status; pag = de.pagamento; }
            }
        }
        return {
            status: pag?.pix_status ?? null,
            confirmacao_automatica: !!pag?.conta_bancaria_api_id,
            pago_em: pag?.paid_at ?? null,
            compra_status: compra.status,
        };
    }

    static async confirmarPagamento(id: string, userId: string) {
        await this.assertSeller(id, userId);
        const compra = await prisma.compra.findUnique({
            where: { id },
            select: { status: true, usuario_comprador_id: true, grupo_comprador_id: true },
        });
        if (!compra) throw new NotFoundError('Pedido');
        // Quem comprou não dá baixa no próprio pagamento. Em venda de grupo o
        // "seller party" é qualquer integrante com produtos/gerenciar (ou quem
        // publicou o item): sem esta trava, um integrante comprava do próprio
        // grupo, confirmava o Pix que não fez e levava a mercadoria — e a
        // parte da produtora virava dívida do grupo.
        if (await this.podeAtuarComoComprador(compra, userId, 'gerenciar')) {
            throw new ForbiddenError('Quem fez o pedido não pode confirmar o próprio pagamento — outra pessoa do grupo precisa dar a baixa');
        }
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: id },
            select: { txid: true, pix_status: true },
        });
        if (!pag?.txid) throw new NotFoundError('Cobrança');
        if (pag.pix_status === 'paid') throw new ValidationError('Este pagamento já foi confirmado');
        // Reembolsado/cancelado têm pix_status ≠ 'paid' — é o estado do PEDIDO
        // que diz se ainda há pagamento a confirmar.
        if (compra.status !== 'pending') {
            throw new ValidationError('Este pedido não está aguardando pagamento');
        }
        const ok = await this.markPaidByTxid(pag.txid, null, { manual: true, confirmado_por: userId }, userId);
        if (!ok) throw new ValidationError('Pagamento não pôde ser confirmado');
        // O aviso ao comprador ("o vendedor confirmou o seu Pix") sai de dentro
        // do markPaidByTxid, junto com o do vendedor.
        return this.getById(id, userId);
    }

    private static async markPaidByTxid(txid: string, e2e: string | null, payload: any, atorId: string | null = null): Promise<boolean> {
        const compraId = await prisma.$transaction(async (tx) => {
            const pag = await tx.pagamentoPix.findUnique({
                where: { txid },
                select: { id: true, compra_id: true, pix_status: true, webhook_count: true },
            });
            if (!pag || pag.pix_status === 'paid') return null;
            // Só um pedido AGUARDANDO pagamento vira 'pago'. Sem isto, um
            // pedido reembolsado ou cancelado (pix_status ≠ 'paid') voltava a
            // 'pago' por uma segunda baixa manual ou por um webhook repetido,
            // e reentrava nas filas de repasse sem o dinheiro existir.
            const atual = await tx.compra.findUnique({ where: { id: pag.compra_id }, select: { status: true } });
            if (atual?.status !== 'pending') return null;

            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: {
                    pix_status: 'paid',
                    paid_at: new Date(),
                    end_to_end_id: e2e,
                    last_webhook_type: atorId ? 'manual' : 'pix',
                    last_webhook_payload: payload ?? undefined,
                    last_webhook_at: new Date(),
                    webhook_count: (pag.webhook_count ?? 0) + 1,
                },
            });
            await tx.compra.update({ where: { id: pag.compra_id }, data: { status: 'pago', paid_at: new Date() } });
            // ator_id NULL = system/webhook event; no modo manual é o vendedor
            // que deu a baixa. The only path into 'pago' is a pending order
            // being confirmed, so de_status is 'pending'.
            await this.logEvento(tx, pag.compra_id, 'pending', 'pago', 'pagar', atorId);

            // Flip every reserved unit on this order to 'vendido'.
            const itens = await tx.compraProduto.findMany({
                where: { compra_id: pag.compra_id },
                select: { id: true },
            });
            for (const item of itens) {
                await transitionCompraProdutoUnits(tx, item.id, ['reservado'], 'vendido');
            }
            // D55: pago é pago — se o vendedor deu a baixa por um comprovante
            // que veio pelo WhatsApp (sem anexo no app), o pedido ainda estava
            // "no carrinho" do comprador; sai agora. No PSP é no-op.
            const dados = await tx.compra.findUnique({
                where: { id: pag.compra_id },
                select: { usuario_comprador_id: true, itens: { select: { produto_unidade_tipo_id: true } } },
            });
            if (dados) {
                await this.tirarDoCarrinho(tx, dados.usuario_comprador_id, dados.itens.map((i) => i.produto_unidade_tipo_id));
            }
            return pag.compra_id;
        });
        if (!compraId) return false;
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true },
        });
        const compradorId = compra?.usuario_comprador_id ?? '';
        // Dois avisos, um por lado, com TIPOS distintos — o tipo decide o
        // deep-link do push/sino (vendas × compras) e o texto que cada um lê:
        //  • quem vende: 'pagamento_recebido' → Vendas feitas;
        //  • quem compra: 'pedido_pago' → Compras feitas + modal do evento.
        // Antes o aviso do vendedor saía como 'pedido_pago', e quando a mesma
        // pessoa compra e vende (ou é produtora num pedido de grupo) ela lia
        // "você recebeu um pagamento" no lugar de "seu pagamento foi confirmado".
        // Baixa MANUAL: o ator é quem conferiu o comprovante — e essa pessoa
        // não recebe "Pagamento recebido" sobre o próprio toque (create()
        // descarta auto-notificação); os demais produtores do pedido recebem.
        // Webhook: ator = comprador, para o aviso chegar a todo vendedor.
        await this.notifySellers(
            compraId, compra?.usuario_vendedor_id, atorId ?? compradorId,
            'pagamento_recebido', 'Pagamento recebido', 'Você recebeu um pagamento PIX de um pedido.',
        );
        // Webhook/simulado: ator é o SISTEMA (createdBy null) — passar o próprio
        // comprador como autor faria o create() descartar o aviso como
        // auto-notificação.
        if (compradorId) {
            await NotificacaoService.emit({
                usuarioId: compradorId, tipo: 'pedido_pago', titulo: 'Pagamento confirmado',
                corpo: atorId
                    ? 'O vendedor confirmou o recebimento do seu Pix — pedido em andamento.'
                    : 'Seu pagamento Pix foi confirmado — pedido em andamento.',
                refTipo: 'compra', refId: compraId, createdBy: atorId, grupoId: compra?.grupo_comprador_id ?? null,
            });
        }
        return true;
    }

    /**
     * Expiração do pedido NÃO PAGO: sem isto, um pedido `pending` segurava o
     * estoque para sempre — qualquer conta reservava o estoque inteiro de uma
     * banca sem pagar e as unidades só voltavam se o vendedor cancelasse um
     * por um.
     *
     * Cancela (ator = sistema) o pedido `pending` cuja cobrança venceu há mais
     * que a tolerância e que não tem NENHUM comprovante anexado; as unidades
     * voltam por `executarCancelamento`, o mesmo caminho do cancelamento
     * humano. Nunca solta só as unidades deixando o pedido de pé: um pagamento
     * tardio encontraria o estoque já revendido.
     *
     * A baixa depende de gente (comprovante pelo WhatsApp, vendedor conferir
     * o extrato), então a tolerância é longa — env
     * MARKETPLACE_PEDIDO_NAO_PAGO_HORAS (padrão 72 h depois do vencimento da
     * cobrança; ≤ 0 desliga). Pedido com comprovante anexado não entra:
     * recusado fica com encerrarPedidosComComprovanteRecusado, pendente de
     * conferência espera o vendedor.
     */
    static async expirarPedidosNaoPagos(agora: Date = new Date()): Promise<{ expirados: number }> {
        const horas = Number(process.env.MARKETPLACE_PEDIDO_NAO_PAGO_HORAS ?? 72);
        if (!Number.isFinite(horas) || horas <= 0) return { expirados: 0 };
        const corte = new Date(agora.getTime() - horas * 60 * 60 * 1000);
        const candidatos = await prisma.compra.findMany({
            where: {
                status: 'pending',
                pagamento: {
                    is: {
                        pix_status: 'pending',
                        expires_at: { lt: corte },
                        comprovantes: { none: {} },
                    },
                },
                // Open Finance: uma iniciação em curso (autorizada no banco, Pix
                // a liquidar) nos últimos 30 min segura o pedido — o dinheiro
                // pode estar a caminho.
                iniciacoes_pagamento: {
                    none: { status: { in: ['criada', 'autorizada'] }, updated_at: { gte: new Date(agora.getTime() - 30 * 60 * 1000) } },
                },
            },
            select: { id: true, status: true },
            take: 200,
        });
        let expirados = 0;
        for (const c of candidatos) {
            try {
                await this.executarCancelamento(c.id, c.status, null, null, 'Pagamento não realizado dentro do prazo.', 'sistema');
                expirados++;
            } catch (e) {
                console.error(`expirarPedidosNaoPagos: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { expirados };
    }
}
