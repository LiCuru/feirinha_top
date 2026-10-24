"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AtividadeService = exports.rotuloAtividade = exports.isAtividadeTipo = exports.ATIVIDADE_TIPOS = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const denunciaService_1 = require("../social/denunciaService");
const gastoService_1 = require("../gasto/gastoService");
const cardHistoricoService_1 = require("../historico/cardHistoricoService");
const grupoPessoaService_1 = require("../grupo/grupoPessoaService");
const responsavelEmbed_1 = require("../grupo/responsavelEmbed");
/**
 * Atividade — plantio, colheita e fabricação numa entidade só.
 *
 * As três tabelas antigas (plantio / colheita / processamento) eram ~80 %
 * iguais: espécie, grupo (lente), data, descrição, visibilidade em dois
 * degraus (private | public), soft-delete, imagens, comentários, denúncia,
 * gastos. Aqui `tipo`
 * distingue e os poucos campos por tipo são opcionais (quantidade + unidade na
 * colheita; subtipo/lote/taxa de germinação na fabricação; localização no
 * plantio). Os IDs antigos foram preservados na migração. O encadeamento
 * origem → derivada (origem_id) saiu em 2026-10-16: era overengineering.
 *
 * Horas trabalhadas NÃO moram aqui: ficam em trabalho_registro (a fonte única
 * do R$/h de Minhas finanças), com `atividade_id` apontando para cá.
 */
