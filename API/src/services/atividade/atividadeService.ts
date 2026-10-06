import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { isValidVisibility, normalizeVisibility, visibilityFromBoolean } from '../social/socialGraphService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { ZarcService } from '../geo/zarcService';
import { GastoService } from '../gasto/gastoService';

/**
 * Atividade — plantio, colheita e fabricação numa entidade só.
 *
 * As três tabelas antigas (plantio / colheita / processamento) eram ~80 %
 * iguais: espécie, grupo (lente), data, descrição, visibilidade em dois
 * degraus (private | public), soft-delete, imagens, comentários, denúncia,
 * gastos. Aqui `tipo`
 * distingue e os poucos campos por tipo são opcionais (quantidade + unidade na
 * colheita; subtipo/lote/taxa de germinação na fabricação; localização no
 * plantio). `origem_id` encadeia — colheita vem de um plantio, fabricação de
 * uma colheita — e os IDs antigos foram preservados na migração.
 *
 * Horas trabalhadas NÃO moram aqui: ficam em trabalho_registro (a fonte única
 * do R$/h de Minhas finanças), com `atividade_id` apontando para cá.
 */
import { AtividadeTipo, isAtividadeTipo, rotuloAtividade } from './atividadeRotulo';
export { AtividadeTipo, ATIVIDADE_TIPOS, isAtividadeTipo, rotuloAtividade } from './atividadeRotulo';

export interface CreateAtividadeInput {
    tipo: AtividadeTipo;
    subtipo?: string | null;
    /** Pendurar numa planta — herda a espécie (precisa gerir a planta). */
    planta_ou_semente_id?: string | null;
    /** Fabricação de um produto artesanal — sem espécie (precisa gerir o produto). */
    produto_artesanal_id?: string | null;
    /** Atividade de que esta deriva — herda espécie/planta/produto/grupo. */
    origem_id?: string | null;
    especie_id?: string | null;
    especie_nome_cientifico?: string | null;
    localizacao_id?: string | null;
    data?: string | null;
    quantidade?: number | string | null;
    unidade_id?: string | null;
    lote?: string | null;
    taxa_germinacao?: number | string | null;
    descricao?: string | null;
    imagem_id?: string;
    imagem_ids?: string[];
    /** Horas trabalhadas nesta atividade — vira um trabalho_registro ligado. */
    horas?: number | string | null;
}

export interface UpdateAtividadeInput {
    subtipo?: string | null;
    data?: string | null;
    quantidade?: number | string | null;
    unidade_id?: string | null;
    lote?: string | null;
    taxa_germinacao?: number | string | null;
    descricao?: string | null;
    localizacao_id?: string | null;
}

