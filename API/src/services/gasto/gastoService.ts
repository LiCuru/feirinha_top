import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';

/**
 * Expense records (gastos). A single `gasto` table attributes each expense to
 * exactly one of: a plantio, a colheita, a processamento or a planta_ou_semente
 * (at least one is required — enforced by chk_gasto_alvo in SQL). This service
 * mirrors the per-entity comentário pattern but is generic over the target type.
 *
 * Gastos are *private financial data*: only the owner of the target (the one who
 * can manage it) may add, list or remove them. There is no public listing — the
 * visibility flags on the target are irrelevant here.
 */

export type GastoAlvoTipo = 'plantio' | 'colheita' | 'processamento' | 'planta';

// Maps a target type to its FK column on `gasto`.
const ALVO_FIELD: Record<GastoAlvoTipo, 'plantio_id' | 'colheita_id' | 'processamento_id' | 'planta_ou_semente_id'> = {
    plantio: 'plantio_id',
    colheita: 'colheita_id',
    processamento: 'processamento_id',
    planta: 'planta_ou_semente_id',
};

const NOME_MAX = 255;
const DESCRICAO_MAX = 2000;

export class GastoService {
    // ── Authorization (owner-only) ──────────────────────────────────────────────
    // A gasto's permission is "can you manage its target", so we defer to the
    // shared ResourceAuthService. GastoAlvoTipo is the same union as ResourceTipo.
    private static async assertCanManage(userId: string, tipo: GastoAlvoTipo, alvoId: string): Promise<void> {
        return ResourceAuthService.assertCanManage(userId, tipo, alvoId);
    }