const atividadeRotulo_1 = require("./atividadeRotulo");
var atividadeRotulo_2 = require("./atividadeRotulo");
Object.defineProperty(exports, "ATIVIDADE_TIPOS", { enumerable: true, get: function () { return atividadeRotulo_2.ATIVIDADE_TIPOS; } });
Object.defineProperty(exports, "isAtividadeTipo", { enumerable: true, get: function () { return atividadeRotulo_2.isAtividadeTipo; } });
Object.defineProperty(exports, "rotuloAtividade", { enumerable: true, get: function () { return atividadeRotulo_2.rotuloAtividade; } });
class AtividadeService {
    // ── parsing ───────────────────────────────────────────────────────────────
    static normalizeDescricao(d) {
        if (d == null)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime()))
            throw new errorHandler_1.ValidationError('data inválida');
        return parsed;
    }
    static parseSubtipo(t) {
        if (t == null)
            return null;
        const trimmed = String(t).trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 30)
            throw new errorHandler_1.ValidationError('subtipo muito longo (máximo 30 caracteres)');
        return trimmed;
    }
    static parseLote(l) {
        if (l == null)
            return null;
        const trimmed = String(l).trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 120)
            throw new errorHandler_1.ValidationError('Lote muito longo (máximo 120 caracteres)');
        return trimmed;
    }
    static parseQuantidade(q) {
        if (q == null || q === '')
            return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n))
            throw new errorHandler_1.ValidationError('quantidade inválida');
        if (n < 0)
            throw new errorHandler_1.ValidationError('quantidade não pode ser negativa');
        return n;
    }
    static parseTaxa(q) {
        if (q == null || q === '')
            return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n))
            throw new errorHandler_1.ValidationError('taxa_germinacao inválida');
        if (n < 0 || n > 100)
            throw new errorHandler_1.ValidationError('taxa_germinacao deve estar entre 0 e 100');
        return n;
    }
    static async resolveUnidadeId(unidadeId) {
        if (unidadeId == null)
            return null;
        const trimmed = String(unidadeId).trim();
        if (!trimmed)
            return null;
        const found = await prismaClient_1.prisma.postUnidade.findUnique({ where: { id: trimmed }, select: { id: true } });
        if (!found)
            throw new errorHandler_1.NotFoundError('Unidade');
        return found.id;
    }
    static async resolveLocalizacaoId(id) {
        if (!id)
            return null;
        const loc = await prismaClient_1.prisma.observacaoLocalizacao.findUnique({ where: { id }, select: { id: true } });
        if (!loc)
            throw new errorHandler_1.NotFoundError('Localização');
        return loc.id;
    }
    /** Valida que toda imagem existe, não foi apagada e é do próprio usuário. */
    static async ownImagemIds(creatorId, input) {
        const ids = (input.imagem_ids?.length ? input.imagem_ids : input.imagem_id ? [input.imagem_id] : [])
            .filter((id) => typeof id === 'string' && id.length > 0);
        if (ids.length === 0)
            return ids;
        const imgs = await prismaClient_1.prisma.imagem.findMany({
            where: { id: { in: ids } },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (imgs.length !== ids.length)
            throw new errorHandler_1.NotFoundError('Imagem');
        for (const img of imgs) {
            if (img.deleted)
                throw new errorHandler_1.NotFoundError('Imagem');
            if (img.uploaded_by !== creatorId)
                throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
        }
        return ids;
    }
    /**
     * Resolve os "pais" da atividade nova. Prioridade: planta →
     * produto artesanal → espécie (id ou nome, search-or-create) → nada.
     *
     * Pertencimento (lente): a atividade herda o grupo do pai (planta ou
     * produto) — nunca do body. O pai precisa estar na MESMA lente da
     * requisição (`grupoLenteId`, do header x-grupo-contexto já autorizado no
     * controller); registrar produção do grupo fora da lente dele — ou
     * produção pessoal dentro dela — misturaria os ledgers, então é recusado
     * com a orientação de trocar de lente. Sem pai nenhum, a atividade nasce
     * na lente ativa.
     */
    static async resolveParents(creatorId, input, grupoLenteId) {
        const out = {
            especie_id: null,
            planta_ou_semente_id: input.planta_ou_semente_id ?? null,
            produto_artesanal_id: input.produto_artesanal_id ?? null,
            grupo_id: grupoLenteId,
        };
        const exigirMesmaLente = (grupoDoPai, rotulo) => {
            if ((grupoDoPai ?? null) === (grupoLenteId ?? null))
                return;
            throw new errorHandler_1.ValidationError(grupoDoPai
                ? `${rotulo} é do grupo — registre a atividade na lente do grupo`
                : `${rotulo} é pessoal — registre a atividade fora da lente do grupo`);
        };
        if (out.planta_ou_semente_id) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(creatorId, 'planta', out.planta_ou_semente_id);
            const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
                where: { id: out.planta_ou_semente_id },
                select: { especie_id: true, grupo_id: true },
            });
            if (!planta)
                throw new errorHandler_1.NotFoundError('Planta');
            exigirMesmaLente(planta.grupo_id, 'Esta planta');
            out.especie_id = out.especie_id ?? planta.especie_id;
            out.grupo_id = planta.grupo_id;
        }
        if (out.produto_artesanal_id) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(creatorId, 'produto_artesanal', out.produto_artesanal_id);
            // Produto artesanal particiona como planta: a fabricação herda o
            // grupo dele e exige a lente correspondente.
            const produto = await prismaClient_1.prisma.produtoArtesanal.findUnique({
                where: { id: out.produto_artesanal_id },
                select: { grupo_id: true },
            });
            if (!produto)
                throw new errorHandler_1.NotFoundError('Produto artesanal');
            exigirMesmaLente(produto.grupo_id, 'Este produto');
            out.grupo_id = produto.grupo_id;
        }
        if (out.especie_id)
            return out;
        if (input.especie_id) {
            const found = await prismaClient_1.prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found)
                throw new errorHandler_1.NotFoundError('Espécie');
            out.especie_id = found.id;
            return out;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (nome) {
            if (nome.length > 255)
                throw new errorHandler_1.ValidationError('Nome científico muito longo (máximo 255 caracteres)');
            const existing = await prismaClient_1.prisma.especie.findFirst({
                where: { nome_cientifico: { equals: nome, mode: 'insensitive' } },
                select: { id: true },
            });
            out.especie_id = existing
                ? existing.id
                : (await prismaClient_1.prisma.especie.create({ data: { nome_cientifico: nome }, select: { id: true } })).id;
        }
        return out;
    }
    // ── CRUD ──────────────────────────────────────────────────────────────────
    /** `grupoLenteId` = lente ativa (header x-grupo-contexto), já autorizada
     *  pelo controller via resolveGrupoContexto — nunca vem do body. */
    // ── Histórico do card (2026-10-23): a produção aparece no card do anúncio
    // e no do produto/espécie — o evento vai para todos eles.
    static async rotuloHist(atividadeId) {
        const a = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { tipo: true, subtipo: true, data: true } }).catch(() => null);
        if (!a)
            return 'Produção';
        return `${(0, atividadeRotulo_1.rotuloAtividade)(a.tipo, a.subtipo)}${a.data ? ` de ${cardHistoricoService_1.CardHistoricoService.dataBr(a.data)}` : ''}`;
    }
    static async hist(userId, atividadeId, acao, texto) {
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, await cardHistoricoService_1.CardHistoricoService.cardsDaAtividade(atividadeId), 'producao', acao, texto);
    }
    static async create(creatorId, input, grupoLenteId = null) {
        if (!(0, atividadeRotulo_1.isAtividadeTipo)(input.tipo))
            throw new errorHandler_1.ValidationError('tipo deve ser producao');
        const imagemIds = await this.ownImagemIds(creatorId, input);
        const parents = await this.resolveParents(creatorId, input, grupoLenteId);
        const data = this.parseDate(input.data);
        const descricao = this.normalizeDescricao(input.descricao);
        const subtipo = this.parseSubtipo(input.subtipo);
        const quantidade = this.parseQuantidade(input.quantidade);
        const unidadeId = await this.resolveUnidadeId(input.unidade_id);
        const lote = this.parseLote(input.lote);
        const taxa = this.parseTaxa(input.taxa_germinacao);
        const localizacaoId = await this.resolveLocalizacaoId(input.localizacao_id);
        const horas = input.horas == null || input.horas === '' ? null : Number(input.horas);
        if (horas != null && (!Number.isFinite(horas) || horas <= 0))
            throw new errorHandler_1.ValidationError('Horas deve ser maior que zero');
        // D42 (2026-10-14): de quem é a produção. Valor no body (pessoa do
        // grupo da lente) ou, sem ele, a dona da planta / do produto em que
        // pendura — a mesma regra que o anúncio usa para herdar.
        let responsavelId = null;
        if (input.responsavel_pessoa_id !== undefined && input.responsavel_pessoa_id !== null && input.responsavel_pessoa_id !== '') {
            responsavelId = await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(parents.grupo_id, input.responsavel_pessoa_id);
        }
        else if (parents.grupo_id) {
            responsavelId = parents.planta_ou_semente_id
                ? (await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id: parents.planta_ou_semente_id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id ?? null
                : parents.produto_artesanal_id
                    ? (await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: parents.produto_artesanal_id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id ?? null
                    : null;
        }
        const atividadeId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.atividade.create({
                data: {
                    tipo: input.tipo,
                    subtipo,
                    ...parents,
                    responsavel_pessoa_id: responsavelId,
                    localizacao_id: localizacaoId,
                    data,
                    quantidade,
                    unidade_id: unidadeId,
                    lote,
                    taxa_germinacao: taxa,
                    realizado_por: creatorId,
                    descricao,
                    visibility: 'private',
                    created_by: creatorId,
                },
                select: { id: true },
            });
            for (let i = 0; i < imagemIds.length; i++) {
                await tx.atividadeImagem.create({
                    data: { atividade_id: created.id, imagem_id: imagemIds[i], principal: i === 0, created_by: creatorId },
                });
            }
            return created.id;
        });
        // Horas fora da transação: GastoService valida e grava na lente certa.
        // Sob a lente do grupo as horas são ignoradas (D42: sem horas no grupo).
        if (horas != null && !parents.grupo_id) {
            await gastoService_1.GastoService.addHoras(creatorId, {
                horas, atividade_id: atividadeId,
                data_trabalho: input.data ?? null,
            }, parents.grupo_id);
        }
        await this.hist(creatorId, atividadeId, 'producao_registrada', `${await this.rotuloHist(atividadeId)} registrada`);
        return this.getById(atividadeId, creatorId);
    }
    /** Lente: pessoal = só as do usuário fora de grupo; grupo = SÓ as do grupo
     *  (qualquer membro). Partição estrita, igual à das finanças — a antiga
     *  "ponte" (pessoais aparecendo na lente do grupo) misturava as produções
     *  e deixava anúncio do grupo apontar proveniência pessoal. */
    static async listMine(usuarioId, grupoId = null, tipo = null) {
        const rows = await prismaClient_1.prisma.atividade.findMany({
            where: {
                ...(tipo ? { tipo } : {}),
                ...(grupoId
                    ? { grupo_id: grupoId, deleted: false }
                    : { created_by: usuarioId, grupo_id: null, deleted: false }),
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /**
     * Atividades de uma planta: as penduradas nela e, para quem gere, as avulsas da mesma espécie
     * sem planta (colheita extrativista, fabricação solta). Quem não gere só vê
     * o degrau public não denunciado. "Gerir" é o canManage do
     * ResourceAuthService — dono OU membro com grant `producao` do grupo da
     * planta, para a lente do grupo enxergar a produção completa dela.
     */
    static async listByPlanta(viewerId, plantaId, tipo = null) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true, created_by: true, grupo_id: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const isOwner = await resourceAuthService_1.ResourceAuthService.canManage(viewerId, 'planta', plantaId);
        const orClauses = [{
                planta_ou_semente_id: plantaId,
                ...(isOwner ? {} : { visibility: 'public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } }),
            }];
        // Avulsas da mesma espécie: seguem o ledger da planta — planta pessoal
        // agrega as pessoais do próprio usuário; planta do grupo agrega as do
        // grupo (de qualquer membro). Nunca cruzam de lente.
        if (isOwner) {
            orClauses.push(planta.grupo_id
                ? { planta_ou_semente_id: null, grupo_id: planta.grupo_id, especie_id: planta.especie_id }
                : { planta_ou_semente_id: null, grupo_id: null, especie_id: planta.especie_id, created_by: viewerId });
        }
        const rows = await prismaClient_1.prisma.atividade.findMany({
            where: { deleted: false, ...(tipo ? { tipo } : {}), OR: orClauses },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Resumo de um conjunto de atividades (não excluídas), na ordem da lista
     *  de produção. Autorização é do chamador (D67: produções do card do anúncio). */
    static async listByIds(ids) {
        if (!ids.length)
            return [];
        const rows = await prismaClient_1.prisma.atividade.findMany({
            where: { id: { in: ids }, deleted: false },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Excluídas de uma planta — recuperação, só quem gere a planta. */
    static async listDeletedByPlanta(viewerId, plantaId, tipo = null) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { especie_id: true } });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const rows = await prismaClient_1.prisma.atividade.findMany({
            where: {
                deleted: true, created_by: viewerId, ...(tipo ? { tipo } : {}),
                OR: [
                    { planta_ou_semente_id: plantaId },
                    { planta_ou_semente_id: null, especie_id: planta.especie_id },
                ],
            },
            orderBy: [{ deleted_at: 'desc' }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Fabricações de um produto. Quem gere (dono OU membro com grant `producao`
     *  do grupo do produto) vê todas; quem não gere, só o degrau public. */
    static async listByProdutoArtesanal(viewerId, produtoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);
        const gere = await resourceAuthService_1.ResourceAuthService.canManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prismaClient_1.prisma.atividade.findMany({
            where: {
                produto_artesanal_id: produtoId, deleted: false,
                ...(gere ? {} : { OR: [{ created_by: viewerId }, { visibility: 'public', denuncias: { none: denunciaService_1.DENUNCIA_ATIVA } }] }),
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    static async listDeletedByProdutoArtesanal(viewerId, produtoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prismaClient_1.prisma.atividade.findMany({
            where: { produto_artesanal_id: produtoId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    /** Feed público — só public; sem as próprias, denunciadas ou apagadas. */
    static async listPublic(viewerId, limit = 50, tipo = null) {
        const rows = await prismaClient_1.prisma.atividade.findMany({
            where: {
                ...(tipo ? { tipo } : {}),
                visibility: 'public',
                denuncias: { none: denunciaService_1.DENUNCIA_ATIVA },
                deleted: false,
                created_by: { not: viewerId },
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }
    static async getById(atividadeId, viewerId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'atividade', atividadeId);
        const a = await prismaClient_1.prisma.atividade.findUnique({
            where: { id: atividadeId },
            select: {
                ...this.summarySelect,
                localizacao_id: true,
                realizado_por: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                variedade: { select: { id: true, nome: true } },
                planta_ou_semente: {
                    select: {
                        id: true,
                        planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                        variedade: { select: { id: true, nome: true } },
                    },
                },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect_1.userProfileSelect } },
                },
                trabalho_registros: {
                    orderBy: [{ data_trabalho: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
                    select: { id: true, horas: true, nota: true, data_trabalho: true, created_by: true, created_at: true },
                },
            },
        });
        if (!a)
            throw new errorHandler_1.NotFoundError('Atividade');
        // ZARC saiu do detalhe da atividade com o tipo único (D60, 2026-10-11):
        // "dentro/fora da janela de PLANTIO" só fazia sentido quando a
        // atividade era um plantio. As janelas continuam em "O que plantar".
        const zarc = null;
        const { planta_ou_semente, public_changes, trabalho_registros, variedade, ...rest } = a;
        const summary = this.toSummary({ ...rest, trabalho_registros });
        // Quem só VÊ (visitante deslogado, outra conta num registro público)
        // não recebe o que é de dentro de casa: o id da localização (porta
        // para a coordenada da roça) e, nas horas trabalhadas, a anotação
        // livre e quem lançou. Dona, grupo e admin recebem tudo.
        const gerencia = viewerId ? await resourceAuthService_1.ResourceAuthService.canManage(viewerId, 'atividade', atividadeId) : false;
        return {
            ...summary,
            localizacao_id: gerencia ? a.localizacao_id : null,
            realizado_por: a.realizado_por,
            especie: a.especie,
            // Variedade da atividade; se não marcada, a da planta-mãe (título do compartilhamento).
            variedade: variedade ?? planta_ou_semente?.variedade ?? null,
            zarc,
            visibility_creator: (0, userProfileSelect_1.toUserProfile)(public_changes[0]?.public_changer ?? null),
            planta: planta_ou_semente
                ? { id: planta_ou_semente.id, nome: planta_ou_semente.planta_nomes[0]?.nome ?? null }
                : null,
            registros_horas: trabalho_registros.map((h) => gerencia
                ? { ...h, horas: Number(h.horas) }
                : { id: h.id, horas: Number(h.horas), nota: null, data_trabalho: h.data_trabalho, created_by: null, created_at: h.created_at }),
            is_owner: a.created_by === viewerId,
            // 2026-10-16: quem pode editar é quem GERE (dona, admin raiz ou membro
            // com `producao / gerenciar` do grupo dono) — não só quem cadastrou. O
            // front liga os controles de edição por este campo; `is_owner` segue
            // como autoria.
            pode_gerenciar: gerencia,
        };
    }
    /** Patch dos campos editáveis (os "setQuantidade/setLote/…" antigos). */
    static async update(atividadeId, userId, input) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const data = {};
        if (input.subtipo !== undefined)
            data.subtipo = this.parseSubtipo(input.subtipo);
        if (input.data !== undefined)
            data.data = this.parseDate(input.data);
        if (input.quantidade !== undefined)
            data.quantidade = this.parseQuantidade(input.quantidade);
        if (input.unidade_id !== undefined)
            data.unidade_id = await this.resolveUnidadeId(input.unidade_id);
        if (input.lote !== undefined)
            data.lote = this.parseLote(input.lote);
        if (input.taxa_germinacao !== undefined)
            data.taxa_germinacao = this.parseTaxa(input.taxa_germinacao);
        if (input.descricao !== undefined)
            data.descricao = this.normalizeDescricao(input.descricao);
        if (input.localizacao_id !== undefined)
            data.localizacao_id = await this.resolveLocalizacaoId(input.localizacao_id);
        if (!Object.keys(data).length)
            throw new errorHandler_1.ValidationError('Informe ao menos um campo para atualizar');
        const NOMES = { subtipo: 'título', data: 'data', quantidade: 'quantidade', unidade_id: 'unidade', lote: 'lote', taxa_germinacao: 'taxa de germinação', descricao: 'descrição', localizacao_id: 'local' };
        const antes = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { subtipo: true, data: true, quantidade: true, unidade_id: true, lote: true, taxa_germinacao: true, descricao: true, localizacao_id: true } });
        await prismaClient_1.prisma.atividade.update({ where: { id: atividadeId }, data });
        const mudou = Object.keys(data).filter((k) => String(antes?.[k] ?? '') !== String(data[k] ?? ''));
        if (mudou.length)
            await this.hist(userId, atividadeId, 'producao_editada', `${await this.rotuloHist(atividadeId)} editada: ${mudou.map((k) => NOMES[k] ?? k).join(', ')}`);
        return this.getById(atividadeId, userId);
    }
    /** D42 (2026-10-14): troca "de quem é" a produção — pela lente do grupo dono, producao/gerenciar. */
    static async setResponsavel(atividadeId, userId, grupoLenteId, pessoaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const a = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true, deleted: true } });
        if (!a || a.deleted)
            throw new errorHandler_1.NotFoundError('Atividade');
        if (!a.grupo_id)
            throw new errorHandler_1.ValidationError('Só produção do grupo tem responsável');
        if (grupoLenteId !== a.grupo_id)
            throw new errorHandler_1.ForbiddenError('Troque o responsável pela lente do grupo dono da produção');
        const responsavel = await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(a.grupo_id, pessoaId);
        await prismaClient_1.prisma.atividade.update({ where: { id: atividadeId }, data: { responsavel_pessoa_id: responsavel } });
        const pessoa = responsavel ? await prismaClient_1.prisma.grupoPessoa.findUnique({ where: { id: responsavel }, select: { nome: true } }).catch(() => null) : null;
        await this.hist(userId, atividadeId, 'dono_trocado', `${await this.rotuloHist(atividadeId)}: dono trocado para ${pessoa?.nome ?? 'o grupo'}`);
        return this.getById(atividadeId, userId);
    }
    static async setProdutoArtesanal(atividadeId, userId, produtoId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        // Mesma lente dos dois lados: poder gerenciar
        // os dois não basta — ligar uma atividade pessoal a um produto do
        // grupo (ou de outro grupo) misturaria os ledgers que a lente separa.
        const [ativ, prod] = await Promise.all([
            prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } }),
            prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: produtoId }, select: { grupo_id: true } }),
        ]);
        if ((ativ?.grupo_id ?? null) !== (prod?.grupo_id ?? null)) {
            throw new errorHandler_1.ValidationError('A atividade e o produto precisam ser da mesma conta: os dois pessoais ou os dois do mesmo grupo');
        }
        await prismaClient_1.prisma.atividade.update({ where: { id: atividadeId }, data: { produto_artesanal_id: produtoId } });
        await this.hist(userId, atividadeId, 'producao_vinculada', `${await this.rotuloHist(atividadeId)} ligada a este produto`);
    }
    static async unlinkProdutoArtesanal(atividadeId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        // Antes de desligar: o card que perde a produção é o que precisa saber.
        await this.hist(userId, atividadeId, 'producao_desvinculada', `${await this.rotuloHist(atividadeId)} desligada deste produto`);
        await prismaClient_1.prisma.atividade.update({ where: { id: atividadeId }, data: { produto_artesanal_id: null } });
    }
    /** Muda o degrau de visibilidade e registra em atividade_public. */
    static async setVisibility(atividadeId, userId, visibilityInput) {
        const visibility = (0, socialGraphService_1.normalizeVisibility)(visibilityInput);
        if (!(0, socialGraphService_1.isValidVisibility)(visibility)) {
            throw new errorHandler_1.ValidationError('Visibilidade inválida (private | public)');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const current = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { visibility: true } });
        if (!current)
            throw new errorHandler_1.NotFoundError('Atividade');
        if (current.visibility === visibility)
            return { visibility, public: visibility === 'public' };
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.atividade.update({ where: { id: atividadeId }, data: { visibility } }),
            prismaClient_1.prisma.atividadePublic.create({ data: { atividade_id: atividadeId, visibility, public_by: userId } }),
        ]);
        await this.hist(userId, atividadeId, 'visibilidade', `${await this.rotuloHist(atividadeId)}: agora ${visibility === 'public' ? 'pública' : 'privada'}`);
        return { visibility, public: visibility === 'public' };
    }
    static async setPublic(atividadeId, userId, isPublic) {
        return this.setVisibility(atividadeId, userId, (0, socialGraphService_1.visibilityFromBoolean)(isPublic));
    }
    static async remove(atividadeId, userId) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const result = await prismaClient_1.prisma.atividade.updateMany({
            where: { id: atividadeId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Atividade');
        await this.hist(userId, atividadeId, 'producao_excluida', `${await this.rotuloHist(atividadeId)} excluída`);
    }
    static async restore(atividadeId, userId) {
        // canManage filtra por existência "viva"; a excluída ainda existe —
        // olha direto e confere a autoria.
        const a = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { created_by: true, deleted: true } });
        if (!a || !a.deleted)
            throw new errorHandler_1.NotFoundError('Atividade');
        if (a.created_by !== userId)
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para restaurar esta atividade');
        await prismaClient_1.prisma.atividade.update({ where: { id: atividadeId }, data: { deleted: false, deleted_by: null, deleted_at: null } });
        await this.hist(userId, atividadeId, 'producao_recuperada', `${await this.rotuloHist(atividadeId)} recuperada`);
    }
    // ── Horas trabalhadas (fonte única: trabalho_registro) ────────────────────
    static async listHoras(viewerId, atividadeId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'atividade', atividadeId);
        const rows = await prismaClient_1.prisma.trabalhoRegistro.findMany({
            where: { atividade_id: atividadeId },
            orderBy: [{ data_trabalho: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: { id: true, horas: true, nota: true, data_trabalho: true, created_by: true, created_at: true, hora_inicio_min: true, hora_fim_min: true },
        });
        return rows.map(({ hora_inicio_min, hora_fim_min, ...h }) => ({
            ...h, horas: Number(h.horas),
            hora_inicio: gastoService_1.GastoService.fmtHorario(hora_inicio_min), hora_fim: gastoService_1.GastoService.fmtHorario(hora_fim_min),
        }));
    }
    /** "+ horas" no detalhe: grava na lente da atividade (grupo ou pessoal). */
    static async addHoras(userId, atividadeId, input) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const a = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } });
        if (!a)
            throw new errorHandler_1.NotFoundError('Atividade');
        return gastoService_1.GastoService.addHoras(userId, { ...input, atividade_id: atividadeId }, a.grupo_id);
    }
}
exports.AtividadeService = AtividadeService;
// ── select/serialize compartilhados ───────────────────────────────────────
AtividadeService.summarySelect = {
    id: true,
    tipo: true,
    subtipo: true,
    especie_id: true,
    variedade_id: true,
    grupo_id: true,
    planta_ou_semente_id: true,
    produto_artesanal_id: true,
    data: true,
    quantidade: true,
    unidade_id: true,
    lote: true,
    taxa_germinacao: true,
    descricao: true,
    visibility: true,
    denuncias: { where: denunciaService_1.DENUNCIA_ATIVA, select: { id: true }, take: 1 },
    created_by: true,
    created_at: true,
    responsavel_pessoa_id: true,
    responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
    especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
    // Nome mais recente do produto artesanal (histórico append-only).
    produto_artesanal: { select: { id: true, produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
    // Nome que a pessoa deu à planta (histórico append-only) — é o que ela
    // reconhece ao vincular produção, antes da espécie.
    planta_ou_semente: { select: { id: true, planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
    unidade: { select: { id: true, unidade: true } },
    creator: { select: userProfileSelect_1.userProfileSelect },
    imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        take: 1,
        select: { imagem: { select: { imagem_url: true } } },
    },
    trabalho_registros: { select: { horas: true } },
};
AtividadeService.toSummary = (a) => ({
    id: a.id,
    tipo: a.tipo,
    subtipo: a.subtipo ?? null,
    rotulo: (0, atividadeRotulo_1.rotuloAtividade)(a.tipo, a.subtipo),
    especie_id: a.especie_id,
    variedade_id: a.variedade_id ?? null,
    grupo_id: a.grupo_id,
    planta_ou_semente_id: a.planta_ou_semente_id,
    produto_artesanal_id: a.produto_artesanal_id,
    data: a.data,
    quantidade: a.quantidade,
    unidade_id: a.unidade_id ?? null,
    unidade: a.unidade ? { id: a.unidade.id, unidade: a.unidade.unidade } : null,
    lote: a.lote,
    taxa_germinacao: a.taxa_germinacao,
    descricao: a.descricao,
    visibility: a.visibility,
    public: a.visibility === 'public',
    denounced: (a.denuncias?.length ?? 0) > 0,
    created_by: a.created_by,
    created_at: a.created_at,
    // D42: de quem é a produção; null = do grupo.
    responsavel_pessoa_id: a.responsavel_pessoa_id ?? null,
    responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(a.responsavel ?? null),
    especie: a.especie ?? null,
    produto_artesanal: a.produto_artesanal
        ? { id: a.produto_artesanal.id, nome: a.produto_artesanal.produto_nomes?.[0]?.nome ?? null }
        : null,
    planta: a.planta_ou_semente
        ? { id: a.planta_ou_semente.id, nome: a.planta_ou_semente.planta_nomes?.[0]?.nome ?? null }
        : null,
    creator: (0, userProfileSelect_1.toUserProfile)(a.creator),
    imagem_url: a.imagens?.[0]?.imagem?.imagem_url ?? null,
    horas: Math.round((a.trabalho_registros ?? []).reduce((s, h) => s + Number(h.horas), 0) * 100) / 100,
});
//# sourceMappingURL=atividadeService.js.map