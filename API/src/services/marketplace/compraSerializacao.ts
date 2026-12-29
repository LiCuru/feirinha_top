import QRCode from 'qrcode';
import { situacaoNaoRecebi } from './tetoVendasService';
import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError, ConflictError } from '../../middleware/errorHandler';
import { randomUUID } from 'crypto';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { FiscalService, MotivoNota } from '../fiscal/fiscalService';
import { seguroForaDaCotacao } from './pacoteFrete';
import { parseChaveNFe, somenteDigitos, formatarCnpj, formatarCpf, documentoExibicao } from '../fiscal/documentos';
import { AccessGrantService } from '../security/accessGrantService';
import { PixManualService } from './pixManualService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { NotificacaoService } from './notificacaoService';
import { FreteService, FreteEscolha, FreteMetodo } from './freteService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { GrupoRepasseService } from './grupoRepasseService';
import { SpacesService } from '../infra/spacesService';
import { ImageService } from '../content/imageService';
import { CompraBloqueioService, LadoVendedor } from './compraBloqueioService';
import { DenunciaService } from '../social/denunciaService';
import { AdminActionLogService } from '../security/adminActionLogService';
import { CompraService } from './compraService';
import { devolucaoCompletaOPedido, restanteDevolvivel } from './compraDevolucao';
import type { LinhaDevolucao } from './compraDevolucao';
import { reais } from '../../utils/dinheiro';

// ── Como um pedido é montado para a tela ────────────────────────────────────
// Saiu de compraService.ts em 2026-11-13 (o arquivo passava de 4.500 linhas),
// sem mudar comportamento: o que o banco devolve de um pedido (`compraSelect`)
// e como isso vira o objeto que a tela recebe (`toCompra`), com os dados de
// apoio buscados em lote (`buildCompraCtx`). Regra de negócio do pedido
// (criar, pagar, cancelar, reembolsar) continua em CompraService.
//
// `toCompra` usa CompraService.arrependimentoPublico: a importação é circular
// de propósito e só é usada dentro de função (nunca na carga do módulo).