    private static async canManage(userId: string, tipo: GastoAlvoTipo, alvoId: string): Promise<boolean> {
        return ResourceAuthService.canManage(userId, tipo, alvoId);
    }

    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_gasto inválida');
        return parsed;
    }

    private static parseValor(v: unknown): number {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n)) throw new ValidationError('Valor inválido');
        if (n <= 0) throw new ValidationError('Valor deve ser maior que zero');
        // DECIMAL(14,4) — guard against absurd magnitudes before the DB rejects it.
        if (n >= 1e10) throw new ValidationError('Valor muito alto');
        // Round to 4 decimal places to match the column scale.
        return Math.round(n * 1e4) / 1e4;
    }

    private static gastoSelect = {
        id: true,
        nome: true,
        valor: true,
        descricao: true,
        data_gasto: true,
        created_by: true,
        created_at: true,
    } as const;

    private static serialize<T extends { valor: any }>(g: T): Omit<T, 'valor'> & { valor: number } {
        return { ...g, valor: Number(g.valor) };
    }

    // ── CRUD ───────────────────────────────────────────────────────────────────
    static async add(
        userId: string,
        tipo: GastoAlvoTipo,
        alvoId: string,
        input: { nome: string; valor: unknown; descricao?: string | null; data_gasto?: string | null },
    ) {
        await this.assertCanManage(userId, tipo, alvoId);

        const nome = (input.nome ?? '').trim();
        if (!nome) throw new ValidationError('Nome do gasto não pode ser vazio');
        if (nome.length > NOME_MAX) throw new ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        const descricao = (input.descricao ?? '').trim() || null;
        if (descricao && descricao.length > DESCRICAO_MAX) {
            throw new ValidationError(`Descrição muito longa (máximo ${DESCRICAO_MAX} caracteres)`);
        }
        const valor = this.parseValor(input.valor);

        const row = await prisma.gasto.create({
            data: {
                [ALVO_FIELD[tipo]]: alvoId,
                nome,
                valor,
                descricao,
                data_gasto: this.parseDate(input.data_gasto),
                created_by: userId,
            } as any,
            select: this.gastoSelect,
        });
        return this.serialize(row);
    }

    static async list(userId: string, tipo: GastoAlvoTipo, alvoId: string) {
        await this.assertCanManage(userId, tipo, alvoId);
        const rows = await prisma.gasto.findMany({
            where: { [ALVO_FIELD[tipo]]: alvoId, deleted: false },
            orderBy: [
                { data_gasto: { sort: 'asc', nulls: 'last' } },
                { created_at: 'asc' },
            ],
            select: this.gastoSelect,
        });
        return rows.map((r) => this.serialize(r));
    }

    /** Partial update — only the fields present in `input` are touched. */
    static async update(
        userId: string,
        tipo: GastoAlvoTipo,
        alvoId: string,
        gastoId: string,
        input: { nome?: string; valor?: unknown; descricao?: string | null; data_gasto?: string | null },
    ) {
        const existing = await prisma.gasto.findUnique({
            where: { id: gastoId },
            select: { created_by: true, deleted: true, [ALVO_FIELD[tipo]]: true } as any,
        });
        if (!existing || existing.deleted || (existing as any)[ALVO_FIELD[tipo]] !== alvoId) {
            throw new NotFoundError('Gasto');
        }
        const isAuthor = existing.created_by === userId;
        if (!isAuthor && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId); // throws the standard 403
        }

        const data: Record<string, unknown> = {};
        if (input.nome !== undefined) {
            const nome = (input.nome ?? '').trim();
            if (!nome) throw new ValidationError('Nome do gasto não pode ser vazio');
            if (nome.length > NOME_MAX) throw new ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
            data.nome = nome;
        }
        if (input.valor !== undefined) data.valor = this.parseValor(input.valor);
        if (input.descricao !== undefined) {
            const descricao = (input.descricao ?? '').trim() || null;
            if (descricao && descricao.length > DESCRICAO_MAX) {
                throw new ValidationError(`Descrição muito longa (máximo ${DESCRICAO_MAX} caracteres)`);
            }
            data.descricao = descricao;
        }
        if (input.data_gasto !== undefined) data.data_gasto = this.parseDate(input.data_gasto);
        if (!Object.keys(data).length) throw new ValidationError('Informe ao menos um campo para atualizar');

        const row = await prisma.gasto.update({ where: { id: gastoId }, data, select: this.gastoSelect });
        return this.serialize(row);
    }

    static async remove(userId: string, tipo: GastoAlvoTipo, alvoId: string, gastoId: string) {
        const existing = await prisma.gasto.findUnique({
            where: { id: gastoId },
            select: { created_by: true, deleted: true, [ALVO_FIELD[tipo]]: true } as any,
        });
        if (!existing || existing.deleted || (existing as any)[ALVO_FIELD[tipo]] !== alvoId) {
            throw new NotFoundError('Gasto');
        }
        const isAuthor = existing.created_by === userId;
        if (!isAuthor && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId); // throws the standard 403
        }
        await prisma.gasto.update({
            where: { id: gastoId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }

    /**
     * Undo a soft delete. Author-only and keyed by gasto id alone (no target in
     * the route): the trash listing on Minhas finanças spans every target type,
     * and `created_by` is what scopes both that listing and the resumo.
     */
    static async restoreGasto(userId: string, gastoId: string) {
        const existing = await prisma.gasto.findUnique({
            where: { id: gastoId },
            select: { created_by: true, deleted: true },
        });
        if (!existing || !existing.deleted || existing.created_by !== userId) {
            throw new NotFoundError('Gasto');
        }
        const row = await prisma.gasto.update({
            where: { id: gastoId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
            select: this.gastoSelect,
        });
        return this.serialize(row);
    }

    /**
     * The user's soft-deleted finance entries (gastos + atividades), newest
     * deletions first — feeds the recovery ("excluídos") modal. Capped at 100
     * each; older deletions stay recoverable once newer ones are restored.
     */
    static async listExcluidos(userId: string) {
        const [gastos, atividades] = await Promise.all([
            prisma.gasto.findMany({
                where: { created_by: userId, deleted: true },
                orderBy: { deleted_at: 'desc' },
                take: 100,
                select: {
                    id: true, nome: true, valor: true, data_gasto: true, deleted_at: true,
                    plantio_id: true, colheita_id: true, processamento_id: true, planta_ou_semente_id: true,
                },
            }),
            prisma.atividadeFinanceira.findMany({
                where: { created_by: userId, deleted: true },
                orderBy: { deleted_at: 'desc' },
                take: 100,
                select: { id: true, tipo: true, nome: true, valor: true, data_atividade: true, deleted_at: true },
            }),
        ]);
        const alvoTipo = (g: { plantio_id: string | null; colheita_id: string | null; processamento_id: string | null; planta_ou_semente_id: string | null }): GastoAlvoTipo | null =>
            g.plantio_id ? 'plantio' : g.colheita_id ? 'colheita' : g.processamento_id ? 'processamento' : g.planta_ou_semente_id ? 'planta' : null;
        return {
            gastos: gastos.map((g) => ({
                id: g.id, nome: g.nome, valor: Number(g.valor),
                data_gasto: g.data_gasto, deleted_at: g.deleted_at, alvo_tipo: alvoTipo(g),
            })),
            atividades: atividades.map((a) => this.serialize(a)),
        };
    }

    // ── Manual finance entries ("+ Atividade" on Minhas finanças) ───────────────
    // Standalone gasto/ganho rows owned directly by the user — no target entity,
    // so authorization is simply "you created it".
    static async addAtividade(
        userId: string,
        input: {
            tipo: unknown; nome: string; valor: unknown; data_atividade?: string | null;
            categoria?: string | null; processo_rotulo?: string | null;
            especie_id?: string | null; produto_artesanal_id?: string | null;
            plantio_id?: string | null; colheita_id?: string | null; processamento_id?: string | null;
            /** Already-uploaded imagem rows to link (photos-first create flow). */
            imagem_ids?: string[] | null;
        },
        /** Lens: set (pre-authorized in the controller) when writing to a grupo's ledger. */
        grupoId: string | null = null,
    ) {
        const tipo = input.tipo;
        if (tipo !== 'gasto' && tipo !== 'ganho') {
            throw new ValidationError("tipo deve ser 'gasto' ou 'ganho'");
        }
        const nome = (input.nome ?? '').trim();
        if (!nome) throw new ValidationError('Nome da atividade não pode ser vazio');
        if (nome.length > NOME_MAX) throw new ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        const valor = this.parseValor(input.valor);
        const categoria = (input.categoria ?? '').trim() || null;
        if (categoria && categoria.length > NOME_MAX) throw new ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
        const processoRotulo = (input.processo_rotulo ?? '').trim() || null;
        if (processoRotulo && processoRotulo.length > NOME_MAX) throw new ValidationError(`Processamento muito longo (máximo ${NOME_MAX} caracteres)`);

        // Optional attribution (added from a species or produto-artesanal
        // row's details drawer) — at most one of the two. Species are shared
        // botanical entities, so any user may attribute an entry to one; a
        // produto artesanal is private, so it must belong to the caller.
        const especieId = input.especie_id || null;
        const produtoArtesanalId = input.produto_artesanal_id || null;
        if (especieId && produtoArtesanalId) {
            throw new ValidationError('Informe apenas um alvo: especie_id ou produto_artesanal_id');
        }
        if (especieId) {
            const especie = await prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
            if (!especie) throw new NotFoundError('Espécie');
        }
        if (produtoArtesanalId) {
            const pa = await prisma.produtoArtesanal.findUnique({
                where: { id: produtoArtesanalId },
                select: { created_by: true, deleted_at: true },
            });
            if (!pa || pa.deleted_at || pa.created_by !== userId) throw new NotFoundError('Produto artesanal');
        }

        // Optional link to a concrete processo — at most one of the three, and
        // the caller must be able to manage it (same rule as gastos on it).
        const plantioId = input.plantio_id || null;
        const colheitaId = input.colheita_id || null;
        const processamentoId = input.processamento_id || null;
        const processoLinks = [plantioId, colheitaId, processamentoId].filter(Boolean);
        if (processoLinks.length > 1) {
            throw new ValidationError('Informe apenas um processo: plantio_id, colheita_id ou processamento_id');
        }
        if (plantioId) await this.assertCanManage(userId, 'plantio', plantioId);
        if (colheitaId) await this.assertCanManage(userId, 'colheita', colheitaId);
        if (processamentoId) await this.assertCanManage(userId, 'processamento', processamentoId);

        const row = await prisma.atividadeFinanceira.create({
            data: {
                tipo,
                nome,
                categoria,
                processo_rotulo: processoRotulo,
                valor,
                data_atividade: this.parseDate(input.data_atividade),
                especie_id: especieId,
                produto_artesanal_id: produtoArtesanalId,
                plantio_id: plantioId,
                colheita_id: colheitaId,
                processamento_id: processamentoId,
                grupo_id: grupoId,
                created_by: userId,
            },
            select: this.atividadeSelect,
        });

        // Photos-first flow: link pre-uploaded images. Only the caller's own
        // uploads qualify, so one user can't attach another's imagem rows.
        const imagemIds = [...new Set((input.imagem_ids ?? []).filter((v): v is string => typeof v === 'string'))];
        if (imagemIds.length) {
            const proprias = await prisma.imagem.findMany({
                where: { id: { in: imagemIds }, uploaded_by: userId, deleted: false },
                select: { id: true },
            });
            const validas = new Set(proprias.map((i) => i.id));
            let primeira = true;
            for (const id of imagemIds) {
                if (!validas.has(id)) continue;
                await prisma.atividadeFinanceiraImagem.create({
                    data: {
                        atividade_financeira_id: row.id,
                        imagem_id: id,
                        principal: primeira,
                        created_by: userId,
                    },
                });
                primeira = false;
            }
        }
        return this.serialize(row);
    }

    // ── Alvos ("vincular a") — the user's own processos of a species/product ────
    /**
     * The plantios/colheitas/processamentos a lançamento can attach to: the
     * caller's own, for the given species (or the processamentos of a produto
     * artesanal). Feeds the pick-or-create dropdown on the Novo gasto/ganho
     * modals.
     */
    static async listAlvos(userId: string, opts: { especieId?: string | null; produtoArtesanalId?: string | null }, grupoId: string | null = null) {
        const especieId = opts.especieId || null;
        const produtoArtesanalId = opts.produtoArtesanalId || null;
        if (especieId && produtoArtesanalId) throw new ValidationError('Informe apenas um: especie_id ou produto_artesanal_id');
        if (!especieId && !produtoArtesanalId) throw new ValidationError('Informe especie_id ou produto_artesanal_id');

        // Lens: in grupo context the dropdown offers the grupo's processos,
        // not the member's personal ones. Pessoal: só processos FORA de grupo
        // — lançamento pessoal não pendura em produção do grupo (partição).
        const dono = grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null };
        const procRotulo = (tipo: string | null) => (tipo ? `Processamento (${tipo})` : 'Processamento');
        const alvos: { tipo: GastoAlvoTipo; id: string; rotulo: string; data: Date | null }[] = [];
        if (produtoArtesanalId) {
            const procs = await prisma.processamento.findMany({
                where: { produto_artesanal_id: produtoArtesanalId, ...dono, deleted: false },
                orderBy: { created_at: 'desc' },
                select: { id: true, tipo: true, data_processamento: true },
            });
            for (const p of procs) alvos.push({ tipo: 'processamento', id: p.id, rotulo: procRotulo(p.tipo), data: p.data_processamento });
            return alvos;
        }
        const [plantios, colheitas, procs] = await Promise.all([
            prisma.plantio.findMany({
                where: { especie_id: especieId!, ...dono, deleted: false },
                orderBy: { created_at: 'desc' },
                select: { id: true, data_plantio: true },
            }),
            prisma.colheita.findMany({
                where: { especie_id: especieId!, ...dono, deleted: false },
                orderBy: { created_at: 'desc' },
                select: { id: true, data_colheita: true },
            }),
            prisma.processamento.findMany({
                where: { especie_id: especieId!, ...dono, deleted: false },
                orderBy: { created_at: 'desc' },
                select: { id: true, tipo: true, data_processamento: true },
            }),
        ]);
        for (const p of plantios) alvos.push({ tipo: 'plantio', id: p.id, rotulo: 'Plantio', data: p.data_plantio });
        for (const c of colheitas) alvos.push({ tipo: 'colheita', id: c.id, rotulo: 'Colheita', data: c.data_colheita });
        for (const p of procs) alvos.push({ tipo: 'processamento', id: p.id, rotulo: procRotulo(p.tipo), data: p.data_processamento });
        return alvos;
    }

    /**
     * Inline "add a new one" from the alvo dropdown: creates a bare
     * processamento (title only) under the species or produto artesanal so a
     * lançamento can attach to it right away.
     */
    static async createProcessamentoAlvo(
        userId: string,
        input: { especie_id?: string | null; produto_artesanal_id?: string | null; titulo: string },
        /** Lens: pre-authorized grupo context — the new processo belongs to the grupo. */
        grupoId: string | null = null,
    ) {
        const especieId = input.especie_id || null;
        const produtoArtesanalId = input.produto_artesanal_id || null;
        if (especieId && produtoArtesanalId) throw new ValidationError('Informe apenas um: especie_id ou produto_artesanal_id');
        if (!especieId && !produtoArtesanalId) throw new ValidationError('Informe especie_id ou produto_artesanal_id');
        const titulo = (input.titulo ?? '').trim();
        if (!titulo) throw new ValidationError('Título do processamento não pode ser vazio');
        // processamento.tipo is VARCHAR(30) — the Joi schema enforces this too.
        if (titulo.length > 30) throw new ValidationError('Título muito longo (máximo 30 caracteres)');

        if (especieId) {
            const especie = await prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
            if (!especie) throw new NotFoundError('Espécie');
        }
        if (produtoArtesanalId) {
            const pa = await prisma.produtoArtesanal.findUnique({
                where: { id: produtoArtesanalId },
                select: { created_by: true, deleted_at: true },
            });
            if (!pa || pa.deleted_at || pa.created_by !== userId) throw new NotFoundError('Produto artesanal');
        }

        const row = await prisma.processamento.create({
            data: { especie_id: especieId, produto_artesanal_id: produtoArtesanalId, tipo: titulo, grupo_id: grupoId, created_by: userId },
            select: { id: true, tipo: true, data_processamento: true },
        });
        return {
            tipo: 'processamento' as const,
            id: row.id,
            rotulo: row.tipo ? `Processamento (${row.tipo})` : 'Processamento',
            data: row.data_processamento,
        };
    }

    private static atividadeSelect = {
        id: true, tipo: true, nome: true, categoria: true, processo_rotulo: true,
        valor: true, data_atividade: true,
        especie_id: true, produto_artesanal_id: true,
        plantio_id: true, colheita_id: true, processamento_id: true,
        grupo_id: true,
        created_at: true,
    } as const;

    /** Partial update — only the fields present in `input` are touched. */
    static async updateAtividade(
        userId: string,
        atividadeId: string,
        input: { tipo?: unknown; nome?: string; valor?: unknown; data_atividade?: string | null; categoria?: string | null; processo_rotulo?: string | null },
    ) {
        await this.assertPodeGerirAtividade(userId, atividadeId);

        const data: Record<string, unknown> = {};
        if (input.tipo !== undefined) {
            if (input.tipo !== 'gasto' && input.tipo !== 'ganho') {
                throw new ValidationError("tipo deve ser 'gasto' ou 'ganho'");
            }
            data.tipo = input.tipo;
        }
        if (input.nome !== undefined) {
            const nome = (input.nome ?? '').trim();
            if (!nome) throw new ValidationError('Nome da atividade não pode ser vazio');
            if (nome.length > NOME_MAX) throw new ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
            data.nome = nome;
        }
        if (input.valor !== undefined) data.valor = this.parseValor(input.valor);
        if (input.data_atividade !== undefined) data.data_atividade = this.parseDate(input.data_atividade);
        if (input.categoria !== undefined) {
            const categoria = (input.categoria ?? '').trim() || null;
            if (categoria && categoria.length > NOME_MAX) throw new ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
            data.categoria = categoria;
        }
        if (input.processo_rotulo !== undefined) {
            const rotulo = (input.processo_rotulo ?? '').trim() || null;
            if (rotulo && rotulo.length > NOME_MAX) throw new ValidationError(`Processamento muito longo (máximo ${NOME_MAX} caracteres)`);
            data.processo_rotulo = rotulo;
        }
        if (!Object.keys(data).length) throw new ValidationError('Informe ao menos um campo para atualizar');

        const row = await prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data,
            select: this.atividadeSelect,
        });
        return this.serialize(row);
    }

    /**
     * Who may edit / delete / restore a lançamento. Personal entries
     * (grupo_id NULL): only the author. Grupo entries: whoever holds
     * `financeiro / gerenciar` on that grupo — the ledger is the grupo's, so
     * the treasurer can fix a co-member's typo, and someone who left the grupo
     * no longer touches it (even their own rows). Same collective rule
     * ProdutoVendaService.assertCanManage applies to grupo anúncios.
     * `wantDeleted` selects the restore case (row must be soft-deleted).
     */
    private static async assertPodeGerirAtividade(userId: string, atividadeId: string, wantDeleted = false) {
        const existing = await prisma.atividadeFinanceira.findUnique({
            where: { id: atividadeId },
            select: { created_by: true, deleted: true, grupo_id: true },
        });
        if (!existing || existing.deleted !== wantDeleted) throw new NotFoundError('Atividade');
        if (existing.grupo_id) {
            if (!(await GrupoAuthService.hasGrupoGrant(userId, existing.grupo_id, 'financeiro', 'gerenciar'))) {
                throw new NotFoundError('Atividade');
            }
        } else if (existing.created_by !== userId) {
            throw new NotFoundError('Atividade');
        }
    }


    /** Link a pre-uploaded imagem to a lançamento (edit-modal "+ foto"). */
    static async addImagemAtividade(userId: string, atividadeId: string, imagemId: string) {
        await this.assertPodeGerirAtividade(userId, atividadeId);
        const imagem = await prisma.imagem.findFirst({
            where: { id: imagemId, uploaded_by: userId, deleted: false },
            select: { id: true, imagem_url: true },
        });
        if (!imagem) throw new NotFoundError('Imagem');
        const jaTem = await prisma.atividadeFinanceiraImagem.count({
            where: { atividade_financeira_id: atividadeId, deleted: false },
        });
        const link = await prisma.atividadeFinanceiraImagem.create({
            data: {
                atividade_financeira_id: atividadeId,
                imagem_id: imagemId,
                principal: jaTem === 0,
                created_by: userId,
            },
            select: { id: true },
        });
        return { id: link.id, url: imagem.imagem_url };
    }

    /** Soft-delete a lançamento's photo link (edit-modal ×). */
    static async removeImagemAtividade(userId: string, atividadeId: string, linkId: string) {
        await this.assertPodeGerirAtividade(userId, atividadeId);
        const result = await prisma.atividadeFinanceiraImagem.updateMany({
            where: { id: linkId, atividade_financeira_id: atividadeId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Foto');
    }

    static async restoreAtividade(userId: string, atividadeId: string) {
        await this.assertPodeGerirAtividade(userId, atividadeId, true);
        const row = await prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
            select: this.atividadeSelect,
        });
        return this.serialize(row);
    }

    static async removeAtividade(userId: string, atividadeId: string) {
        await this.assertPodeGerirAtividade(userId, atividadeId);
        await prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }

    // ── Report — totals per species and per process ─────────────────────────────
    /**
     * Expenses rolled up two ways:
     *   - por_especie: total + count grouped by species
     *   - por_processo: each plantio/colheita/processamento/planta spent on,
     *     with its line items (what the money went on)
     *
     * Personal mode (grupoId null): the user's own rows, excluding lançamentos
     * written in grupo context — the two ledgers never blend. Grupo mode
     * ("lens", grupoId set — authorization happens in the controller): gastos
     * whose target belongs to the grupo, sales of the grupo's listings, and
     * lançamentos carrying grupo_id.
     */
    static async resumo(userId: string, opts: { from?: string | null; to?: string | null } = {}, grupoId: string | null = null) {
        const rows = await prisma.gasto.findMany({
            where: grupoId
                ? {
                    deleted: false,
                    OR: [
                        { plantio: { grupo_id: grupoId } },
                        { colheita: { grupo_id: grupoId } },
                        { processamento: { grupo_id: grupoId } },
                        { planta_ou_semente: { grupo_id: grupoId } },
                    ],
                }
                : {
                    created_by: userId,
                    deleted: false,
                    // Lente pessoal SEM NADA de grupo: gasto pendurado em
                    // processo do grupo é contabilidade do grupo — vive no
                    // ledger de Nossas Finanças e na face "minhas" da lente
                    // dele, nunca aqui.
                    NOT: {
                        OR: [
                            { plantio: { grupo_id: { not: null } } },
                            { colheita: { grupo_id: { not: null } } },
                            { processamento: { grupo_id: { not: null } } },
                            { planta_ou_semente: { grupo_id: { not: null } } },
                        ],
                    },
                },
            orderBy: [{ data_gasto: { sort: 'asc', nulls: 'last' } }, { created_at: 'asc' }],
            select: {
                id: true,
                nome: true,
                valor: true,
                descricao: true,
                data_gasto: true,
                created_at: true,
                plantio_id: true,
                colheita_id: true,
                processamento_id: true,
                planta_ou_semente_id: true,
                plantio: { select: { especie_id: true, data_plantio: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } } } },
                colheita: { select: { especie_id: true, data_colheita: true, descricao: true, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } } } },
                processamento: { select: { especie_id: true, tipo: true, data_processamento: true, descricao: true, produto_artesanal_id: true, produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } }, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } } } },
                planta_ou_semente: {
                    select: {
                        especie_id: true,
                        especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                        planta_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
                    },
                },
            },
        });

        // Date-range bounds (inclusive). The effective date of an expense is its
        // data_gasto when set, otherwise the record's created_at — so undated
        // expenses still land in a span via when they were registered.
        const fromTs = opts.from ? Date.parse(opts.from) : NaN;
        const toTs = opts.to ? Date.parse(`${opts.to}T23:59:59.999`) : NaN;
        const inRange = (g: { data_gasto: Date | null; created_at: Date }): boolean => {
            const eff = (g.data_gasto ?? g.created_at).getTime();
            if (!Number.isNaN(fromTs) && eff < fromTs) return false;
            if (!Number.isNaN(toTs) && eff > toTs) return false;
            return true;
        };
        const round = (n: number) => Math.round(n * 1e4) / 1e4;

        const SEM_ESPECIE = '__sem_especie__';
        type ProcGroup = {
            tipo: GastoAlvoTipo; alvo_id: string;
            especie_id: string | null; especie_nome: string | null;
            data: Date | null; rotulo: string;
            total: number;
            itens: { id: string; nome: string; valor: number; descricao: string | null; data_gasto: Date | null }[];
        };
        // Uma linha por COMPRA dentro do drawer de vendas — as vendas
        // discriminadas, como na face "minhas" da lente de grupo.
        type VendaCompraLinha = { compra_id: string; data: Date; quantidade: number; receita: number };
        type VendaGroup = { produto_id: string; titulo: string; unidades: number; receita: number; compras: VendaCompraLinha[] };
        type AtividadeItem = {
            id: string; tipo: 'gasto' | 'ganho'; nome: string;
            categoria: string | null; processo_rotulo: string | null; processo_data: Date | null;
            valor: number; data_atividade: Date | null;
            /** Photos on this entry ({link id, url}) — cards aggregate the urls;
             *  the edit modal removes by link id. */
            imagens: { id: string; url: string }[];
        };
        type EspGroup = {
            especie_id: string | null; especie_nome: string | null; especie_nome_popular: string | null;
            // Set when this group is a produto artesanal rather than a species —
            // it renders as its own top-level row exactly like a species does.
            produto_artesanal_id: string | null;
            // Set when this group is um PRODUTO VENDIDO sem vínculo de espécie/
            // produto artesanal — cada anúncio vira sua própria linha (com
            // barras), em vez de tudo desabar num "outros produtos" só. O id
            // também serve de chave única de linha no front.
            produto_row_id: string | null;
            total: number; count: number;
            processos: Map<string, ProcGroup>;
            earned: number;
            vendas: Map<string, VendaGroup>;
            atividades: AtividadeItem[];
        };
        const porEspecie = new Map<string, EspGroup>();
        const ensureEsp = (
            key: string, especieId: string | null, nome: string | null, popular: string | null,
            produtoArtesanalId: string | null = null,
            produtoRowId: string | null = null,
        ): EspGroup => {
            let e = porEspecie.get(key);
            if (!e) {
                e = {
                    especie_id: especieId, especie_nome: nome, especie_nome_popular: popular,
                    produto_artesanal_id: produtoArtesanalId,
                    produto_row_id: produtoRowId,
                    total: 0, count: 0, processos: new Map<string, ProcGroup>(), earned: 0, vendas: new Map<string, VendaGroup>(),
                    atividades: [],
                };
                porEspecie.set(key, e);
            } else {
                // Backfill names if an earlier (gastos-only or sales-only) pass left them null.
                if (!e.especie_nome && nome) e.especie_nome = nome;
                if (!e.especie_nome_popular && popular) e.especie_nome_popular = popular;
            }
            return e;
        };

        for (const g of rows) {
            if (!inRange(g)) continue;
            const valor = Number(g.valor);

            // Resolve which target this gasto points at + its species + a label.
            let tipo: GastoAlvoTipo;
            let alvoId: string;
            let especieId: string | null = null;
            let especieNome: string | null = null;
            let especieNomePopular: string | null = null;
            // Produto-artesanal attribution: a processamento owned by an
            // artisanal product groups under that product, not a species.
            let paId: string | null = null;
            let paNome: string | null = null;
            let data: Date | null = null;
            let rotulo = '';
            if (g.plantio_id && g.plantio) {
                tipo = 'plantio'; alvoId = g.plantio_id;
                especieId = g.plantio.especie_id; especieNome = g.plantio.especie?.nome_cientifico ?? null;
                especieNomePopular = g.plantio.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.plantio.data_plantio; rotulo = 'Plantio';
            } else if (g.colheita_id && g.colheita) {
                tipo = 'colheita'; alvoId = g.colheita_id;
                especieId = g.colheita.especie_id; especieNome = g.colheita.especie?.nome_cientifico ?? null;
                especieNomePopular = g.colheita.especie?.nomes_populares[0]?.nome_popular ?? null;
                data = g.colheita.data_colheita; rotulo = 'Colheita';
            } else if (g.processamento_id && g.processamento) {
                tipo = 'processamento'; alvoId = g.processamento_id;
                especieId = g.processamento.especie_id; especieNome = g.processamento.especie?.nome_cientifico ?? null;
                especieNomePopular = g.processamento.especie?.nomes_populares[0]?.nome_popular ?? null;
                paId = g.processamento.produto_artesanal_id;
                paNome = g.processamento.produto_artesanal?.produto_nomes[0]?.nome ?? null;
                data = g.processamento.data_processamento;
                rotulo = g.processamento.tipo ? `Processamento (${g.processamento.tipo})` : 'Processamento';
            } else if (g.planta_ou_semente_id && g.planta_ou_semente) {
                tipo = 'planta'; alvoId = g.planta_ou_semente_id;
                especieId = g.planta_ou_semente.especie_id; especieNome = g.planta_ou_semente.especie?.nome_cientifico ?? null;
                especieNomePopular = g.planta_ou_semente.especie?.nomes_populares[0]?.nome_popular ?? null;
                rotulo = g.planta_ou_semente.planta_nomes[0]?.nome ?? 'Planta';
            } else {
                continue; // orphan (target soft-deleted out of view) — skip
            }

            // Produto-artesanal processamentos get their own top-level group
            // (keyed off the species namespace via the `pa:` prefix); the
            // product's current name lands in the popular-name slot so the
            // frontend renders it exactly like a species title.
            const ekey = paId ? `pa:${paId}` : (especieId ?? SEM_ESPECIE);
            const eAgg = paId
                ? ensureEsp(ekey, null, null, paNome ?? 'Produto artesanal', paId)
                : ensureEsp(ekey, especieId, especieNome, especieNomePopular);
            eAgg.total += valor; eAgg.count += 1;

            // Nest the process group inside its species.
            const pkey = `${tipo}:${alvoId}`;
            const pAgg = eAgg.processos.get(pkey) ?? {
                tipo, alvo_id: alvoId, especie_id: especieId, especie_nome: especieNome,
                data, rotulo, total: 0, itens: [],
            };
            pAgg.total += valor;
            pAgg.itens.push({ id: g.id, nome: g.nome, valor, descricao: g.descricao, data_gasto: g.data_gasto });
            eAgg.processos.set(pkey, pAgg);
        }

        // ── Earnings from marketplace sales (seller side) ────────────────────────
        // A sale counts as earned once it's paid and not refunded/cancelled. Each
        // sold product is mapped to a species through its provenance link
        // (processamento → colheita → plantio especie_id, first available).
        const EARNING_STATUS = ['pago', 'separado', 'conferido', 'entregue'];
        // Grupo mode earns through the grupo's listings (grupo_vendedor_id);
        // personal mode through the user's own sales.
        let grupoPostIds: string[] | null = null;
        if (grupoId) {
            const posts = await prisma.produtoVenda.findMany({
                where: { grupo_vendedor_id: grupoId },
                select: { id: true },
            });
            grupoPostIds = posts.map((p) => p.id);
        }
        const vendaRows = await prisma.compraProduto.findMany({
            where: grupoPostIds
                ? { post_id: { in: grupoPostIds }, compra: { status: { in: EARNING_STATUS } } }
                // Lente pessoal: SÓ vendas feitas como pessoa (compra sem
                // grupo). Vendas sob a marca de um grupo — mesmo com este
                // usuário como vendedor — pertencem à lente do grupo.
                : { compra: { usuario_vendedor_id: userId, grupo_vendedor_id: null, status: { in: EARNING_STATUS } } },
            select: {
                post_id: true,
                quantidade: true,
                preco_unitario_snapshot: true,
                titulo_snapshot: true,
                compra: { select: { id: true, paid_at: true, timestamp: true } },
            },
        });
        const inRangeSale = (c: { paid_at: Date | null; timestamp: Date }): boolean => {
            const eff = (c.paid_at ?? c.timestamp).getTime();
            if (!Number.isNaN(fromTs) && eff < fromTs) return false;
            if (!Number.isNaN(toTs) && eff > toTs) return false;
            return true;
        };
        // ── Frete — card PRÓPRIO, fora dos totais ─────────────────────────
        // O que entrou de frete nas vendas (correios ou entrega na cidade,
        // pago pelo comprador) e o que saiu no balcão dos Correios
        // (frete_custo_real, informado na baixa da entrega). Não soma em
        // total_geral/total_earned: os totais são de produção e produto —
        // frete é repasse de custo, não receita nem gasto de produção.
        const freteRows = await prisma.compra.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId, status: { in: EARNING_STATUS } }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: null, status: { in: EARNING_STATUS } },
            select: {
                id: true,
                status: true,
                total_amount: true,
                frete_metodo: true,
                frete_valor: true,
                frete_custo_real: true,
                paid_at: true,
                timestamp: true,
                itens: { select: { titulo_snapshot: true, quantidade: true, preco_unitario_snapshot: true } },
                // O que já foi PAGO ao membro que fez a entrega (repasse com
                // papel 'entrega') — a saída que espelha o recebido local, como
                // o custo_real espelha o recebido Correios. Só existe no fluxo
                // de grupo; em vendas pessoais a lista vem vazia — a lente
                // pessoal fica limpa por construção, não por filtro no front.
                // `usuario_id` vira NOME público adiante; o snapshot de
                // pix_key do repasse NUNCA entra neste payload.
                repasses: { where: { papel: 'entrega' }, select: { valor: true, usuario_id: true } },
            },
        });
        // Extrato do frete: uma linha por movimento (recebido na venda, pago na
        // postagem), referenciando o pedido — nunca o comprador. A linha de
        // recebido Correios sem custo_real ainda é "postagem pendente": é
        // exatamente onde o saldo do card está temporariamente inflado.
        interface FreteMovimento { compra_id: string; data: Date; metodo: string; tipo: 'recebido' | 'pago'; valor: number; pendente: boolean }
        // Resumo FINANCEIRO do pedido para o modal do extrato — itens, total,
        // status e números do frete. Deliberadamente sem comprador/endereço:
        // acesso a finanças não é acesso operacional; a visão completa vive em
        // Entregas/Vendas, onde os grants certos são checados.
        interface FretePedidoItem { titulo: string; quantidade: number; valor_unitario: number }
        // `entregador` é identidade PÚBLICA (nome + slug do perfil /u/:slug) —
        // nunca a chave Pix do repasse.
        interface FreteEntregador { nome: string | null; username_slug: string | null }
        interface FretePedido { compra_id: string; data: Date; status: string; metodo: string; total: number; frete_recebido: number; frete_pago: number | null; frete_pago_entregador: number | null; entregador: FreteEntregador | null; itens: FretePedidoItem[] }
        const freteExtrato: FreteMovimento[] = [];
        const fretePedidos: FretePedido[] = [];
        // compra_id → id de quem recebeu o repasse de entrega (UM por compra —
        // invariante de uq_repasse_entrega_unica); hidratado em lote para o
        // nome público depois do loop.
        const entregadorIdPorPedido = new Map<string, string>();
        const frete = { recebido_correios: 0, recebido_local: 0, pago_correios: 0, pago_entregador: 0, extrato: [] as FreteMovimento[], pedidos: [] as FretePedido[] };
        for (const f of freteRows) {
            if (!inRangeSale(f)) continue;
            const data = f.paid_at ?? f.timestamp;
            const valor = Number(f.frete_valor ?? 0);
            // Repasses de papel 'entrega' já pagos deste pedido (regime de
            // caixa, como o custo_real). Atribuídos à data do pedido para as
            // linhas do mesmo pedido ficarem juntas no extrato.
            const pagoEntregador = f.repasses.reduce((s, r) => s + Number(r.valor), 0);
            if (valor > 0 && f.frete_metodo === 'correios') frete.recebido_correios += valor;
            else if (valor > 0 && f.frete_metodo === 'local') frete.recebido_local += valor;
            const temMovimento = (valor > 0 && (f.frete_metodo === 'correios' || f.frete_metodo === 'local')) || f.frete_custo_real != null || pagoEntregador > 0;
            if (valor > 0 && (f.frete_metodo === 'correios' || f.frete_metodo === 'local')) {
                freteExtrato.push({
                    compra_id: f.id, data, metodo: f.frete_metodo, tipo: 'recebido', valor: round(valor),
                    pendente: f.frete_metodo === 'correios' && f.frete_custo_real == null,
                });
            }
            if (f.frete_custo_real != null) {
                frete.pago_correios += Number(f.frete_custo_real);
                freteExtrato.push({
                    compra_id: f.id, data, metodo: 'correios', tipo: 'pago',
                    valor: round(Number(f.frete_custo_real)), pendente: false,
                });
            }
            if (pagoEntregador > 0) {
                frete.pago_entregador += pagoEntregador;
                freteExtrato.push({
                    compra_id: f.id, data, metodo: 'entregador', tipo: 'pago',
                    valor: round(pagoEntregador), pendente: false,
                });
                const entregadorId = f.repasses.find((r) => r.usuario_id)?.usuario_id;
                if (entregadorId) entregadorIdPorPedido.set(f.id, entregadorId);
            }
            if (temMovimento) {
                fretePedidos.push({
                    compra_id: f.id, data, status: f.status, metodo: f.frete_metodo ?? 'local',
                    total: round(Number(f.total_amount ?? 0)),
                    frete_recebido: round(valor),
                    frete_pago: f.frete_custo_real != null ? round(Number(f.frete_custo_real)) : null,
                    frete_pago_entregador: pagoEntregador > 0 ? round(pagoEntregador) : null,
                    entregador: null,
                    itens: f.itens.map((i) => ({
                        titulo: i.titulo_snapshot ?? 'Produto',
                        quantidade: i.quantidade,
                        valor_unitario: round(Number(i.preco_unitario_snapshot)),
                    })),
                });
            }
        }
        frete.recebido_correios = round(frete.recebido_correios);
        frete.recebido_local = round(frete.recebido_local);
        frete.pago_correios = round(frete.pago_correios);
        frete.pago_entregador = round(frete.pago_entregador);
        // Nome público de quem entregou, para o modal do pedido. Quem vê o
        // resumo do grupo tem financeiro/visualizar — o MESMO grant das telas
        // de repasse, que já mostram os favorecidos; nada de exposição nova.
        const todosEntregadorIds = [...new Set(entregadorIdPorPedido.values())];
        if (todosEntregadorIds.length) {
            const perfis = await fetchUserProfiles(todosEntregadorIds);
            for (const p of fretePedidos) {
                const id = entregadorIdPorPedido.get(p.compra_id);
                const perfil = id ? perfis.get(id) : undefined;
                if (perfil) p.entregador = { nome: perfil.nome, username_slug: perfil.username_slug };
            }
        }
        // Mais recente primeiro; dentro do mesmo pedido, recebido antes de pago.
        frete.extrato = freteExtrato.sort((a, b) =>
            b.data.getTime() - a.data.getTime()
            || a.compra_id.localeCompare(b.compra_id)
            || (a.tipo === 'recebido' ? -1 : 1));
        frete.pedidos = fretePedidos;

        const salesByProduct = new Map<string, VendaGroup>();
        for (const v of vendaRows) {
            if (!inRangeSale(v.compra)) continue;
            const receita = Number(v.preco_unitario_snapshot) * v.quantidade;
            const agg = salesByProduct.get(v.post_id)
                ?? { produto_id: v.post_id, titulo: v.titulo_snapshot ?? 'Produto', unidades: 0, receita: 0, compras: [] };
            agg.unidades += v.quantidade;
            agg.receita += receita;
            // Variantes do mesmo produto na mesma compra fundem numa linha.
            const linha = agg.compras.find((l) => l.compra_id === v.compra.id);
            if (linha) {
                linha.quantidade += v.quantidade;
                linha.receita = round(linha.receita + receita);
            } else {
                agg.compras.push({
                    compra_id: v.compra.id,
                    data: v.compra.paid_at ?? v.compra.timestamp,
                    quantidade: v.quantidade,
                    receita: round(receita),
                });
            }
            salesByProduct.set(v.post_id, agg);
        }

        // Resolve each sold product → species (or produto artesanal) via its
        // provenance link. A product made from a produto-artesanal
        // processamento earns into that product's group, mirroring how its
        // gastos group above.
        const postIds = [...salesByProduct.keys()];
        const prodEspecie = new Map<string, { especie_id: string | null; nome: string | null; popular: string | null; pa_id: string | null; pa_nome: string | null }>();
        if (postIds.length) {
            const especieSel = {
                select: {
                    especie_id: true,
                    especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                },
            };
            const processamentoSel = {
                select: {
                    ...especieSel.select,
                    produto_artesanal_id: true,
                    produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
                },
            };
            const prods = await prisma.produtoVenda.findMany({
                where: { id: { in: postIds } },
                select: { id: true, plantio: especieSel, colheita: especieSel, processamento: processamentoSel },
            });
            for (const p of prods) {
                const src = p.processamento ?? p.colheita ?? p.plantio ?? null;
                prodEspecie.set(p.id, {
                    especie_id: src?.especie_id ?? null,
                    nome: src?.especie?.nome_cientifico ?? null,
                    popular: src?.especie?.nomes_populares[0]?.nome_popular ?? null,
                    pa_id: p.processamento?.produto_artesanal_id ?? null,
                    pa_nome: p.processamento?.produto_artesanal?.produto_nomes[0]?.nome ?? null,
                });
            }
        }

        // Fold per-product sales into their species (or produto artesanal) group.
        for (const sale of salesByProduct.values()) {
            const pe = prodEspecie.get(sale.produto_id) ?? { especie_id: null, nome: null, popular: null, pa_id: null, pa_nome: null };
            // Venda sem espécie nem produto artesanal: linha PRÓPRIA por
            // produto (com barras), em vez do balaio "outros produtos" — que
            // segue existindo só para gastos sem espécie.
            const ekey = pe.pa_id ? `pa:${pe.pa_id}` : (pe.especie_id ?? `prod:${sale.produto_id}`);
            const eAgg = pe.pa_id
                ? ensureEsp(ekey, null, null, pe.pa_nome ?? 'Produto artesanal', pe.pa_id)
                : pe.especie_id
                    ? ensureEsp(ekey, pe.especie_id, pe.nome, pe.popular)
                    : ensureEsp(ekey, null, null, sale.titulo, null, sale.produto_id);
            eAgg.earned += sale.receita;
            eAgg.vendas.set(sale.produto_id, {
                ...sale,
                receita: round(sale.receita),
                compras: [...sale.compras].sort((a, b) => b.data.getTime() - a.data.getTime()),
            });
        }

        // ── Manual entries ("+ Atividade") ───────────────────────────────────────
        // Species-attached entries (especie_id set) fold into that species'
        // group — gasto into total, ganho into earned — and are listed in its
        // details drawer. Standalone entries group by category client-side and
        // only their amounts join the grand totals here.
        const atividadeRows = await prisma.atividadeFinanceira.findMany({
            // Strict ledger partition: personal mode hides grupo lançamentos,
            // grupo mode shows only them.
            where: grupoId
                ? { grupo_id: grupoId, deleted: false }
                : { created_by: userId, grupo_id: null, deleted: false },
            orderBy: [{ data_atividade: { sort: 'desc', nulls: 'first' } }, { created_at: 'desc' }],
            select: {
                id: true, tipo: true, nome: true, categoria: true, processo_rotulo: true,
                valor: true, data_atividade: true, created_at: true,
                especie_id: true,
                especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                produto_artesanal_id: true,
                produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                    select: { id: true, imagem: { select: { imagem_url: true } } },
                },
                plantio_id: true,
                plantio: { select: { data_plantio: true } },
                colheita_id: true,
                colheita: { select: { data_colheita: true } },
                processamento_id: true,
                processamento: { select: { tipo: true, data_processamento: true } },
            },
        });
        const atividades: AtividadeItem[] = [];
        let atividadesGasto = 0;
        let atividadesGanho = 0;
        for (const a of atividadeRows) {
            if (!inRange({ data_gasto: a.data_atividade, created_at: a.created_at })) continue;
            // Processo label: the stored free-text label (atividades avulsas) or
            // one derived from the linked processo record (species entries).
            const processoRotulo = a.processo_rotulo
                ?? (a.plantio_id ? 'Plantio'
                    : a.colheita_id ? 'Colheita'
                    : a.processamento_id ? (a.processamento?.tipo ? `Processamento (${a.processamento.tipo})` : 'Processamento')
                    : null);
            const processoData = a.plantio?.data_plantio ?? a.colheita?.data_colheita ?? a.processamento?.data_processamento ?? null;
            const item: AtividadeItem = {
                id: a.id, tipo: a.tipo as 'gasto' | 'ganho', nome: a.nome,
                categoria: a.categoria, processo_rotulo: processoRotulo, processo_data: processoData,
                valor: Number(a.valor), data_atividade: a.data_atividade,
                imagens: a.imagens
                    .map((i) => ({ id: i.id, url: i.imagem?.imagem_url ?? '' }))
                    .filter((i) => !!i.url),
            };
            if (a.especie_id) {
                const eAgg = ensureEsp(
                    a.especie_id, a.especie_id,
                    a.especie?.nome_cientifico ?? null,
                    a.especie?.nomes_populares[0]?.nome_popular ?? null,
                );
                if (item.tipo === 'gasto') eAgg.total += item.valor;
                else eAgg.earned += item.valor;
                eAgg.atividades.push(item);
            } else if (a.produto_artesanal_id) {
                const eAgg = ensureEsp(
                    `pa:${a.produto_artesanal_id}`, null, null,
                    a.produto_artesanal?.produto_nomes[0]?.nome ?? 'Produto artesanal',
                    a.produto_artesanal_id,
                );
                if (item.tipo === 'gasto') eAgg.total += item.valor;
                else eAgg.earned += item.valor;
                eAgg.atividades.push(item);
            } else {
                atividades.push(item);
                if (item.tipo === 'gasto') atividadesGasto += item.valor;
                else atividadesGanho += item.valor;
            }
        }

        const por_especie = [...porEspecie.values()]
            .map((e) => ({
                especie_id: e.especie_id,
                especie_nome: e.especie_nome,
                especie_nome_popular: e.especie_nome_popular,
                produto_artesanal_id: e.produto_artesanal_id,
                total: round(e.total),
                count: e.count,
                earned: round(e.earned),
                processos: [...e.processos.values()]
                    .map((p) => ({ ...p, total: round(p.total) }))
                    .sort((a, b) => b.total - a.total),
                vendas: [...e.vendas.values()].sort((a, b) => b.receita - a.receita),
                atividades: e.atividades,
            }))
            // Order by overall financial footprint (gastos + ganhos) per species.
            .sort((a, b) => (b.total + b.earned) - (a.total + a.earned));

        // ── Row thumbnails ───────────────────────────────────────────────────
        // A picture per row: the produto artesanal's own photo, or — for a
        // species row — the newest photo among the viewer's (or grupo's)
        // plantas of that species. Batch-resolved (two queries), best-effort:
        // rows without photos just render without a thumb.
        const MAX_FOTOS_POR_LINHA = 8;
        const especieIdsComFoto = por_especie.filter((e) => e.especie_id).map((e) => e.especie_id as string);
        const paIdsComFoto = por_especie.filter((e) => e.produto_artesanal_id).map((e) => e.produto_artesanal_id as string);
        const fotosPorEspecie = new Map<string, string[]>();
        const fotosPorPa = new Map<string, string[]>();
        if (especieIdsComFoto.length) {
            const plantas = await prisma.plantaOuSemente.findMany({
                where: {
                    especie_id: { in: especieIdsComFoto },
                    deleted_at: null,
                    // Same ledger partition the report itself uses — pessoal
                    // exclui plantas de grupo (a foto delas é da lente do grupo).
                    ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }),
                },
                orderBy: { created_at: 'desc' },
                select: {
                    especie_id: true,
                    planta_imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                        take: MAX_FOTOS_POR_LINHA,
                        select: { imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            for (const pl of plantas) {
                if (!pl.especie_id) continue;
                const lista = fotosPorEspecie.get(pl.especie_id) ?? [];
                for (const pi of pl.planta_imagens) {
                    const url = pi.imagem?.imagem_url;
                    if (url && lista.length < MAX_FOTOS_POR_LINHA && !lista.includes(url)) lista.push(url);
                }
                if (lista.length) fotosPorEspecie.set(pl.especie_id, lista);
            }
        }
        if (paIdsComFoto.length) {
            const pas = await prisma.produtoArtesanal.findMany({
                where: { id: { in: paIdsComFoto } },
                select: {
                    id: true,
                    produto_imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                        take: MAX_FOTOS_POR_LINHA,
                        select: { imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            for (const pa of pas) {
                const lista = pa.produto_imagens.map((pi) => pi.imagem?.imagem_url).filter((u): u is string => !!u);
                if (lista.length) fotosPorPa.set(pa.id, lista);
            }
        }
        // Fallback: linha SEM foto de produção (plantas da espécie / produto
        // artesanal) usa as fotos do ANÚNCIO vendido nela — cobre tanto a
        // espécie cujas plantas não têm foto quanto as linhas por-produto
        // (produto_row_id), que nunca têm produção fotografável.
        const fotosPorProduto = new Map<string, string[]>();
        const linhasSemFotoProducao = por_especie.filter((e) => {
            const producao = e.produto_artesanal_id
                ? (fotosPorPa.get(e.produto_artesanal_id) ?? []).length
                : e.especie_id ? (fotosPorEspecie.get(e.especie_id) ?? []).length : 0;
            return !producao && e.vendas.length > 0;
        });
        const produtoIdsFoto = [...new Set(linhasSemFotoProducao.flatMap((e) => e.vendas.map((v) => v.produto_id)))];
        if (produtoIdsFoto.length) {
            const prods = await prisma.produtoVenda.findMany({
                where: { id: { in: produtoIdsFoto } },
                select: {
                    id: true,
                    imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                        take: MAX_FOTOS_POR_LINHA,
                        select: { imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            for (const p of prods) {
                const lista = p.imagens.map((pi) => pi.imagem?.imagem_url).filter((u): u is string => !!u);
                if (lista.length) fotosPorProduto.set(p.id, lista);
            }
        }
        const por_especie_com_foto = por_especie.map((e) => {
            let imagens = e.produto_artesanal_id
                ? fotosPorPa.get(e.produto_artesanal_id) ?? []
                : e.especie_id ? fotosPorEspecie.get(e.especie_id) ?? [] : [];
            if (!imagens.length) {
                imagens = [];
                for (const v of e.vendas) {
                    for (const url of fotosPorProduto.get(v.produto_id) ?? []) {
                        if (imagens.length < MAX_FOTOS_POR_LINHA && !imagens.includes(url)) imagens.push(url);
                    }
                }
            }
            return { ...e, imagens, imagem_url: imagens[0] ?? null };
        });

        const total_geral = round(por_especie.reduce((s, e) => s + e.total, 0) + atividadesGasto);
        const total_earned = round(por_especie.reduce((s, e) => s + e.earned, 0) + atividadesGanho);

        return { total_geral, total_earned, frete, from: opts.from ?? null, to: opts.to ?? null, por_especie: por_especie_com_foto, atividades };
    }

    /**
     * A PARTE do membro nas finanças do grupo — a face "Minhas finanças" da
     * lente de grupo: o que ELE vendeu sob a marca do grupo (bruto, quinhão
     * congelado no split da compra e o que ficou separado para o grupo /
     * plataforma) e as entregas na cidade que ELE fez (frete recebido ou a
     * receber via repasse papel 'entrega').
     *
     * Dono-só POR CONSTRUÇÃO: tudo deriva do userId autenticado — nenhum id
     * de membro vem do cliente, então não há como pedir a fatia de outra
     * pessoa. Autorização: basta ser membro do grupo (canView) — o dado é do
     * próprio usuário, não exige o grant financeiro do ledger compartilhado.
     */
    static async resumoMinhaParte(userId: string, grupoId: string, opts: { from?: string | null; to?: string | null } = {}) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(grupoId)) {
            throw new ValidationError('Contexto de grupo inválido');
        }
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await GrupoAuthService.canView(userId, grupoId))) {
            throw new ForbiddenError('Você não faz parte deste grupo');
        }

        const round = (n: number) => Math.round(n * 1e4) / 1e4;
        const fromTs = opts.from ? Date.parse(opts.from) : NaN;
        const toTs = opts.to ? Date.parse(`${opts.to}T23:59:59.999`) : NaN;
        const inRange = (eff: number) => (Number.isNaN(fromTs) || eff >= fromTs) && (Number.isNaN(toTs) || eff <= toTs);
        const EARNING_STATUS = ['pago', 'separado', 'conferido', 'entregue'];

        // ── Minhas vendas sob o grupo ────────────────────────────────────
        // CompraProduto.post_id é scalar (snapshot) — a ponte item→dono passa
        // pelos MEUS anúncios no grupo, como o listSales faz.
        const meusPosts = await prisma.produtoVenda.findMany({
            where: { grupo_vendedor_id: grupoId, usuario_vendedor_id: userId },
            select: { id: true },
        });
        const meusPostIds = new Set(meusPosts.map((p) => p.id));

        // Uma LINHA por produto (como as linhas de espécie da lente pessoal),
        // com as compras discriminadas dentro. O quinhão AUTORITATIVO é o da
        // compra (congelado no split); ele é rateado entre os meus produtos da
        // compra na proporção do bruto, residual no último — a mesma regra do
        // computeSplit, então as linhas somam exatamente o que foi pago.
        interface MinhaCompraLinha { compra_id: string; data: Date; quantidade: number; vendido: number; quinhao: number | null; parte_grupo: number | null; parte_plataforma: number | null }
        interface MinhaVendaProduto { post_id: string; titulo: string; unidades: number; vendido: number; quinhao: number | null; parte_grupo: number | null; parte_plataforma: number | null; gastos_producao: number; saldo: number; imagens: string[]; compras: MinhaCompraLinha[] }
        const porProduto = new Map<string, MinhaVendaProduto>();
        const totais = { vendido: 0, quinhao: 0, grupo: 0, plataforma: 0 };
        // Rateio proporcional com residual no último — partes somam o total.
        const rateio = (total: number, brutos: number[]): number[] => {
            const soma = brutos.reduce((s, b) => s + b, 0);
            const out: number[] = [];
            let acc = 0;
            for (let i = 0; i < brutos.length; i++) {
                const v = i === brutos.length - 1
                    ? round(total - acc)
                    : round(total * (soma > 0 ? brutos[i] / soma : 1 / brutos.length));
                out.push(v);
                acc = round(acc + v);
            }
            return out;
        };
        if (meusPostIds.size) {
            const compras = await prisma.compra.findMany({
                where: {
                    grupo_vendedor_id: grupoId,
                    status: { in: EARNING_STATUS },
                    itens: { some: { post_id: { in: [...meusPostIds] } } },
                },
                orderBy: { timestamp: 'desc' },
                select: {
                    id: true, status: true, paid_at: true, timestamp: true,
                    pagamento: { select: { splits: true } },
                    itens: { select: { post_id: true, quantidade: true, preco_unitario_snapshot: true, titulo_snapshot: true } },
                },
            });
            for (const c of compras) {
                if (!inRange((c.paid_at ?? c.timestamp).getTime())) continue;
                // Meus itens agrupados por produto (variantes do mesmo anúncio
                // fundem numa entrada só).
                const porPost = new Map<string, { titulo: string; quantidade: number; bruto: number }>();
                for (const i of c.itens) {
                    if (!meusPostIds.has(i.post_id)) continue;
                    const agg = porPost.get(i.post_id) ?? { titulo: i.titulo_snapshot ?? 'Produto', quantidade: 0, bruto: 0 };
                    agg.quantidade += i.quantidade;
                    agg.bruto = round(agg.bruto + Number(i.preco_unitario_snapshot) * i.quantidade);
                    porPost.set(i.post_id, agg);
                }
                if (!porPost.size) continue;
                const entradas = [...porPost.entries()];
                const brutos = entradas.map(([, e]) => e.bruto);
                const vendidoCompra = round(brutos.reduce((s, b) => s + b, 0));
                // Compras antigas sem o shape novo devolvem null — o front
                // mostra só o bruto, sem inventar divisão.
                const sp: any = c.pagamento?.splits ?? null;
                const spProdutores: any[] = Array.isArray(sp?.produtores) ? sp.produtores : sp?.produtor ? [sp.produtor] : [];
                const meuSplit = spProdutores.find((p) => p?.id === userId);
                const temShape = sp != null && sp.subtotal_produtos != null;
                const grupoCompra = temShape ? round(vendidoCompra * ((Number(sp.grupo_commission_pct ?? 0) || 0) / 100)) : null;
                const platCompra = temShape ? round(vendidoCompra * ((Number(sp.commission_pct ?? 0) || 0) / 100)) : null;
                const quinhaoCompra = meuSplit != null && meuSplit.amount != null
                    ? round(Number(meuSplit.amount))
                    : grupoCompra != null
                        ? round(vendidoCompra - grupoCompra - (platCompra ?? 0))
                        : null;
                const quinhoes = quinhaoCompra != null ? rateio(quinhaoCompra, brutos) : null;
                const grupos = grupoCompra != null ? rateio(grupoCompra, brutos) : null;
                const plats = platCompra != null ? rateio(platCompra, brutos) : null;
                const data = c.paid_at ?? c.timestamp;
                entradas.forEach(([postId, e], i) => {
                    const prod = porProduto.get(postId)
                        ?? { post_id: postId, titulo: e.titulo, unidades: 0, vendido: 0, quinhao: null, parte_grupo: null, parte_plataforma: null, gastos_producao: 0, saldo: 0, imagens: [], compras: [] };
                    prod.unidades += e.quantidade;
                    prod.vendido = round(prod.vendido + e.bruto);
                    if (quinhoes) prod.quinhao = round((prod.quinhao ?? 0) + quinhoes[i]);
                    if (grupos) prod.parte_grupo = round((prod.parte_grupo ?? 0) + grupos[i]);
                    if (plats) prod.parte_plataforma = round((prod.parte_plataforma ?? 0) + plats[i]);
                    prod.compras.push({
                        compra_id: c.id, data, quantidade: e.quantidade, vendido: e.bruto,
                        quinhao: quinhoes ? quinhoes[i] : null,
                        parte_grupo: grupos ? grupos[i] : null,
                        parte_plataforma: plats ? plats[i] : null,
                    });
                    porProduto.set(postId, prod);
                });
                totais.vendido += vendidoCompra;
                if (quinhaoCompra != null) totais.quinhao += quinhaoCompra;
                if (grupoCompra != null) totais.grupo += grupoCompra;
                if (platCompra != null) totais.plataforma += platCompra;
            }
        }
        // Maior venda primeiro — mesma ideia da ordenação padrão por peso
        // financeiro das linhas de espécie.
        const produtos = [...porProduto.values()].sort((a, b) => b.vendido - a.vendido);

        // ── Gastos da MINHA produção de origem — CONTADOS nos totais ─────
        // Segue o vínculo de proveniência do anúncio (processamento → colheita
        // → plantio) e soma os gastos QUE EU REGISTREI (created_by) nos
        // processos dessa cadeia — inclusive processos do GRUPO: quem define
        // "de quem é o gasto" é o created_by, a mesma regra da lente pessoal
        // (que também não restringe por grupo). Os gastos de OUTROS membros no
        // mesmo processo ficam de fora desta face (são deles) e continuam no
        // ledger de Nossas Finanças. Entram na contabilidade da face como na
        // lente pessoal: filtrados pelo MESMO período (data_gasto ??
        // created_at) e somados num saldo (quinhão − gastos). Como um mesmo
        // plantio pode abastecer mais de um anúncio, o gasto aparece na linha
        // de CADA produto que ele alimenta, mas os TOTAIS contam cada gasto
        // UMA vez (gastos_sobrepostos avisa o front quando as linhas superam
        // o total).
        let gastosSobrepostos = false;
        let totalGastos = 0;
        if (produtos.length) {
            const posts = await prisma.produtoVenda.findMany({
                where: { id: { in: produtos.map((p) => p.post_id) } },
                select: {
                    id: true,
                    plantio: { select: { id: true, grupo_id: true } },
                    colheita: { select: { id: true, grupo_id: true, plantio: { select: { id: true, grupo_id: true } } } },
                    processamento: { select: { id: true, grupo_id: true, colheita: { select: { id: true, grupo_id: true, plantio: { select: { id: true, grupo_id: true } } } } } },
                    // Fotos do anúncio — o card do produto na face "minhas"
                    // é o produto à venda, então a foto é a dele.
                    imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                        take: 8,
                        select: { imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            const fotosPorPost = new Map(posts.map((p) => [
                p.id,
                p.imagens.map((pi) => pi.imagem?.imagem_url).filter((u): u is string => !!u),
            ]));
            for (const p of produtos) {
                p.imagens = fotosPorPost.get(p.post_id) ?? [];
            }
            // processo (tipo:id) → anúncios que ele abastece. Um plantio pode
            // alimentar mais de um produto — o gasto aparece nos dois, e a
            // nota no front avisa da sobreposição. Processos do grupo entram
            // na cadeia: o recorte de dono é o created_by do GASTO, não o
            // dono do processo.
            const alvoParaPosts = new Map<string, string[]>();
            const addAlvo = (tipo: 'plantio' | 'colheita' | 'processamento', proc: { id: string; grupo_id: string | null } | null | undefined, postId: string) => {
                if (!proc) return;
                const key = `${tipo}:${proc.id}`;
                const lista = alvoParaPosts.get(key) ?? [];
                if (!lista.includes(postId)) lista.push(postId);
                alvoParaPosts.set(key, lista);
            };
            for (const post of posts) {
                addAlvo('plantio', post.plantio, post.id);
                addAlvo('colheita', post.colheita, post.id);
                addAlvo('plantio', post.colheita?.plantio, post.id);
                addAlvo('processamento', post.processamento, post.id);
                addAlvo('colheita', post.processamento?.colheita, post.id);
                addAlvo('plantio', post.processamento?.colheita?.plantio, post.id);
            }
            if (alvoParaPosts.size) {
                const idsPorTipo = { plantio: [] as string[], colheita: [] as string[], processamento: [] as string[] };
                for (const key of alvoParaPosts.keys()) {
                    const [tipo, id] = key.split(':') as ['plantio' | 'colheita' | 'processamento', string];
                    idsPorTipo[tipo].push(id);
                }
                const gastosRows = await prisma.gasto.findMany({
                    where: {
                        deleted: false,
                        created_by: userId,
                        OR: [
                            ...(idsPorTipo.plantio.length ? [{ plantio_id: { in: idsPorTipo.plantio } }] : []),
                            ...(idsPorTipo.colheita.length ? [{ colheita_id: { in: idsPorTipo.colheita } }] : []),
                            ...(idsPorTipo.processamento.length ? [{ processamento_id: { in: idsPorTipo.processamento } }] : []),
                        ],
                    },
                    select: { valor: true, data_gasto: true, created_at: true, plantio_id: true, colheita_id: true, processamento_id: true },
                });
                const porPost = new Map<string, number>();
                for (const g of gastosRows) {
                    // Mesmo recorte de período da lente pessoal: data_gasto
                    // quando existe, senão o registro.
                    if (!inRange((g.data_gasto ?? g.created_at).getTime())) continue;
                    const key = g.plantio_id
                        ? `plantio:${g.plantio_id}`
                        : g.colheita_id
                            ? `colheita:${g.colheita_id}`
                            : g.processamento_id ? `processamento:${g.processamento_id}` : null;
                    if (!key) continue;
                    const posts = alvoParaPosts.get(key) ?? [];
                    if (!posts.length) continue;
                    totalGastos = round(totalGastos + Number(g.valor));
                    if (posts.length > 1) gastosSobrepostos = true;
                    for (const postId of posts) {
                        porPost.set(postId, round((porPost.get(postId) ?? 0) + Number(g.valor)));
                    }
                }
                for (const p of produtos) {
                    p.gastos_producao = porPost.get(p.post_id) ?? 0;
                }
            }
        }
        for (const p of produtos) {
            p.saldo = round((p.quinhao ?? 0) - p.gastos_producao);
        }

        // ── Minhas entregas na cidade ────────────────────────────────────
        // Entregas que EU fiz (ator do último evento 'entregar') ou cujo
        // repasse de entrega já foi pago A MIM. Datadas pela ENTREGA, não
        // pela venda. `pago` = repasse papel 'entrega' existe para mim
        // (regime de caixa); "a receber" exige pedido ainda entregue e
        // NENHUM repasse de entrega (invariante: um por compra).
        const entregasRows = await prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                frete_metodo: 'local',
                frete_valor: { gt: 0 },
                eventos: { some: { acao: 'entregar', ator_id: userId } },
            },
            orderBy: { timestamp: 'desc' },
            select: {
                id: true, status: true, frete_valor: true,
                repasses: { where: { papel: 'entrega' }, select: { usuario_id: true, valor: true } },
                eventos: { where: { acao: 'entregar' }, orderBy: { criado_em: 'desc' }, take: 1, select: { ator_id: true, criado_em: true } },
            },
        });
        interface MinhaEntrega { compra_id: string; data: Date | null; valor: number; pago: boolean }
        const entregas: MinhaEntrega[] = [];
        const totaisEntregas = { recebido: 0, a_receber: 0 };
        for (const c of entregasRows) {
            const ev = c.eventos[0];
            const meuRepasse = c.repasses.find((r) => r.usuario_id === userId);
            const souEntregadorAtual = ev?.ator_id === userId;
            if (!souEntregadorAtual && !meuRepasse) continue;
            const data = ev?.criado_em ?? null;
            if (data && !inRange(data.getTime())) continue;
            const pago = !!meuRepasse;
            const aReceber = !pago && c.status === 'entregue' && c.repasses.length === 0;
            if (!pago && !aReceber) continue;
            const valor = meuRepasse ? round(Number(meuRepasse.valor)) : round(Number(c.frete_valor ?? 0));
            entregas.push({ compra_id: c.id, data, valor, pago });
            if (pago) totaisEntregas.recebido += valor;
            else totaisEntregas.a_receber += valor;
        }

        return {
            produtos,
            totais: {
                vendido: round(totais.vendido),
                quinhao: round(totais.quinhao),
                grupo: round(totais.grupo),
                plataforma: round(totais.plataforma),
                gastos: round(totalGastos),
                saldo: round(totais.quinhao - totalGastos),
            },
            gastos_sobrepostos: gastosSobrepostos,
            entregas,
            totais_entregas: { recebido: round(totaisEntregas.recebido), a_receber: round(totaisEntregas.a_receber) },
            from: opts.from ?? null,
            to: opts.to ?? null,
        };
    }
}
