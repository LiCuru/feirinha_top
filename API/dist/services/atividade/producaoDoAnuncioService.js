"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProducaoDoAnuncioService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const atividadeService_1 = require("./atividadeService");
const produtoArtesanalService_1 = require("../produtoArtesanal/produtoArtesanalService");
const produtoVendaService_1 = require("../marketplace/produtoVendaService");
const responsavelEmbed_1 = require("../grupo/responsavelEmbed");
/**
 * Produção a partir do anúncio (D65, 2026-10-16).
 *
 * Antes a pessoa pensava em dois lugares: cadastrava a produção em Produção
 * (debaixo de um produto artesanal) e depois ia ao Mercado abrir o anúncio e
 * "Vincular produção" num seletor. Agora o anúncio que ainda não tem produção
 * aparece na tela de Produção e o "+ produção" dele faz tudo de uma vez:
 *
 *   1. acha (ou cria) o produto artesanal que guarda a produção do anúncio —
 *      criado com o título do anúncio, na mesma lente e com a mesma dona;
 *   2. cria a produção pendurada nesse produto;
 *   3. vincula ao anúncio pelo MESMO caminho do "Vincular produção" do Mercado
 *      (`ProdutoVendaService.update` com `atividade_ids`): a produção vira
 *      pública, o histórico do anúncio ganha o evento e, em anúncio do grupo,
 *      ele volta para a fila de aprovação como qualquer edição.
 *
 * Com isto Finanças e Produção passam a mostrar as mesmas linhas: a venda do
 * anúncio deixa a linha "produto do mercado" e cai na linha do produto.
 *
 * Mora num módulo próprio porque junta três services que não se importam
 * entre si (atividade ← produtoVenda já importa atividade; o ciclo inverso
 * seria frágil).
 */