export const compraSelect = {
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
    frete_coleta: true,
    frete_me_ordem_id: true,
    frete_me_servico_id: true,
    frete_seguro: true,
    frete_me_status: true,
    frete_me_etiqueta_em: true,
    frete_distancia_km: true,
    frete_motoboy_nome: true,
    frete_motoboy_aceito_em: true,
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
    devolvido_valor: true,
    // Devolução por item: o que foi pedido e o que já foi reembolsado.
    devolucao_itens: { select: { compra_produto_id: true, quantidade: true, valor: true, reembolsada_em: true } },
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
            cobranca_banco: true,
            cobranca_banco_encerrada_em: true,
            last_webhook_type: true,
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
            seller_amount: true,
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
export function reembolsoAplicavel(c: any): boolean {
    if (c.status === 'reembolsado') return true;
    // Devolução parcial já aceita: o pedido segue 'entregue', mas há reembolso.
    if ((decToNum(c.devolvido_valor) ?? 0) > 0) return true;
    if (c.status !== 'cancelado') return false;
    if (c.reembolso_comprovante_imagem_id || (c.reembolso_comprovantes?.length ?? 0) > 0) return true;
    const comprovantes: Array<{ rejeitado_em: Date | null }> = c.pagamento?.comprovantes ?? [];
    return comprovantes.some((cp) => !cp.rejeitado_em);
}

/** WhatsApp de cada lado do pedido (o chat interno saiu em 2026-10-11).
 *  Vendedor: o número PÚBLICO do grupo, ou o número de quem vende (o
 *  primeiro cadastrado, público ou não — quem vende aceitou ser achado por
 *  quem comprou). Comprador: o primeiro número cadastrado (exigido no
 *  checkout). Só circula dentro do pedido: cada lado vê o do outro. */
export async function whatsappDoVendedorParaPedido(c: any): Promise<string | null> {
    if (c.grupo_vendedor_id) return whatsappPublicoDoVendedor(c);
    if (!c.usuario_vendedor_id) return null;
    const w = await prisma.usuarioWhatsapp.findFirst({
        where: { usuario_id: c.usuario_vendedor_id, deleted_at: null },
        orderBy: { added_at: 'asc' },
        select: { whatsapp_number: true },
    });
    return w?.whatsapp_number ?? null;
}
export async function whatsappDoComprador(c: any): Promise<string | null> {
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
export async function whatsappPublicoDoVendedor(c: any): Promise<string | null> {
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
export const RECUSA_ROTULO: Record<RecusaMotivo, string> = {
    valor_diferente: 'Valor diferente',
    favorecido_errado: 'Favorecido errado',
    nao_esta_no_extrato: 'Não está no extrato',
    ilegivel: 'Ilegível',
    outro: 'Outro',
};

// Motivos do cancelamento — o "Pedido cancelado" seco acabou (D37).
export const CANCELAMENTO_MOTIVOS = ['comprovante_nao_conferido', 'desistencia', 'sem_estoque', 'outro'] as const;
export type CancelamentoMotivo = typeof CANCELAMENTO_MOTIVOS[number];
export const CANCELAMENTO_ROTULO: Record<CancelamentoMotivo, string> = {
    comprovante_nao_conferido: 'Comprovante não conferido',
    desistencia: 'Desistência',
    sem_estoque: 'Sem estoque',
    outro: 'Outro',
};

export type ComprovantePixItem = {
    id: string | null; imagem_url: string | null; enviado_em: Date; is_pdf: boolean; conferido: boolean;
    // Recusa pelo vendedor (D37) — o comprovante fica, marcado.
    rejeitado_em: Date | null; motivo: string | null; nota: string | null;
    e2e_id: string | null;
};
export interface ComprovanteReembolsoItem {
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
export async function comprovantesReembolso(c: any, ctx?: CompraCtx): Promise<ComprovanteReembolsoItem[]> {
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
export async function comprovanteFrete(c: any, ctx?: CompraCtx): Promise<{ imagem_url: string; enviado_em: Date; is_pdf: boolean } | null> {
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

export async function comprovantesPix(c: any): Promise<{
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
export function compradorGrupoDto(c: any, nomePessoa: string | null, grupos: Map<string, any>) {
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
export function notaFiscalDto(c: any) {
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
export interface CompraCtx {
    sellerByPost: Map<string, string | null>;
    perfis: Map<string, any>;
    grupos: Map<string, any>;
    naoPerecivel: Map<string, boolean>;
    /** Anúncio → perecível? (devolução por item: perecível não volta). */
    perecivelByPost: Map<string, boolean>;
    imagemMime: Map<string, string | null>;
    /** WhatsApp já buscado nesta lista, por lado (ver zapComMemoria). */
    zap: Map<string, Promise<string | null>>;
}

/**
 * Numa lista de pedidos o mesmo comprador e os mesmos vendedores se repetem;
 * sem isto, cada pedido refazia as mesmas duas ou três buscas de WhatsApp.
 * Com contexto de lista, cada lado é buscado uma vez. Sem contexto (pedido
 * avulso), busca direto.
 */
export function zapComMemoria(ctx: CompraCtx | undefined, chave: string, buscar: () => Promise<string | null>): Promise<string | null> {
    if (!ctx) return buscar();
    let p = ctx.zap.get(chave);
    if (!p) { p = buscar(); ctx.zap.set(chave, p); }
    return p;
}

export async function buildCompraCtx(rows: any[]): Promise<CompraCtx> {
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
    return { sellerByPost, perfis, grupos, naoPerecivel, perecivelByPost, imagemMime: new Map(imagens.map((i) => [i.id, i.mime_type])), zap: new Map() };
}

/**
 * `opts.ladoComprador`: o leitor está do lado COMPRADOR. Numa venda de GRUPO
 * o vendedor que ele conhece é o grupo — quem dentro do grupo separou,
 * conferiu, entregou, recusou comprovante ou anexou a devolução é assunto
 * interno: a história sai com o grupo como ator (nome, slug e logo do grupo),
 * e `vendedor` (o produtor) não vai. O lado vendedor continua vendo a pessoa.
 */
export async function toCompra(c: any, ctx?: CompraCtx, opts: { ladoComprador?: boolean } = {}) {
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
              select: { id: true, usuario_vendedor_id: true, perecivel: true },
          })
        : [];
    const sellerByPost = new Map(postSellers.map((p) => [p.id, p.usuario_vendedor_id]));
    // Devolução por item (2026-11-24): por linha, quanto já voltou, quanto
    // está pedido e quanto ainda pode voltar.
    const perecivelDoPost = (id: string): boolean =>
        (ctx ? ctx.perecivelByPost.get(id) : (postSellers as any[]).find((p) => p.id === id)?.perecivel) !== false;
    const devItens: Array<{ compra_produto_id: string; quantidade: number; valor: unknown; reembolsada_em: Date | null }> = c.devolucao_itens ?? [];
    const linhasDev: LinhaDevolucao[] = ((c.itens ?? []) as any[]).map((i) => ({
        compra_produto_id: i.id,
        post_id: i.post_id,
        quantidade: i.quantidade,
        preco_unitario: decToNum(i.preco_unitario_snapshot) ?? 0,
        perecivel: perecivelDoPost(i.post_id),
        nao_entregue: !!i.nao_entregue,
        devolvido: devItens.filter((d) => d.compra_produto_id === i.id && d.reembolsada_em).reduce((s, d) => s + d.quantidade, 0),
        pendente: devItens.filter((d) => d.compra_produto_id === i.id && !d.reembolsada_em).reduce((s, d) => s + d.quantidade, 0),
    }));
    const linhaDev = new Map(linhasDev.map((l) => [l.compra_produto_id, l]));
    const devPendenteValor = reais(devItens.filter((d) => !d.reembolsada_em).reduce((s, d) => s + (decToNum(d.valor as any) ?? 0), 0));
    const devolvidoValor = decToNum(c.devolvido_valor) ?? 0;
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
        // Só eventos que MUDARAM o status contam como "chegou a esta etapa".
        // Anotações no mesmo status (tentativa de entrega, comprovante
        // recusado, entregue sem nota) têm de_status === para_status e, sem
        // esta condição, roubavam a data e o autor da etapa de verdade.
        for (let i = eventos.length - 1; i >= 0; i--) {
            if (eventos[i].para_status === status && eventos[i].de_status !== status) return eventos[i];
        }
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
    // feitas": grupo × frete (com método) × impostos (estimativa informativa —
    // nada é retido) × produtor. A feirinha não fica com nada (D40/D78).
    // Derivada do JSON `splits`
    // congelado na compra; compras antigas (sem esse shape) devolvem null.
    const sp: any = spRaw;
    const divisao = sp && sp.subtotal_produtos != null
        ? {
              // Depois de uma devolução parcial a divisão é a do que ficou.
              total: devolvidoValor > 0 && c.status !== 'reembolsado' ? reais((decToNum(c.total_amount) ?? 0) - devolvidoValor) : decToNum(c.total_amount),
              subtotal_produtos: sp.subtotal_produtos,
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
                      ?? reais(produtoresSplit.reduce((s, p) => s + (p.amount ?? 0), 0)),
              },
              // D174 (2026-12-27): em venda de GRUPO vai só a soma de quem
              // produziu, sem nome nem valor de cada pessoa, nem para quem
              // compra nem para quem vê as vendas do grupo. O valor de cada
              // uma fica com ela (Meus repasses) e com quem tem o financeiro.
              produtores: c.grupo_vendedor_id ? [] : produtoresSplit.map((p) => ({
                  id: p.id ?? null,
                  nome: p.id ? map.get(p.id)?.nome ?? map.get(p.id)?.username_slug ?? null : null,
                  valor: p.amount ?? 0,
                  subtotal: p.subtotal ?? null,
              })),
          }
        : null;
    // "De quem é" cada item numa venda de GRUPO — alimenta a lista "Para
    // colher e separar" de Nossas Vendas (2026-11-17). Lido do split
    // CONGELADO na compra (`produtores[].post_ids`, `grupo.proprios`), como o
    // repasse: trocar a dona do anúncio depois não muda quem colhe o que já
    // foi vendido, e a pessoa SEM conta (D42) aparece pelo nome congelado.
    // Só para o lado vendedor: quem é quem dentro do grupo é assunto interno.
    // Null em venda pessoal e em compra antiga sem `post_ids` (a tela cai no
    // `vendedor` do item, quem publicou).
    const propriosSplit: any[] = Array.isArray(spRaw?.grupo?.proprios) ? spRaw.grupo.proprios : [];
    const produtoraDoItem = (postId: string | null | undefined) => {
        if (opts.ladoComprador || !c.grupo_vendedor_id || !postId) return null;
        const p = produtoresSplit.find((x) => Array.isArray(x.post_ids) && x.post_ids.includes(postId));
        if (p) {
            const perfil = p.id ? map.get(p.id) : null;
            return {
                chave: p.pessoa_id ? `pessoa:${p.pessoa_id}` : `usuario:${p.id ?? ''}`,
                // Conta vinculada (null = pessoa sem conta): a tela põe os
                // itens de quem está olhando em primeiro, como "você".
                usuario_id: p.id ?? null,
                nome: p.nome ?? perfil?.nome ?? perfil?.username_slug ?? null,
                do_grupo: false,
            };
        }
        if (propriosSplit.some((x) => x?.post_id === postId)) return { chave: 'grupo', usuario_id: null, nome: null, do_grupo: true };
        return null;
    };
    const arrependimentoBase = await CompraService.arrependimentoPublico(c, ctx?.naoPerecivel.get(c.id));
    // Pedido entregue em que tudo o que podia voltar já voltou (ou já está
    // pedido): não há mais o que devolver, mesmo com a janela aberta.
    const arrependimento = arrependimentoBase.elegivel && c.status === 'entregue' && !linhasDev.some((l) => restanteDevolvivel(l) > 0)
        ? { ...arrependimentoBase, elegivel: false, texto: 'Os itens deste pedido que podiam ser devolvidos já foram.' }
        : arrependimentoBase;
    const devPedidoInteiro = devolucaoCompletaOPedido(linhasDev);
    const pixPago = decToNum(c.pagamento?.pix_amount) ?? decToNum(c.total_amount) ?? 0;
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
                  // Melhor Envio: a transportadora busca no endereço de quem
                  // vende (dito por eles na cotação), e a etiqueta comprada
                  // pelo pedido. O id da etiqueta não sai daqui — o cliente
                  // só precisa saber que ela existe.
                  coleta: c.frete_coleta ?? null,
                  // O frete foi cotado com seguro (null = pedido anterior).
                  seguro: c.frete_seguro ?? null,
                  // Nota anexada num pedido cotado sem seguro: a etiqueta vai
                  // custar mais que o frete cobrado (ver seguroForaDaCotacao).
                  seguro_fora_da_cotacao: seguroForaDaCotacao(c),
                  etiqueta: c.frete_me_ordem_id
                      ? { status: c.frete_me_status ?? null, em: c.frete_me_etiqueta_em ?? null }
                      : null,
                  // D117: a postagem digitada (rastreio + valor + recibo) só
                  // vale para pedido antigo, cotado antes da etiqueta
                  // obrigatória, e para compra em nome de grupo. Nos demais a
                  // tela oferece só "Gerar etiqueta".
                  // 2026-12-20: a postagem digitada acabou para todos os pedidos
                  // (ver CompraBase.postagemDeBalcaoPermitida). Sempre falso.
                  balcao: false,
                  // Delivery por km: a distância de rota que entrou na conta.
                  distancia_km: decToNum(c.frete_distancia_km),
                  // Motoboy que aceitou a corrida: quem comprou vê só o nome.
                  motoboy: c.frete_motoboy_aceito_em && c.frete_motoboy_nome ? { nome: c.frete_motoboy_nome } : null,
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
            // Devolução por item (2026-11-24). `parcial`: o pedido em análise
            // é de parte do pedido. `valor_pendente`: quanto quem vende tem a
            // reembolsar agora (pedido inteiro: o que falta, frete incluído).
            // `devolvido_valor`: o que já voltou em devoluções parciais.
            parcial: c.status === 'devolucao_solicitada' && devItens.some((d) => !d.reembolsada_em) && !devPedidoInteiro,
            valor_pendente: c.status === 'devolucao_solicitada'
                ? (devItens.some((d) => !d.reembolsada_em) && !devPedidoInteiro ? devPendenteValor : reais(pixPago - devolvidoValor))
                : null,
            devolvido_valor: devolvidoValor > 0 ? devolvidoValor : null,
        },
        // Arrependimento completo (CDC art. 49): elegível também ANTES da
        // entrega quando há item não perecível; motivo quando não.
        arrependimento,
        pode_arrepender: arrependimento.elegivel,
        // D179: o botão "Não recebi" (também em pedido pago e atrasado).
        nao_recebi: situacaoNaoRecebi(c),
        criado_em: c.timestamp,
        pago_em: c.paid_at,
        cancelado_em: latestPara('cancelado')?.criado_em ?? null,
        comprador: map.get(c.usuario_comprador_id) ?? null,
        // Compra EM NOME do grupo: o comprador de registro (destinatário da
        // nota) — razão social + CNPJ + endereço do grupo, "por {pessoa}".
        // NULL em compra pessoal. `comprador` acima continua sendo a pessoa.
        comprador_grupo: compradorGrupoDto(c, map.get(c.usuario_comprador_id)?.nome ?? null, gruposRef),
        // CPF de quem comprou, gravado no pedido na hora da compra
        // (2026-11-22). Inteiro: este DTO só vai às duas partes do pedido, e
        // quem vende precisa dele para a nota e para a declaração. NULL em
        // compra de grupo (lá vale o CNPJ acima) e em pedido anterior à regra.
        comprador_cpf: !c.grupo_comprador_id && somenteDigitos(c.comprador_documento).length === 11 ? formatarCpf(c.comprador_documento) : null,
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
        contato_whatsapp_vendedor: await zapComMemoria(ctx, `vp:${c.grupo_vendedor_id ?? ''}:${c.usuario_vendedor_id ?? ''}`, () => whatsappDoVendedorParaPedido(c)),
        // Documento de quem vendeu (snapshot da venda): CNPJ inteiro ou CPF
        // mascarado. CPF e CNPJ de MEI saíram da vitrine em 2026-10-31; quem
        // comprou vê aqui.
        vendedor_documento_exibicao: documentoExibicao(c.vendedor_documento),
        contato_whatsapp_comprador: await zapComMemoria(ctx, `c:${c.usuario_comprador_id ?? ''}`, () => whatsappDoComprador(c)),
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
            produtora: produtoraDoItem(i.post_id),
            titulo: i.titulo_snapshot,
            unidade: i.unidade_snapshot,
            rotulo: i.rotulo_snapshot,
            quantidade: i.quantidade,
            quantidade_por_unidade: decToNum(i.quantidade_por_unidade_snapshot),
            preco_unitario: decToNum(i.preco_unitario_snapshot),
            // Devolução por item: perecível não volta; `pode_devolver` é
            // quantas unidades ainda podem entrar num pedido de devolução.
            perecivel: linhaDev.get(i.id)?.perecivel ?? true,
            devolvido: linhaDev.get(i.id)?.devolvido ?? 0,
            devolucao_pendente: linhaDev.get(i.id)?.pendente ?? 0,
            pode_devolver: linhaDev.get(i.id) ? restanteDevolvivel(linhaDev.get(i.id)!) : 0,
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
                  // D123: a cobrança está no banco do grupo e o sistema
                  // confere o pagamento sozinho — a tela avisa que não precisa
                  // de comprovante e oferece o "Já paguei". Falso depois que a
                  // cobrança foi encerrada sem pagar (vale o comprovante).
                  confirmacao_automatica: !!c.pagamento.cobranca_banco && !c.pagamento.cobranca_banco_encerrada_em && c.pagamento.pix_status !== 'paid',
                  // A baixa veio do banco (e não de quem vende).
                  confirmado_pelo_banco: !!c.pagamento.cobranca_banco && c.pagamento.pix_status === 'paid' && c.pagamento.last_webhook_type === 'pix',
                  // Modo manual: o comprador paga DIRETO nesta chave (a do
                  // vendedor/grupo) e manda o comprovante no WhatsApp abaixo
                  // — o vendedor confirma a baixa em "Vendas feitas".
                  chave: c.pagamento.split_mode === 'manual' ? c.pagamento.pix_key ?? null : null,
                  // Mesma regra de whatsappVendedor (só no manual e enquanto não
                  // pago); a memória guarda só o número público do lado.
                  contato_whatsapp: c.pagamento?.split_mode !== 'manual' || c.pagamento?.pix_status === 'paid'
                      ? null
                      : await zapComMemoria(ctx, `pub:${c.grupo_vendedor_id ?? ''}:${c.usuario_vendedor_id ?? ''}`, () => whatsappPublicoDoVendedor(c)),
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
                      // O JSON congelado da divisão traz a chave Pix e o id de
                      // cada produtora do grupo; não sai mais na resposta
                      // (A01-9, 2026-12-21: quem comprava lia a chave — CPF,
                      // telefone ou e-mail — de cada uma). A tela usa `divisao`.
                      detalhe: null,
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
