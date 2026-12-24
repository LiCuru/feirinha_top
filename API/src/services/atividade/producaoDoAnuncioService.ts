import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { AtividadeService, CreateAtividadeInput } from './atividadeService';
import { ProdutoArtesanalService } from '../produtoArtesanal/produtoArtesanalService';
import { ProdutoVendaService } from '../marketplace/produtoVendaService';
import { responsavelEmbedSelect, toResponsavelEmbed } from '../grupo/responsavelEmbed';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { TagProdutoService, chaveDaTag, DonoTag } from '../marketplace/tagProdutoService';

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
export class ProducaoDoAnuncioService {
    /** Os cards da tela de Produção (D67, 2026-10-16): TODO anúncio da lente,
     *  cada um com as produções vinculadas a ele (e as do produto artesanal
     *  que guarda a produção dele, para nada ficar escondido). Mesma partição
     *  do `listMine` do Mercado (pessoal: só os meus fora de grupo; grupo: os
     *  aprovados do grupo), sem os excluídos. */
    static async listarAnuncios(userId: string, grupoId: string | null) {
        const rows = await prisma.produtoVenda.findMany({
            where: {
                ...(grupoId
                    // 2026-12-22: vincular uma produção a um anúncio de grupo já
                    // aprovado devolve o anúncio à fila de aprovação. Só com o
                    // filtro de aprovado, o card sumia desta tela junto com a
                    // produção recém-cadastrada (o produto por trás também não
                    // aparece: produto com anúncio vive no card do anúncio).
                    // Anúncio que já tem produção continua aqui, com o aviso.
                    ? { grupo_vendedor_id: grupoId, OR: [{ aprovado_em: { not: null } }, { atividades: { some: { atividade: { deleted: false } } } }] }
                    : { usuario_vendedor_id: userId, grupo_vendedor_id: null }),
                excluido_em: null,
            },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                ativo: true,
                created_at: true,
                aprovado_em: true,
                usuario_vendedor_id: true,
                do_grupo: true,
                grupo_vendedor_id: true,
                responsavel: { select: responsavelEmbedSelect },
                titulos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { titulo: true } },
                descricoes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { descricao: true } },
                // Todas as fotos: a tela de Produção mostra o anúncio como um
                // card igual ao do produto, com carrossel.
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' as const }, { ordem: 'asc' as const }],
                    select: { imagem: { select: { id: true, imagem_url: true } } },
                },
                atividades: { select: { atividade: { select: { id: true, deleted: true, produto_artesanal_id: true } } } },
            },
        });
        // Produções do card: as vinculadas + as do produto artesanal por trás.
        const paIds = [...new Set(rows.flatMap((r) => r.atividades.filter((v) => !v.atividade.deleted).map((v) => v.atividade.produto_artesanal_id).filter((x): x is string => !!x)))];
        const atividadesDosPas = paIds.length
            ? await prisma.atividade.findMany({ where: { produto_artesanal_id: { in: paIds }, deleted: false }, select: { id: true, produto_artesanal_id: true } })
            : [];
        const idsPorPa = new Map<string, string[]>();
        for (const a of atividadesDosPas) {
            const lista = idsPorPa.get(a.produto_artesanal_id!) ?? [];
            lista.push(a.id); idsPorPa.set(a.produto_artesanal_id!, lista);
        }
        const idsPorAnuncio = new Map<string, string[]>();
        for (const r of rows) {
            const ids = new Set<string>();
            for (const v of r.atividades) {
                if (v.atividade.deleted) continue;
                ids.add(v.atividade.id);
                if (v.atividade.produto_artesanal_id) for (const x of idsPorPa.get(v.atividade.produto_artesanal_id) ?? []) ids.add(x);
            }
            idsPorAnuncio.set(r.id, [...ids]);
        }
        const todas = await AtividadeService.listByIds([...new Set([...idsPorAnuncio.values()].flat())]);
        const porId = new Map(todas.map((a) => [a.id, a]));
        // Quem publicou cada anúncio (2026-12-22): o filtro "Quem cadastrou" da
        // tela de Produção só olhava os cards de produto, e quase tudo vive em
        // card de anúncio. Sem relação no Prisma: busca à parte.
        const publicadores = [...new Set(rows.map((r) => r.usuario_vendedor_id).filter((x): x is string => !!x))];
        const perfis = publicadores.length
            ? await prisma.usuario.findMany({ where: { id: { in: publicadores } }, select: userProfileSelect })
            : [];
        const perfilPorId = new Map(perfis.map((u) => [u.id, toUserProfile(u)]));
        return rows.map((r) => ({
            id: r.id,
            titulo: r.titulos[0]?.titulo ?? null,
            descricao: r.descricoes[0]?.descricao ?? null,
            imagem_url: r.imagens[0]?.imagem?.imagem_url ?? null,
            imagens: r.imagens.map((i) => ({ id: i.imagem.id, url: i.imagem.imagem_url })),
            ativo: r.ativo,
            created_at: r.created_at,
            responsavel: toResponsavelEmbed(r.responsavel),
            // 2026-10-23: o card decide por aqui o "De quem é" (do grupo × pessoa) e o "migrar para o grupo".
            do_grupo: r.do_grupo,
            grupo_vendedor_id: r.grupo_vendedor_id,
            /** Anúncio de grupo fora do Mercado até ser aprovado (de novo). */
            aprovacao_pendente: !!r.grupo_vendedor_id && !r.aprovado_em,
            publicado_por: (r.usuario_vendedor_id && perfilPorId.get(r.usuario_vendedor_id)) || null,
            atividades: (idsPorAnuncio.get(r.id) ?? []).map((id) => porId.get(id)).filter((a): a is NonNullable<typeof a> => !!a),
        }));
    }

    /**
     * Cria a produção já vinculada ao anúncio. `grupoLenteId` vem do header
     * autorizado pelo controller (producao/gerenciar); gerenciar o anúncio é
     * conferido aqui (vendedor, ou produtos/gerenciar no grupo dele).
     */
    static async criar(userId: string, produtoVendaId: string, input: CreateAtividadeInput, grupoLenteId: string | null) {
        const { grupoVendedorId } = await ProdutoVendaService.assertCanManage(produtoVendaId, userId);
        if ((grupoVendedorId ?? null) !== (grupoLenteId ?? null)) {
            throw new ValidationError(grupoVendedorId
                ? 'Este anúncio é do grupo — registre a produção na lente do grupo'
                : 'Este anúncio é pessoal — registre a produção fora da lente do grupo');
        }
        // 2026-11-29: produção de anúncio aparece na vitrine, e produção sem
        // foto não se vincula — recusa antes de criar qualquer coisa.
        if (!input.imagem_id && !(input.imagem_ids?.length)) {
            throw new ValidationError('A produção de um anúncio aparece na vitrine, por isso precisa de ao menos uma foto dos produtos. Cadastre-a na aba Produção, com foto.');
        }
        const anuncio = await prisma.produtoVenda.findUnique({
            where: { id: produtoVendaId },
            select: {
                excluido_em: true,
                responsavel_pessoa_id: true,
                titulos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { titulo: true } },
                atividades: {
                    orderBy: { vinculado_em: 'asc' as const },
                    select: { atividade: { select: { id: true, deleted: true, produto_artesanal_id: true, produto_artesanal: { select: { deleted_at: true, grupo_id: true } } } } },
                },
            },
        });
        if (!anuncio || anuncio.excluido_em) throw new NotFoundError('Anúncio');

        // O produto que guarda a produção: o de alguma produção já vinculada
        // (mesma lente, não excluído) ou um novo com o nome do anúncio.
        const vinculadas = anuncio.atividades.map((v) => v.atividade).filter((a) => !a.deleted);
        const existente = vinculadas.find((a) =>
            a.produto_artesanal_id
            && a.produto_artesanal
            && !a.produto_artesanal.deleted_at
            && (a.produto_artesanal.grupo_id ?? null) === (grupoLenteId ?? null));
        let produtoArtesanalId = existente?.produto_artesanal_id ?? null;
        let produtoCriado = false;
        if (!produtoArtesanalId) {
            const nome = (anuncio.titulos[0]?.titulo ?? '').trim() || 'Produto do mercado';
            const pa = await ProdutoArtesanalService.create(userId, {
                nome: nome.slice(0, 255),
                grupo_id: grupoLenteId,
                responsavel_pessoa_id: anuncio.responsavel_pessoa_id,
            });
            produtoArtesanalId = pa.id;
            produtoCriado = true;
        }

        const atividade = await AtividadeService.create(userId, {
            ...input,
            produto_artesanal_id: produtoArtesanalId,
            // A dona da produção é a do anúncio (sem valor explícito).
            responsavel_pessoa_id: input.responsavel_pessoa_id ?? anuncio.responsavel_pessoa_id ?? undefined,
        }, grupoLenteId);

        // Vínculo pelo caminho do Mercado: promove a pública, registra o evento
        // e, em anúncio do grupo, reenvia para aprovação (regra de toda edição).
        await ProdutoVendaService.update(produtoVendaId, userId, {
            atividade_ids: [...vinculadas.map((a) => a.id), atividade.id],
        });

        // Relida depois do vínculo: é aqui que ela já aparece pública.
        const atividadeVinculada = await AtividadeService.getById(atividade.id, userId);
        return { atividade: atividadeVinculada, produto_artesanal_id: produtoArtesanalId, produto_artesanal_criado: produtoCriado };
    }

    /**
     * Produção com o nome da etiqueta (2026-11-27). No cadastro do anúncio, ao
     * lado do "Vincular produção", a pessoa escolhe uma das etiquetas
     * (categorias) do anúncio e a produção dela passa a existir:
     *
     *   1. acha o produto de Produção que JÁ é dessa etiqueta — mesma lente,
     *      mesmo nome da etiqueta e carregando a etiqueta — ou cria um com o
     *      nome dela e a etiqueta pendurada. Assim dois anúncios "hortaliças"
     *      caem no mesmo card, em vez de cada um abrir um card repetido;
     *   2. vincula ao anúncio o registro de produção mais recente desse
     *      produto QUE TENHA FOTO (2026-11-29: sem foto não entra na vitrine);
     *      se não houver nenhum, o card fica criado e o anúncio sem produção
     *      (`vinculada: false`) — o vínculo do anúncio é com um registro de
     *      produção, não com o card;
     *   3. vincula pelo mesmo caminho do "Vincular produção"
     *      (`ProdutoVendaService.update`), como o D65.
     *
     * As produções que o anúncio já tinha vinculadas continuam.
     */
    static async criarDaEtiqueta(userId: string, produtoVendaId: string, etiqueta: string, grupoLenteId: string | null) {
        const nome = (etiqueta ?? '').trim().replace(/\s+/g, ' ');
        if (nome.length < 2) throw new ValidationError('A etiqueta precisa ter ao menos 2 letras para virar produção');
        const { grupoVendedorId } = await ProdutoVendaService.assertCanManage(produtoVendaId, userId);
        if ((grupoVendedorId ?? null) !== (grupoLenteId ?? null)) {
            throw new ValidationError(grupoVendedorId
                ? 'Este anúncio é do grupo — registre a produção na lente do grupo'
                : 'Este anúncio é pessoal — registre a produção fora da lente do grupo');
        }
        const anuncio = await prisma.produtoVenda.findUnique({
            where: { id: produtoVendaId },
            select: {
                excluido_em: true,
                usuario_vendedor_id: true,
                responsavel_pessoa_id: true,
                atividades: { select: { atividade: { select: { id: true, deleted: true } } } },
            },
        });
        if (!anuncio || anuncio.excluido_em) throw new NotFoundError('Anúncio');

        // A etiqueta é do dono da venda — a mesma partição da lente.
        const dono: DonoTag = grupoLenteId ? { grupoId: grupoLenteId } : { usuarioId: anuncio.usuario_vendedor_id! };
        const [tag] = await TagProdutoService.garantir(dono, [nome], userId);

        const candidatos = await prisma.produtoArtesanal.findMany({
            where: {
                deleted_at: null,
                ...(grupoLenteId ? { grupo_id: grupoLenteId } : { grupo_id: null, created_by: userId }),
                tags: { some: { tag_id: tag.id } },
            },
            orderBy: { created_at: 'asc' },
            select: { id: true, produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } },
        });
        const existente = candidatos.find((c) => chaveDaTag(c.produto_nomes[0]?.nome ?? '') === chaveDaTag(nome));
        let produtoArtesanalId = existente?.id ?? null;
        const produtoCriado = !produtoArtesanalId;
        if (!produtoArtesanalId) {
            const pa = await ProdutoArtesanalService.create(userId, {
                nome: tag.nome,
                grupo_id: grupoLenteId,
                responsavel_pessoa_id: anuncio.responsavel_pessoa_id,
            });
            produtoArtesanalId = pa.id;
            await TagProdutoService.definirDoProduto(pa.id, [tag.nome], userId);
        }

        // 2026-11-29: só produção COM foto entra na vitrine. Vincula o registro
        // mais recente que tenha foto; sem nenhum, o card fica criado e o
        // anúncio segue sem produção até a pessoa cadastrar uma com foto
        // (antes criava um registro em branco só para ter o que vincular).
        const recente = await prisma.atividade.findFirst({
            where: { produto_artesanal_id: produtoArtesanalId, deleted: false, imagens: { some: { deleted: false } } },
            orderBy: { created_at: 'desc' },
            select: { id: true },
        });
        const atividadeId = recente?.id ?? null;

        const vinculadas = anuncio.atividades.map((v) => v.atividade).filter((a) => !a.deleted).map((a) => a.id);
        if (atividadeId && !vinculadas.includes(atividadeId)) {
            await ProdutoVendaService.update(produtoVendaId, userId, { atividade_ids: [...vinculadas, atividadeId] });
        }
        return { produto_artesanal_id: produtoArtesanalId, produto_artesanal_criado: produtoCriado, atividade_id: atividadeId, vinculada: !!atividadeId, nome: tag.nome };
    }
}
