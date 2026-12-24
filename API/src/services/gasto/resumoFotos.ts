import { prisma } from '../../prismaClient';

interface LinhaDoResumo {
    produto_artesanal_id: string | null;
    produto_row_id: string | null;
    vendas: Array<{ produto_id: string }>;
    atividades_producao: Array<{ id: string }>;
}

/**
 * Fotos e descrição de cada linha do resumo de Finanças (o carrossel do card
 * e o que o lápis edita). Tirado de GastoService.resumo em 2026-12-23.
 */
export async function comFotosEDescricao<T extends LinhaDoResumo>(por_especie: T[]) {
    // ── Row thumbnails ───────────────────────────────────────────────────
    // A picture per row: the produto artesanal's own photo (a species row
    // only has the photos of the anúncios sold under it). Batch-resolved,
    // best-effort: rows without photos just render without a thumb.
    const MAX_FOTOS_POR_LINHA = 8;
    const paIdsComFoto = por_especie.filter((e) => e.produto_artesanal_id).map((e) => e.produto_artesanal_id as string);
    const fotosPorPa = new Map<string, string[]>();
    // 2026-10-23: o card de Finanças mostra e edita a descrição e as fotos da
    // ENTIDADE da linha (produto artesanal ou anúncio) — por isso, além das
    // urls do carrossel, as fotos próprias com id (para excluir) e a descrição.
    const descricaoPorPa = new Map<string, string | null>();
    const fotosEditaveisPorPa = new Map<string, { id: string; url: string }[]>();
    const descricaoPorAnuncio = new Map<string, string | null>();
    const fotosEditaveisPorAnuncio = new Map<string, { id: string; url: string }[]>();
    if (paIdsComFoto.length) {
        const pas = await prisma.produtoArtesanal.findMany({
            where: { id: { in: paIdsComFoto } },
            select: {
                id: true,
                produto_descricoes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { descricao: true } },
                produto_imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                    take: MAX_FOTOS_POR_LINHA,
                    select: { id: true, imagem: { select: { imagem_url: true } } },
                },
            },
        });
        for (const pa of pas) {
            const lista = pa.produto_imagens.map((pi) => pi.imagem?.imagem_url).filter((u): u is string => !!u);
            if (lista.length) fotosPorPa.set(pa.id, lista);
            descricaoPorPa.set(pa.id, pa.produto_descricoes[0]?.descricao ?? null);
            fotosEditaveisPorPa.set(pa.id, pa.produto_imagens.flatMap((pi) => pi.imagem?.imagem_url ? [{ id: pi.id, url: pi.imagem.imagem_url }] : []));
        }
    }
    // Fotos dos ANÚNCIOS vendidos na linha entram no carrossel DEPOIS das
    // fotos de produção (produto artesanal): a farinha vendida sob a
    // mandioca aparece no card da mandioca. Para a linha sem produção
    // fotografável (espécie, ou linha por-produto — produto_row_id) elas
    // são as únicas fotos.
    const MAX_FOTOS_COM_ANUNCIOS = 12;
    const fotosPorProduto = new Map<string, string[]>();
    const produtoIdsFoto = [...new Set(por_especie.flatMap((e) => [...e.vendas.map((v) => v.produto_id), ...(e.produto_row_id ? [e.produto_row_id] : [])]))];
    if (produtoIdsFoto.length) {
        const prods = await prisma.produtoVenda.findMany({
            where: { id: { in: produtoIdsFoto } },
            select: {
                id: true,
                descricoes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { descricao: true } },
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                    take: MAX_FOTOS_POR_LINHA,
                    select: { id: true, imagem: { select: { imagem_url: true } } },
                },
            },
        });
        for (const p of prods) {
            const lista = p.imagens.map((pi) => pi.imagem?.imagem_url).filter((u): u is string => !!u);
            if (lista.length) fotosPorProduto.set(p.id, lista);
            descricaoPorAnuncio.set(p.id, p.descricoes[0]?.descricao ?? null);
            fotosEditaveisPorAnuncio.set(p.id, p.imagens.flatMap((pi) => pi.imagem?.imagem_url ? [{ id: pi.id, url: pi.imagem.imagem_url }] : []));
        }
    }
    // Anúncios ligados à linha pela PROVENIÊNCIA (produto_venda_atividade),
    // vendidos ou não no período (2026-10-16): o produto criado pelo
    // "+ produção" do anúncio (D65) não tem foto própria, mas o anúncio tem.
    const ativIdsLinha = [...new Set(por_especie.flatMap((e) => e.atividades_producao.map((a) => a.id)))];
    const fotosPorAtividade = new Map<string, string[]>();
    if (ativIdsLinha.length) {
        const vinculos = await prisma.produtoVendaAtividade.findMany({
            where: { atividade_id: { in: ativIdsLinha }, produto: { excluido_em: null } },
            select: {
                atividade_id: true,
                produto: {
                    select: {
                        imagens: {
                            where: { deleted: false },
                            orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                            take: MAX_FOTOS_POR_LINHA,
                            select: { imagem: { select: { imagem_url: true } } },
                        },
                    },
                },
            },
        });
        for (const v of vinculos) {
            const lista = fotosPorAtividade.get(v.atividade_id) ?? [];
            for (const pi of v.produto.imagens) {
                const url = pi.imagem?.imagem_url;
                if (url && !lista.includes(url)) lista.push(url);
            }
            if (lista.length) fotosPorAtividade.set(v.atividade_id, lista);
        }
    }
    const por_especie_com_foto = por_especie.map((e) => {
        const producao = e.produto_artesanal_id ? fotosPorPa.get(e.produto_artesanal_id) ?? [] : [];
        const imagens = [...producao];
        const addAnuncio = (urls: string[]) => {
            for (const url of urls) {
                if (imagens.length < MAX_FOTOS_COM_ANUNCIOS && !imagens.includes(url)) imagens.push(url);
            }
        };
        // D67: na linha do anúncio, as fotos do anúncio vêm primeiro.
        if (e.produto_row_id) addAnuncio(fotosPorProduto.get(e.produto_row_id) ?? []);
        for (const v of e.vendas) addAnuncio(fotosPorProduto.get(v.produto_id) ?? []);
        for (const a of e.atividades_producao) addAnuncio(fotosPorAtividade.get(a.id) ?? []);
        // Entidade editável da linha (2026-10-23): anúncio ou produto artesanal.
        const descricao = e.produto_row_id ? descricaoPorAnuncio.get(e.produto_row_id) ?? null
            : e.produto_artesanal_id ? descricaoPorPa.get(e.produto_artesanal_id) ?? null : null;
        const fotos_editaveis = e.produto_row_id ? fotosEditaveisPorAnuncio.get(e.produto_row_id) ?? []
            : e.produto_artesanal_id ? fotosEditaveisPorPa.get(e.produto_artesanal_id) ?? [] : [];
        return { ...e, imagens, imagem_url: imagens[0] ?? null, descricao, fotos_editaveis };
    });
    return por_especie_com_foto;
}