export class AtividadeService {
    // ── parsing ───────────────────────────────────────────────────────────────
    private static normalizeDescricao(d: string | null | undefined): string | null {
        if (d == null) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        if (trimmed.length > 5000) throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }

    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data inválida');
        return parsed;
    }

    private static parseSubtipo(t: string | null | undefined): string | null {
        if (t == null) return null;
        const trimmed = String(t).trim();
        if (!trimmed) return null;
        if (trimmed.length > 30) throw new ValidationError('subtipo muito longo (máximo 30 caracteres)');
        return trimmed;
    }

    private static parseLote(l: string | null | undefined): string | null {
        if (l == null) return null;
        const trimmed = String(l).trim();
        if (!trimmed) return null;
        if (trimmed.length > 120) throw new ValidationError('Lote muito longo (máximo 120 caracteres)');
        return trimmed;
    }

    private static parseQuantidade(q: number | string | null | undefined): number | null {
        if (q == null || q === '') return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n)) throw new ValidationError('quantidade inválida');
        if (n < 0) throw new ValidationError('quantidade não pode ser negativa');
        return n;
    }

    private static parseTaxa(q: number | string | null | undefined): number | null {
        if (q == null || q === '') return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n)) throw new ValidationError('taxa_germinacao inválida');
        if (n < 0 || n > 100) throw new ValidationError('taxa_germinacao deve estar entre 0 e 100');
        return n;
    }

    private static async resolveUnidadeId(unidadeId: string | null | undefined): Promise<string | null> {
        if (unidadeId == null) return null;
        const trimmed = String(unidadeId).trim();
        if (!trimmed) return null;
        const found = await prisma.postUnidade.findUnique({ where: { id: trimmed }, select: { id: true } });
        if (!found) throw new NotFoundError('Unidade');
        return found.id;
    }

    private static async resolveLocalizacaoId(id: string | null | undefined): Promise<string | null> {
        if (!id) return null;
        const loc = await prisma.observacaoLocalizacao.findUnique({ where: { id }, select: { id: true } });
        if (!loc) throw new NotFoundError('Localização');
        return loc.id;
    }

    /** Valida que toda imagem existe, não foi apagada e é do próprio usuário. */
    private static async ownImagemIds(creatorId: string, input: { imagem_id?: string; imagem_ids?: string[] }): Promise<string[]> {
        const ids = (input.imagem_ids?.length ? input.imagem_ids : input.imagem_id ? [input.imagem_id] : [])
            .filter((id): id is string => typeof id === 'string' && id.length > 0);
        if (ids.length === 0) return ids;
        const imgs = await prisma.imagem.findMany({
            where: { id: { in: ids } },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (imgs.length !== ids.length) throw new NotFoundError('Imagem');
        for (const img of imgs) {
            if (img.deleted) throw new NotFoundError('Imagem');
            if (img.uploaded_by !== creatorId) throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }
        return ids;
    }

    /**
     * Resolve os "pais" da atividade nova. Prioridade: origem → planta →
     * produto artesanal → espécie (id ou nome, search-or-create) → nada.
     *
     * Pertencimento (lente): a atividade herda o grupo do pai (origem ou
     * planta) — nunca do body. O pai precisa estar na MESMA lente da
     * requisição (`grupoLenteId`, do header x-grupo-contexto já autorizado no
     * controller); registrar produção do grupo fora da lente dele — ou
     * produção pessoal dentro dela — misturaria os ledgers, então é recusado
     * com a orientação de trocar de lente. Sem pai nenhum, a atividade nasce
     * na lente ativa.
     */
    private static async resolveParents(creatorId: string, input: CreateAtividadeInput, grupoLenteId: string | null) {
        const out = {
            especie_id: null as string | null,
            planta_ou_semente_id: input.planta_ou_semente_id ?? null,
            produto_artesanal_id: input.produto_artesanal_id ?? null,
            origem_id: input.origem_id ?? null,
            grupo_id: grupoLenteId,
        };
        const exigirMesmaLente = (grupoDoPai: string | null, rotulo: string) => {
            if ((grupoDoPai ?? null) === (grupoLenteId ?? null)) return;
            throw new ValidationError(grupoDoPai
                ? `${rotulo} é do grupo — registre a atividade na lente do grupo`
                : `${rotulo} é pessoal — registre a atividade fora da lente do grupo`);
        };
        if (out.origem_id) {
            await ResourceAuthService.assertCanManage(creatorId, 'atividade', out.origem_id);
            const origem = await prisma.atividade.findUnique({
                where: { id: out.origem_id },
                select: { especie_id: true, planta_ou_semente_id: true, produto_artesanal_id: true, grupo_id: true, deleted: true },
            });
            if (!origem || origem.deleted) throw new NotFoundError('Atividade de origem');
            exigirMesmaLente(origem.grupo_id, 'A atividade de origem');
            out.especie_id = origem.especie_id;
            out.planta_ou_semente_id = out.planta_ou_semente_id ?? origem.planta_ou_semente_id;
            out.produto_artesanal_id = out.produto_artesanal_id ?? origem.produto_artesanal_id;
            out.grupo_id = origem.grupo_id;
        }
        if (out.planta_ou_semente_id) {
            await ResourceAuthService.assertCanManage(creatorId, 'planta', out.planta_ou_semente_id);
            const planta = await prisma.plantaOuSemente.findUnique({
                where: { id: out.planta_ou_semente_id },
                select: { especie_id: true, grupo_id: true },
            });
            if (!planta) throw new NotFoundError('Planta');
            exigirMesmaLente(planta.grupo_id, 'Esta planta');
            out.especie_id = out.especie_id ?? planta.especie_id;
            out.grupo_id = planta.grupo_id;
        }
        if (out.produto_artesanal_id) {
            await ResourceAuthService.assertCanManage(creatorId, 'produto_artesanal', out.produto_artesanal_id);
            // Produto artesanal particiona como planta: a fabricação herda o
            // grupo dele e exige a lente correspondente.
            const produto = await prisma.produtoArtesanal.findUnique({
                where: { id: out.produto_artesanal_id },
                select: { grupo_id: true },
            });
            if (!produto) throw new NotFoundError('Produto artesanal');
            exigirMesmaLente(produto.grupo_id, 'Este produto');
            out.grupo_id = produto.grupo_id;
        }
        if (out.especie_id) return out;

        if (input.especie_id) {
            const found = await prisma.especie.findUnique({ where: { id: input.especie_id }, select: { id: true } });
            if (!found) throw new NotFoundError('Espécie');
            out.especie_id = found.id;
            return out;
        }
        const nome = (input.especie_nome_cientifico ?? '').trim();
        if (nome) {
            if (nome.length > 255) throw new ValidationError('Nome científico muito longo (máximo 255 caracteres)');
            const existing = await prisma.especie.findFirst({
                where: { nome_cientifico: { equals: nome, mode: 'insensitive' } },
                select: { id: true },
            });
            out.especie_id = existing
                ? existing.id
                : (await prisma.especie.create({ data: { nome_cientifico: nome }, select: { id: true } })).id;
        }
        return out;
    }

    // ── CRUD ──────────────────────────────────────────────────────────────────
    /** `grupoLenteId` = lente ativa (header x-grupo-contexto), já autorizada
     *  pelo controller via resolveGrupoContexto — nunca vem do body. */
    static async create(creatorId: string, input: CreateAtividadeInput, grupoLenteId: string | null = null) {
        if (!isAtividadeTipo(input.tipo)) throw new ValidationError('tipo deve ser plantio, colheita ou fabricacao');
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
        if (horas != null && (!Number.isFinite(horas) || horas <= 0)) throw new ValidationError('Horas deve ser maior que zero');

        const atividadeId = await prisma.$transaction(async (tx) => {
            const created = await tx.atividade.create({
                data: {
                    tipo: input.tipo,
                    subtipo,
                    ...parents,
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
            await GastoService.addHoras(creatorId, {
                horas, atividade_id: atividadeId,
                data_trabalho: input.data ?? null,
            }, parents.grupo_id);
        }
        return this.getById(atividadeId, creatorId);
    }

    /** Lente: pessoal = só as do usuário fora de grupo; grupo = SÓ as do grupo
     *  (qualquer membro). Partição estrita, igual à das finanças — a antiga
     *  "ponte" (pessoais aparecendo na lente do grupo) misturava as produções
     *  e deixava anúncio do grupo apontar proveniência pessoal. */
    static async listMine(usuarioId: string, grupoId: string | null = null, tipo: AtividadeTipo | null = null) {
        const rows = await prisma.atividade.findMany({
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
     * Atividades de uma planta: as penduradas nela (qualquer tipo; herdado pela
     * cadeia de origem ao criar) e, para quem gere, as avulsas da mesma espécie
     * sem planta (colheita extrativista, fabricação solta). Quem não gere só vê
     * o degrau public não denunciado. "Gerir" é o canManage do
     * ResourceAuthService — dono OU membro com grant `producao` do grupo da
     * planta, para a lente do grupo enxergar a produção completa dela.
     */
    static async listByPlanta(viewerId: string, plantaId: string, tipo: AtividadeTipo | null = null) {
        await ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);
        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true, created_by: true, grupo_id: true },
        });
        if (!planta) throw new NotFoundError('Planta');
        const isOwner = await ResourceAuthService.canManage(viewerId, 'planta', plantaId);
        const orClauses: any[] = [{
            planta_ou_semente_id: plantaId,
            ...(isOwner ? {} : { visibility: 'public', denuncias: { none: DENUNCIA_ATIVA } }),
        }];
        // Avulsas da mesma espécie: seguem o ledger da planta — planta pessoal
        // agrega as pessoais do próprio usuário; planta do grupo agrega as do
        // grupo (de qualquer membro). Nunca cruzam de lente.
        if (isOwner) {
            orClauses.push(planta.grupo_id
                ? { planta_ou_semente_id: null, grupo_id: planta.grupo_id, especie_id: planta.especie_id }
                : { planta_ou_semente_id: null, grupo_id: null, especie_id: planta.especie_id, created_by: viewerId });
        }
        const rows = await prisma.atividade.findMany({
            where: { deleted: false, ...(tipo ? { tipo } : {}), OR: orClauses },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Excluídas de uma planta — recuperação, só quem gere a planta. */
    static async listDeletedByPlanta(viewerId: string, plantaId: string, tipo: AtividadeTipo | null = null) {
        await ResourceAuthService.assertCanManage(viewerId, 'planta', plantaId);
        const planta = await prisma.plantaOuSemente.findUnique({ where: { id: plantaId }, select: { especie_id: true } });
        if (!planta) throw new NotFoundError('Planta');
        const rows = await prisma.atividade.findMany({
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
    static async listByProdutoArtesanal(viewerId: string, produtoId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);
        const gere = await ResourceAuthService.canManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prisma.atividade.findMany({
            where: {
                produto_artesanal_id: produtoId, deleted: false,
                ...(gere ? {} : { OR: [{ created_by: viewerId }, { visibility: 'public', denuncias: { none: DENUNCIA_ATIVA } }] }),
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    static async listDeletedByProdutoArtesanal(viewerId: string, produtoId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prisma.atividade.findMany({
            where: { produto_artesanal_id: produtoId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Filhas de uma atividade (as colheitas de um plantio, as fabricações de
     *  uma colheita). Visitante deslogado (viewerId null) só vê public. */
    static async listDerivadas(viewerId: string | null, origemId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'atividade', origemId);
        const rows = await prisma.atividade.findMany({
            where: {
                origem_id: origemId, deleted: false,
                OR: [
                    ...(viewerId ? [{ created_by: viewerId }] : []),
                    { visibility: 'public' as const, denuncias: { none: DENUNCIA_ATIVA } },
                ],
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    static async listDeletedDerivadas(viewerId: string, origemId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'atividade', origemId);
        const rows = await prisma.atividade.findMany({
            where: { origem_id: origemId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Feed público — só public; sem as próprias, denunciadas ou apagadas. */
    static async listPublic(viewerId: string, limit = 50, tipo: AtividadeTipo | null = null) {
        const rows = await prisma.atividade.findMany({
            where: {
                ...(tipo ? { tipo } : {}),
                visibility: 'public',
                denuncias: { none: DENUNCIA_ATIVA },
                deleted: false,
                created_by: { not: viewerId },
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    static async getById(atividadeId: string, viewerId: string | null) {
        await ResourceAuthService.assertCanView(viewerId, 'atividade', atividadeId);
        const a = await prisma.atividade.findUnique({
            where: { id: atividadeId },
            select: {
                ...this.summarySelect,
                localizacao_id: true,
                realizado_por: true,
                especie: { select: { id: true, nome_cientifico: true, genero: true, familia: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                variedade: { select: { id: true, nome: true } },
                planta_ou_semente: {
                    select: {
                        id: true,
                        planta_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
                        variedade: { select: { id: true, nome: true } },
                    },
                },
                origem: {
                    select: {
                        id: true, tipo: true, subtipo: true, data: true, descricao: true, visibility: true,
                        creator: { select: userProfileSelect },
                        imagens: {
                            where: { deleted: false },
                            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                            take: 1, select: { imagem: { select: { imagem_url: true } } },
                        },
                    },
                },
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect } },
                },
                trabalho_registros: {
                    orderBy: [{ data_trabalho: { sort: 'desc' as const, nulls: 'last' as const } }, { created_at: 'desc' as const }],
                    select: { id: true, horas: true, nota: true, data_trabalho: true, created_by: true, created_at: true },
                },
            },
        });
        if (!a) throw new NotFoundError('Atividade');

        // ZARC — só faz sentido no plantio; nunca bloqueia a leitura.
        const zarc = a.tipo === 'plantio'
            ? await ZarcService.assessAtividade(atividadeId).catch((err) => {
                console.error('AtividadeService.getById: ZARC assessment failed', err);
                return null;
            })
            : null;

        const { planta_ou_semente, public_changes, trabalho_registros, origem, variedade, ...rest } = a;
        const summary = this.toSummary({ ...rest, origem, trabalho_registros });
        // Quem só VÊ (visitante deslogado, outra conta num registro público)
        // não recebe o que é de dentro de casa: o id da localização (porta
        // para a coordenada da roça) e, nas horas trabalhadas, a anotação
        // livre e quem lançou. Dona, grupo e admin recebem tudo.
        const gerencia = viewerId ? await ResourceAuthService.canManage(viewerId, 'atividade', atividadeId) : false;
        return {
            ...summary,
            localizacao_id: gerencia ? a.localizacao_id : null,
            realizado_por: a.realizado_por,
            especie: a.especie,
            // Variedade da atividade; se não marcada, a da planta-mãe (título do compartilhamento).
            variedade: variedade ?? planta_ou_semente?.variedade ?? null,
            zarc,
            visibility_creator: toUserProfile(public_changes[0]?.public_changer ?? null),
            planta: planta_ou_semente
                ? { id: planta_ou_semente.id, nome: planta_ou_semente.planta_nomes[0]?.nome ?? null }
                : null,
            origem: origem
                ? {
                    ...summary.origem!,
                    visibility: origem.visibility,
                    imagem_url: origem.imagens[0]?.imagem?.imagem_url ?? null,
                    creator: toUserProfile(origem.creator),
                }
                : null,
            registros_horas: trabalho_registros.map((h) => gerencia
                ? { ...h, horas: Number(h.horas) }
                : { id: h.id, horas: Number(h.horas), nota: null, data_trabalho: h.data_trabalho, created_by: null, created_at: h.created_at }),
            is_owner: a.created_by === viewerId,
        };
    }

    /** Patch dos campos editáveis (os "setQuantidade/setLote/…" antigos). */
    static async update(atividadeId: string, userId: string, input: UpdateAtividadeInput) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const data: Record<string, unknown> = {};
        if (input.subtipo !== undefined) data.subtipo = this.parseSubtipo(input.subtipo);
        if (input.data !== undefined) data.data = this.parseDate(input.data);
        if (input.quantidade !== undefined) data.quantidade = this.parseQuantidade(input.quantidade);
        if (input.unidade_id !== undefined) data.unidade_id = await this.resolveUnidadeId(input.unidade_id);
        if (input.lote !== undefined) data.lote = this.parseLote(input.lote);
        if (input.taxa_germinacao !== undefined) data.taxa_germinacao = this.parseTaxa(input.taxa_germinacao);
        if (input.descricao !== undefined) data.descricao = this.normalizeDescricao(input.descricao);
        if (input.localizacao_id !== undefined) data.localizacao_id = await this.resolveLocalizacaoId(input.localizacao_id);
        if (!Object.keys(data).length) throw new ValidationError('Informe ao menos um campo para atualizar');
        await prisma.atividade.update({ where: { id: atividadeId }, data });
        return this.getById(atividadeId, userId);
    }

    /** Encadeia esta atividade a uma origem (herda espécie/planta/produto). */
    static async setOrigem(atividadeId: string, userId: string, origemId: string) {
        if (atividadeId === origemId) throw new ValidationError('Uma atividade não pode ser a própria origem');
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        await ResourceAuthService.assertCanManage(userId, 'atividade', origemId);
        const origem = await prisma.atividade.findUnique({
            where: { id: origemId },
            select: { especie_id: true, planta_ou_semente_id: true, produto_artesanal_id: true, origem_id: true, grupo_id: true },
        });
        if (!origem) throw new NotFoundError('Atividade de origem');
        // Mesma lente dos dois lados: cadeia não cruza ledger pessoal ↔ grupo.
        const alvo = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } });
        if ((alvo?.grupo_id ?? null) !== (origem.grupo_id ?? null)) {
            throw new ValidationError(origem.grupo_id
                ? 'A atividade de origem é do grupo — a cadeia não cruza para a produção pessoal'
                : 'A atividade de origem é pessoal — a cadeia não cruza para a produção do grupo');
        }
        // Sem ciclos: a origem não pode descender desta.
        let cursor = origem.origem_id;
        for (let depth = 0; cursor && depth < 50; depth++) {
            if (cursor === atividadeId) throw new ValidationError('Encadeamento circular de atividades');
            const next = await prisma.atividade.findUnique({ where: { id: cursor }, select: { origem_id: true } });
            cursor = next?.origem_id ?? null;
        }
        await prisma.atividade.update({
            where: { id: atividadeId },
            data: {
                origem_id: origemId,
                especie_id: origem.especie_id,
                planta_ou_semente_id: origem.planta_ou_semente_id,
                produto_artesanal_id: origem.produto_artesanal_id,
            },
        });
    }

    static async unlinkOrigem(atividadeId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        await prisma.atividade.update({ where: { id: atividadeId }, data: { origem_id: null } });
    }

    static async setProdutoArtesanal(atividadeId: string, userId: string, produtoId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        // Mesma lente dos dois lados (a regra do setOrigem): poder gerenciar
        // os dois não basta — ligar uma atividade pessoal a um produto do
        // grupo (ou de outro grupo) misturaria os ledgers que a lente separa.
        const [ativ, prod] = await Promise.all([
            prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } }),
            prisma.produtoArtesanal.findUnique({ where: { id: produtoId }, select: { grupo_id: true } }),
        ]);
        if ((ativ?.grupo_id ?? null) !== (prod?.grupo_id ?? null)) {
            throw new ValidationError('A atividade e o produto precisam ser da mesma conta: os dois pessoais ou os dois do mesmo grupo');
        }
        await prisma.atividade.update({ where: { id: atividadeId }, data: { produto_artesanal_id: produtoId } });
    }

    static async unlinkProdutoArtesanal(atividadeId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        await prisma.atividade.update({ where: { id: atividadeId }, data: { produto_artesanal_id: null } });
    }

    /** Muda o degrau de visibilidade e registra em atividade_public. */
    static async setVisibility(atividadeId: string, userId: string, visibilityInput: unknown) {
        const visibility = normalizeVisibility(visibilityInput);
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public)');
        }
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const current = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { visibility: true } });
        if (!current) throw new NotFoundError('Atividade');
        if (current.visibility === visibility) return { visibility, public: visibility === 'public' };
        await prisma.$transaction([
            prisma.atividade.update({ where: { id: atividadeId }, data: { visibility } }),
            prisma.atividadePublic.create({ data: { atividade_id: atividadeId, visibility, public_by: userId } }),
        ]);
        return { visibility, public: visibility === 'public' };
    }

    static async setPublic(atividadeId: string, userId: string, isPublic: boolean) {
        return this.setVisibility(atividadeId, userId, visibilityFromBoolean(isPublic));
    }

    static async remove(atividadeId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const result = await prisma.atividade.updateMany({
            where: { id: atividadeId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Atividade');
    }

    static async restore(atividadeId: string, userId: string) {
        // canManage filtra por existência "viva"; a excluída ainda existe —
        // olha direto e confere a autoria.
        const a = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { created_by: true, deleted: true } });
        if (!a || !a.deleted) throw new NotFoundError('Atividade');
        if (a.created_by !== userId) throw new ForbiddenError('Você não tem permissão para restaurar esta atividade');
        await prisma.atividade.update({ where: { id: atividadeId }, data: { deleted: false, deleted_by: null, deleted_at: null } });
    }

    // ── Horas trabalhadas (fonte única: trabalho_registro) ────────────────────
    static async listHoras(viewerId: string | null, atividadeId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'atividade', atividadeId);
        const rows = await prisma.trabalhoRegistro.findMany({
            where: { atividade_id: atividadeId },
            orderBy: [{ data_trabalho: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: { id: true, horas: true, nota: true, data_trabalho: true, created_by: true, created_at: true },
        });
        return rows.map((h) => ({ ...h, horas: Number(h.horas) }));
    }

    /** "+ horas" no detalhe: grava na lente da atividade (grupo ou pessoal). */
    static async addHoras(userId: string, atividadeId: string, input: { horas: unknown; nota?: string | null; data_trabalho?: string | null }) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const a = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } });
        if (!a) throw new NotFoundError('Atividade');
        return GastoService.addHoras(userId, { ...input, atividade_id: atividadeId }, a.grupo_id);
    }

    // ── select/serialize compartilhados ───────────────────────────────────────
    private static summarySelect = {
        id: true,
        tipo: true,
        subtipo: true,
        especie_id: true,
        variedade_id: true,
        grupo_id: true,
        planta_ou_semente_id: true,
        produto_artesanal_id: true,
        origem_id: true,
        data: true,
        quantidade: true,
        unidade_id: true,
        lote: true,
        taxa_germinacao: true,
        descricao: true,
        visibility: true,
        denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
        created_by: true,
        created_at: true,
        especie: { select: { id: true, nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
        // Nome mais recente do produto artesanal (histórico append-only).
        produto_artesanal: { select: { id: true, produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
        // Nome que a pessoa deu à planta (histórico append-only) — é o que ela
        // reconhece ao vincular produção, antes da espécie.
        planta_ou_semente: { select: { id: true, planta_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
        origem: { select: { id: true, tipo: true, subtipo: true, data: true, descricao: true } },
        unidade: { select: { id: true, unidade: true } },
        creator: { select: userProfileSelect },
        imagens: {
            where: { deleted: false },
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            take: 1,
            select: { imagem: { select: { imagem_url: true } } },
        },
        trabalho_registros: { select: { horas: true } },
    };

    private static toSummary = (a: any) => ({
        id: a.id,
        tipo: a.tipo as AtividadeTipo,
        subtipo: a.subtipo ?? null,
        rotulo: rotuloAtividade(a.tipo, a.subtipo),
        especie_id: a.especie_id,
        variedade_id: a.variedade_id ?? null,
        grupo_id: a.grupo_id,
        planta_ou_semente_id: a.planta_ou_semente_id,
        produto_artesanal_id: a.produto_artesanal_id,
        origem_id: a.origem_id,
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
        especie: a.especie ?? null,
        produto_artesanal: a.produto_artesanal
            ? { id: a.produto_artesanal.id, nome: a.produto_artesanal.produto_nomes?.[0]?.nome ?? null }
            : null,
        planta: a.planta_ou_semente
            ? { id: a.planta_ou_semente.id, nome: a.planta_ou_semente.planta_nomes?.[0]?.nome ?? null }
            : null,
        origem: a.origem
            ? { id: a.origem.id, tipo: a.origem.tipo, subtipo: a.origem.subtipo ?? null, rotulo: rotuloAtividade(a.origem.tipo, a.origem.subtipo), data: a.origem.data, descricao: a.origem.descricao }
            : null,
        creator: toUserProfile(a.creator),
        imagem_url: a.imagens?.[0]?.imagem?.imagem_url ?? null,
        horas: Math.round((a.trabalho_registros ?? []).reduce((s: number, h: { horas: any }) => s + Number(h.horas), 0) * 100) / 100,
    });
}