class ProducaoDoAnuncioService {
    /** Os cards da tela de Produção (D67, 2026-10-16): TODO anúncio da lente,
     *  cada um com as produções vinculadas a ele (e as do produto artesanal
     *  que guarda a produção dele, para nada ficar escondido). Mesma partição
     *  do `listMine` do Mercado (pessoal: só os meus fora de grupo; grupo: os
     *  aprovados do grupo), sem os excluídos. */
    static async listarAnuncios(userId, grupoId) {
        const rows = await prismaClient_1.prisma.produtoVenda.findMany({
            where: {
                ...(grupoId
                    ? { grupo_vendedor_id: grupoId, aprovado_em: { not: null } }
                    : { usuario_vendedor_id: userId, grupo_vendedor_id: null }),
                excluido_em: null,
            },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                ativo: true,
                created_at: true,
                especie_id: true,
                do_grupo: true,
                grupo_vendedor_id: true,
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                // Todas as fotos: a tela de Produção mostra o anúncio como um
                // card igual ao do produto, com carrossel.
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { ordem: 'asc' }],
                    select: { imagem: { select: { id: true, imagem_url: true } } },
                },
                atividades: { select: { atividade: { select: { id: true, deleted: true, produto_artesanal_id: true } } } },
            },
        });
        // Produções do card: as vinculadas + as do produto artesanal por trás.
        const paIds = [...new Set(rows.flatMap((r) => r.atividades.filter((v) => !v.atividade.deleted).map((v) => v.atividade.produto_artesanal_id).filter((x) => !!x)))];
        const atividadesDosPas = paIds.length
            ? await prismaClient_1.prisma.atividade.findMany({ where: { produto_artesanal_id: { in: paIds }, deleted: false }, select: { id: true, produto_artesanal_id: true } })
            : [];
        const idsPorPa = new Map();
        for (const a of atividadesDosPas) {
            const lista = idsPorPa.get(a.produto_artesanal_id) ?? [];
            lista.push(a.id);
            idsPorPa.set(a.produto_artesanal_id, lista);
        }
        const idsPorAnuncio = new Map();
        for (const r of rows) {
            const ids = new Set();
            for (const v of r.atividades) {
                if (v.atividade.deleted)
                    continue;
                ids.add(v.atividade.id);
                if (v.atividade.produto_artesanal_id)
                    for (const x of idsPorPa.get(v.atividade.produto_artesanal_id) ?? [])
                        ids.add(x);
            }
            idsPorAnuncio.set(r.id, [...ids]);
        }
        const todas = await atividadeService_1.AtividadeService.listByIds([...new Set([...idsPorAnuncio.values()].flat())]);
        const porId = new Map(todas.map((a) => [a.id, a]));
        // produto_venda guarda só especie_id (sem relação no Prisma): nomes
        // numa consulta à parte, para o subtítulo do card.
        const especieIds = [...new Set(rows.map((r) => r.especie_id).filter((x) => !!x))];
        const especies = especieIds.length
            ? await prismaClient_1.prisma.especie.findMany({
                where: { id: { in: especieIds } },
                select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } },
            })
            : [];
        const especiePorId = new Map(especies.map((e) => [e.id, e]));
        return rows.map((r) => ({
            id: r.id,
            titulo: r.titulos[0]?.titulo ?? null,
            descricao: r.descricoes[0]?.descricao ?? null,
            imagem_url: r.imagens[0]?.imagem?.imagem_url ?? null,
            imagens: r.imagens.map((i) => ({ id: i.imagem.id, url: i.imagem.imagem_url })),
            especie_nome: (r.especie_id && especiePorId.get(r.especie_id)?.nome_cientifico) ?? null,
            especie_nome_popular: (r.especie_id && especiePorId.get(r.especie_id)?.nomes_populares[0]?.nome_popular) ?? null,
            ativo: r.ativo,
            created_at: r.created_at,
            responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(r.responsavel),
            // 2026-10-23: o card decide por aqui o "De quem é" (do grupo × pessoa) e o "migrar para o grupo".
            do_grupo: r.do_grupo,
            grupo_vendedor_id: r.grupo_vendedor_id,
            atividades: (idsPorAnuncio.get(r.id) ?? []).map((id) => porId.get(id)).filter((a) => !!a),
        }));
    }
    /**
     * Cria a produção já vinculada ao anúncio. `grupoLenteId` vem do header
     * autorizado pelo controller (producao/gerenciar); gerenciar o anúncio é
     * conferido aqui (vendedor, ou produtos/gerenciar no grupo dele).
     */
    static async criar(userId, produtoVendaId, input, grupoLenteId) {
        const { grupoVendedorId } = await produtoVendaService_1.ProdutoVendaService.assertCanManage(produtoVendaId, userId);
        if ((grupoVendedorId ?? null) !== (grupoLenteId ?? null)) {
            throw new errorHandler_1.ValidationError(grupoVendedorId
                ? 'Este anúncio é do grupo — registre a produção na lente do grupo'
                : 'Este anúncio é pessoal — registre a produção fora da lente do grupo');
        }
        const anuncio = await prismaClient_1.prisma.produtoVenda.findUnique({
            where: { id: produtoVendaId },
            select: {
                excluido_em: true,
                responsavel_pessoa_id: true,
                titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                atividades: {
                    orderBy: { vinculado_em: 'asc' },
                    select: { atividade: { select: { id: true, deleted: true, produto_artesanal_id: true, produto_artesanal: { select: { deleted_at: true, grupo_id: true } } } } },
                },
            },
        });
        if (!anuncio || anuncio.excluido_em)
            throw new errorHandler_1.NotFoundError('Anúncio');
        // O produto que guarda a produção: o de alguma produção já vinculada
        // (mesma lente, não excluído) ou um novo com o nome do anúncio.
        const vinculadas = anuncio.atividades.map((v) => v.atividade).filter((a) => !a.deleted);
        const existente = vinculadas.find((a) => a.produto_artesanal_id
            && a.produto_artesanal
            && !a.produto_artesanal.deleted_at
            && (a.produto_artesanal.grupo_id ?? null) === (grupoLenteId ?? null));
        let produtoArtesanalId = existente?.produto_artesanal_id ?? null;
        let produtoCriado = false;
        if (!produtoArtesanalId) {
            const nome = (anuncio.titulos[0]?.titulo ?? '').trim() || 'Produto do mercado';
            const pa = await produtoArtesanalService_1.ProdutoArtesanalService.create(userId, {
                nome: nome.slice(0, 255),
                grupo_id: grupoLenteId,
                responsavel_pessoa_id: anuncio.responsavel_pessoa_id,
            });
            produtoArtesanalId = pa.id;
            produtoCriado = true;
        }
        const atividade = await atividadeService_1.AtividadeService.create(userId, {
            ...input,
            planta_ou_semente_id: null,
            produto_artesanal_id: produtoArtesanalId,
            // A dona da produção é a do anúncio (sem valor explícito).
            responsavel_pessoa_id: input.responsavel_pessoa_id ?? anuncio.responsavel_pessoa_id ?? undefined,
        }, grupoLenteId);
        // Vínculo pelo caminho do Mercado: promove a pública, registra o evento
        // e, em anúncio do grupo, reenvia para aprovação (regra de toda edição).
        await produtoVendaService_1.ProdutoVendaService.update(produtoVendaId, userId, {
            atividade_ids: [...vinculadas.map((a) => a.id), atividade.id],
        });
        // Relida depois do vínculo: é aqui que ela já aparece pública.
        const atividadeVinculada = await atividadeService_1.AtividadeService.getById(atividade.id, userId);
        return { atividade: atividadeVinculada, produto_artesanal_id: produtoArtesanalId, produto_artesanal_criado: produtoCriado };
    }
}
exports.ProducaoDoAnuncioService = ProducaoDoAnuncioService;
//# sourceMappingURL=producaoDoAnuncioService.js.map