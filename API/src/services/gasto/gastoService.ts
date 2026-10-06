import { prisma } from '../../prismaClient';
import { userProfileSelect, toUserProfile, type PublicUserProfile } from '../user/userProfileSelect';
import { responsavelEmbedSelect, toResponsavelEmbed, type ResponsavelEmbed } from '../grupo/responsavelEmbed';
import { GrupoPessoaService } from '../grupo/grupoPessoaService';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { rotuloAtividade, isAtividadeTipo } from '../atividade/atividadeRotulo';

/**
 * The unified ledger (atividade_financeira). One table holds every hand-typed
 * money movement; two shapes coexist, told apart by attribution columns:
 *
 *   PRODUCTION EXPENSE (the former `gasto` table): tipo='gasto', pinned to an
 *   atividade (plantio/colheita/fabricação) or a planta_ou_semente, and NONE
 *   of especie_id / produto_artesanal_id / atividade_avulsa_id set. The
 *   /auth/atividades/:id/gastos + /auth/plantas/:id/gastos endpoints (and
 *   their response shape, `data_gasto` included) are unchanged — only the
 *   storage moved.
 *
 *   MANUAL ENTRY ("+ Atividade" on Minhas finanças): gasto or ganho, carrying
 *   exactly one of especie_id / produto_artesanal_id (card drawers) or
 *   atividade_avulsa_id (a ledger category — see AtividadeAvulsa).
 *
 * Gastos are *private financial data*: only the owner of the target (the one who
 * can manage it) may add, list or remove them. There is no public listing — the
 * visibility flags on the target are irrelevant here.
 */

export type GastoAlvoTipo = 'atividade' | 'planta';

const ALVO_FIELD: Record<GastoAlvoTipo, 'atividade_id' | 'planta_ou_semente_id'> = {
    atividade: 'atividade_id',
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

    // Discriminador da forma "gasto de produção" dentro do ledger unificado
    // (a antiga tabela `gasto`): preso a uma atividade/planta e sem NENHUMA
    // atribuição de lançamento manual.
    private static readonly GASTO_PRODUCAO_WHERE = {
        tipo: 'gasto',
        especie_id: null,
        produto_artesanal_id: null,
        atividade_avulsa_id: null,
    } as const;
    // O oposto: lançamento manual (linha de card ou categoria avulsa).
    private static readonly LANCAMENTO_MANUAL_WHERE = {
        OR: [
            { especie_id: { not: null } },
            { produto_artesanal_id: { not: null } },
            { atividade_avulsa_id: { not: null } },
        ],
    };

    private static gastoSelect = {
        id: true,
        nome: true,
        valor: true,
        descricao: true,
        data_atividade: true,
        created_by: true,
        created_at: true,
    } as const;

    /** Production rows keep the historical wire shape: `data_gasto`. */
    private static serialize<T extends { valor: any; data_atividade?: Date | null }>(g: T) {
        const { data_atividade, ...rest } = g as T & { data_atividade?: Date | null };
        return {
            ...rest,
            valor: Number(g.valor),
            data_gasto: data_atividade ?? null,
        };
    }

    // ── CRUD (gastos de produção — /atividades/:id/gastos, /plantas/:id/gastos) ─
    static async add(
        userId: string,
        tipo: GastoAlvoTipo,
        alvoId: string,
        input: { nome: string; valor: unknown; descricao?: string | null; data_gasto?: string | null; responsavel_pessoa_id?: unknown },
    ) {
        await this.assertCanManage(userId, tipo, alvoId);
        // D42: responsável só quando o alvo é do grupo (o gasto herda a lente do alvo).
        const responsavelId = await GrupoPessoaService.resolverResponsavel(await this.grupoDoAlvo(tipo, alvoId), input.responsavel_pessoa_id);

        const nome = (input.nome ?? '').trim();
        if (!nome) throw new ValidationError('Nome do gasto não pode ser vazio');
        if (nome.length > NOME_MAX) throw new ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        const descricao = (input.descricao ?? '').trim() || null;
        if (descricao && descricao.length > DESCRICAO_MAX) {
            throw new ValidationError(`Descrição muito longa (máximo ${DESCRICAO_MAX} caracteres)`);
        }
        const valor = this.parseValor(input.valor);

        const row = await prisma.atividadeFinanceira.create({
            data: {
                tipo: 'gasto',
                [ALVO_FIELD[tipo]]: alvoId,
                nome,
                valor,
                descricao,
                data_atividade: this.parseDate(input.data_gasto),
                created_by: userId,
                responsavel_pessoa_id: responsavelId,
            } as any,
            select: this.gastoSelect,
        });
        return this.serialize(row);
    }

    /** Grupo dono do alvo do gasto de produção (atividade ou planta). */
    private static async grupoDoAlvo(tipo: GastoAlvoTipo, alvoId: string): Promise<string | null> {
        if (tipo === 'atividade') {
            return (await prisma.atividade.findUnique({ where: { id: alvoId }, select: { grupo_id: true } }))?.grupo_id ?? null;
        }
        return (await prisma.plantaOuSemente.findUnique({ where: { id: alvoId }, select: { grupo_id: true } }))?.grupo_id ?? null;
    }

    static async list(userId: string, tipo: GastoAlvoTipo, alvoId: string) {
        await this.assertCanManage(userId, tipo, alvoId);
        const rows = await prisma.atividadeFinanceira.findMany({
            where: { ...this.GASTO_PRODUCAO_WHERE, [ALVO_FIELD[tipo]]: alvoId, deleted: false },
            orderBy: [
                { data_atividade: { sort: 'asc', nulls: 'last' } },
                { created_at: 'asc' },
            ],
            select: this.gastoSelect,
        });
        return rows.map((r) => this.serialize(r));
    }

    /** O gasto de produção existe, está vivo e pendura neste alvo? */
    private static async findGastoProducao(gastoId: string, tipo: GastoAlvoTipo, alvoId: string) {
        const existing = await prisma.atividadeFinanceira.findUnique({
            where: { id: gastoId },
            select: {
                created_by: true, deleted: true, tipo: true,
                especie_id: true, produto_artesanal_id: true, atividade_avulsa_id: true,
                atividade_id: true, planta_ou_semente_id: true, grupo_id: true,
            },
        });
        const ehProducao = existing && existing.tipo === 'gasto'
            && !existing.especie_id && !existing.produto_artesanal_id && !existing.atividade_avulsa_id;
        if (!existing || existing.deleted || !ehProducao || (existing as any)[ALVO_FIELD[tipo]] !== alvoId) {
            return null;
        }
        return existing;
    }

    /**
     * A autoria dá direito sobre o próprio lançamento — mas num lançamento do
     * GRUPO só enquanto a pessoa ainda faz parte dele. Quem saiu (ou perdeu os
     * acessos) não segue editando, apagando ou restaurando o caixa do grupo
     * só por ter sido quem digitou a linha.
     */
    private static async autoraAindaPode(userId: string, linha: { created_by: string; grupo_id: string | null }): Promise<boolean> {
        if (linha.created_by !== userId) return false;
        if (!linha.grupo_id) return true;
        return GrupoAuthService.isMembro(userId, linha.grupo_id);
    }

    /** Partial update — only the fields present in `input` are touched. */
    static async update(
        userId: string,
        tipo: GastoAlvoTipo,
        alvoId: string,
        gastoId: string,
        input: { nome?: string; valor?: unknown; descricao?: string | null; data_gasto?: string | null },
    ) {
        const existing = await this.findGastoProducao(gastoId, tipo, alvoId);
        if (!existing) throw new NotFoundError('Gasto');
        const isAuthor = await this.autoraAindaPode(userId, existing);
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
        if (input.data_gasto !== undefined) data.data_atividade = this.parseDate(input.data_gasto);
        if (!Object.keys(data).length) throw new ValidationError('Informe ao menos um campo para atualizar');

        const row = await prisma.atividadeFinanceira.update({ where: { id: gastoId }, data, select: this.gastoSelect });
        return this.serialize(row);
    }

    static async remove(userId: string, tipo: GastoAlvoTipo, alvoId: string, gastoId: string) {
        const existing = await this.findGastoProducao(gastoId, tipo, alvoId);
        if (!existing) throw new NotFoundError('Gasto');
        const isAuthor = await this.autoraAindaPode(userId, existing);
        if (!isAuthor && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId); // throws the standard 403
        }
        await prisma.atividadeFinanceira.update({
            where: { id: gastoId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }

    /**
     * Undo a soft delete. Author-only and keyed by gasto id alone (no target in
     * the route): the trash listing on Minhas finanças spans every target type,
     * and `created_by` is what scopes both that listing and the resumo.
     * Production rows only — manual entries restore via restoreAtividade.
     */
    static async restoreGasto(userId: string, gastoId: string) {
        const existing = await prisma.atividadeFinanceira.findUnique({
            where: { id: gastoId },
            select: {
                created_by: true, deleted: true, tipo: true, grupo_id: true,
                especie_id: true, produto_artesanal_id: true, atividade_avulsa_id: true,
            },
        });
        const ehProducao = existing && existing.tipo === 'gasto'
            && !existing.especie_id && !existing.produto_artesanal_id && !existing.atividade_avulsa_id;
        if (!existing || !existing.deleted || !ehProducao || !(await this.autoraAindaPode(userId, existing))) {
            throw new NotFoundError('Gasto');
        }
        const row = await prisma.atividadeFinanceira.update({
            where: { id: gastoId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
            select: this.gastoSelect,
        });
        return this.serialize(row);
    }

    /**
     * Soft-deleted finance entries (gastos + atividades), newest deletions
     * first — feeds the recovery ("excluídos") modal. Capped at 100 each;
     * older deletions stay recoverable once newer ones are restored. One table
     * now — the two lists are the two shapes of the unified ledger.
     *
     * Mesma partição do {@link resumo}: lente pessoal = só o que é do usuário
     * e fora de grupo (gasto pendurado em processo do grupo é contabilidade do
     * grupo, mesmo excluído); lente de grupo = o que pertence ao grupo, de
     * qualquer membro.
     */
    static async listExcluidos(userId: string, grupoId: string | null = null) {
        const gastoWhere = grupoId
            ? {
                deleted: true, ...this.GASTO_PRODUCAO_WHERE,
                OR: [
                    { atividade: { grupo_id: grupoId } },
                    { planta_ou_semente: { grupo_id: grupoId } },
                ],
            }
            : {
                created_by: userId, deleted: true, ...this.GASTO_PRODUCAO_WHERE,
                NOT: {
                    OR: [
                        { atividade: { grupo_id: { not: null } } },
                        { planta_ou_semente: { grupo_id: { not: null } } },
                    ],
                },
            };
        const manualWhere = grupoId
            ? { grupo_id: grupoId, deleted: true, ...this.LANCAMENTO_MANUAL_WHERE }
            : { created_by: userId, grupo_id: null, deleted: true, ...this.LANCAMENTO_MANUAL_WHERE };
        const [gastos, atividades] = await Promise.all([
            prisma.atividadeFinanceira.findMany({
                where: gastoWhere,
                orderBy: { deleted_at: 'desc' },
                take: 100,
                select: {
                    id: true, nome: true, valor: true, data_atividade: true, deleted_at: true,
                    atividade_id: true, planta_ou_semente_id: true,
                },
            }),
            prisma.atividadeFinanceira.findMany({
                where: manualWhere,
                orderBy: { deleted_at: 'desc' },
                take: 100,
                select: { id: true, tipo: true, nome: true, valor: true, data_atividade: true, deleted_at: true },
            }),
        ]);
        const alvoTipo = (g: { atividade_id: string | null; planta_ou_semente_id: string | null }): GastoAlvoTipo | null =>
            g.atividade_id ? 'atividade' : g.planta_ou_semente_id ? 'planta' : null;
        return {
            gastos: gastos.map((g) => ({
                id: g.id, nome: g.nome, valor: Number(g.valor),
                data_gasto: g.data_atividade, deleted_at: g.deleted_at, alvo_tipo: alvoTipo(g),
            })),
            atividades: atividades.map((a) => ({
                id: a.id, tipo: a.tipo, nome: a.nome, valor: Number(a.valor),
                data_atividade: a.data_atividade, deleted_at: a.deleted_at,
            })),
        };
    }

    // ── Manual finance entries ("+ Atividade" on Minhas finanças) ───────────────
    // Standalone gasto/ganho rows owned directly by the user — no target entity,
    // so authorization is simply "you created it".
    static async addAtividade(
        userId: string,
        input: {
            tipo: unknown; nome: string; valor: unknown; data_atividade?: string | null;
            /** Venda manual: both set together, valor must equal quantidade × valor_unitario. */
            quantidade?: unknown; valor_unitario?: unknown;
            /** Trabalho próprio (opcional): horas e valor da hora. */
            categoria?: string | null; processo_rotulo?: string | null;
            especie_id?: string | null; produto_artesanal_id?: string | null;
            atividade_id?: string | null;
            /** Already-uploaded imagem rows to link (photos-first create flow). */
            imagem_ids?: string[] | null;
            /** D42: pessoa do grupo de quem é o lançamento (só com lente). */
            responsavel_pessoa_id?: unknown;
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
        const venda = this.parseVenda(tipo, input.quantidade, input.valor_unitario, valor);
        const categoria = (input.categoria ?? '').trim() || null;
        if (categoria && categoria.length > NOME_MAX) throw new ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
        const processoRotulo = (input.processo_rotulo ?? '').trim() || null;
        if (processoRotulo && processoRotulo.length > NOME_MAX) throw new ValidationError(`Rótulo do processo muito longo (máximo ${NOME_MAX} caracteres)`);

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

        // Optional link to a concrete atividade — the caller must be able to
        // manage it (same rule as gastos on it).
        const atividadeId = input.atividade_id || null;
        if (atividadeId) {
            await this.assertCanManage(userId, 'atividade', atividadeId);
            // O lançamento entra no ledger da lente ativa (`grupoId`): a
            // atividade a que ele se prende tem que ser do MESMO ledger.
            const ativ = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } });
            if ((ativ?.grupo_id ?? null) !== (grupoId ?? null)) {
                throw new ValidationError('Esta atividade é de outra conta (pessoal × grupo) — escolha uma atividade da conta em que você está lançando');
            }
        }

        // Sem espécie/produto o lançamento pertence a uma categoria do ledger
        // (atividade avulsa) — SEMPRE materializada como entidade: `categoria`
        // quando veio, senão o próprio nome (o agrupamento legado). Isso mantém
        // o invariante que separa lançamento manual de gasto de produção.
        let avulsaId: string | null = null;
        if (!especieId && !produtoArtesanalId) {
            avulsaId = await this.resolverAvulsa(userId, grupoId, categoria ?? nome);
        }

        const row = await prisma.atividadeFinanceira.create({
            data: {
                tipo,
                nome,
                atividade_avulsa_id: avulsaId,
                processo_rotulo: processoRotulo,
                valor,
                quantidade: venda.quantidade,
                valor_unitario: venda.valor_unitario,
                data_atividade: this.parseDate(input.data_atividade),
                especie_id: especieId,
                produto_artesanal_id: produtoArtesanalId,
                atividade_id: atividadeId,
                grupo_id: grupoId,
                created_by: userId,
                responsavel_pessoa_id: await GrupoPessoaService.resolverResponsavel(grupoId, input.responsavel_pessoa_id),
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
        return this.serializeAtividade(row);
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
        const rows = await prisma.atividade.findMany({
            where: {
                ...(produtoArtesanalId ? { produto_artesanal_id: produtoArtesanalId } : { especie_id: especieId! }),
                ...dono, deleted: false,
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: { id: true, tipo: true, subtipo: true, data: true },
        });
        return rows.map((a) => ({
            tipo: 'atividade' as const, id: a.id, atividade_tipo: a.tipo,
            rotulo: rotuloAtividade(a.tipo, a.subtipo), data: a.data,
        }));
    }

    /**
     * Inline "add a new one" from the alvo dropdown: creates a bare atividade
     * (title only — vira o subtipo; tipo default fabricação) under the species
     * or produto artesanal so a lançamento can attach to it right away.
     */
    static async createAtividadeAlvo(
        userId: string,
        input: { especie_id?: string | null; produto_artesanal_id?: string | null; titulo: string; tipo?: string | null },
        /** Lens: pre-authorized grupo context — the new processo belongs to the grupo. */
        grupoId: string | null = null,
    ) {
        const especieId = input.especie_id || null;
        const produtoArtesanalId = input.produto_artesanal_id || null;
        if (especieId && produtoArtesanalId) throw new ValidationError('Informe apenas um: especie_id ou produto_artesanal_id');
        if (!especieId && !produtoArtesanalId) throw new ValidationError('Informe especie_id ou produto_artesanal_id');
        const titulo = (input.titulo ?? '').trim();
        if (!titulo) throw new ValidationError('Título da atividade não pode ser vazio');
        const tipo = input.tipo && isAtividadeTipo(input.tipo) ? input.tipo : 'fabricacao';
        // atividade.subtipo is VARCHAR(30) — the Joi schema enforces this too.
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

        const row = await prisma.atividade.create({
            data: { tipo, subtipo: titulo, especie_id: especieId, produto_artesanal_id: produtoArtesanalId, grupo_id: grupoId, created_by: userId, realizado_por: userId },
            select: { id: true, tipo: true, subtipo: true, data: true },
        });
        return {
            tipo: 'atividade' as const,
            id: row.id,
            atividade_tipo: row.tipo,
            rotulo: rotuloAtividade(row.tipo, row.subtipo),
            data: row.data,
        };
    }

    /**
     * Venda manual: quantidade and valor_unitario come together (or not at
     * all), only on a ganho, and valor must be their product — the row is
     * shown like a platform sale, so the three numbers must agree.
     */
    private static parseVenda(tipo: unknown, quantidade: unknown, valorUnitario: unknown, valor: number): { quantidade: number | null; valor_unitario: number | null } {
        const temQtd = quantidade !== undefined && quantidade !== null && quantidade !== '';
        const temPreco = valorUnitario !== undefined && valorUnitario !== null && valorUnitario !== '';
        if (!temQtd && !temPreco) return { quantidade: null, valor_unitario: null };
        if (!temQtd || !temPreco) throw new ValidationError('Venda precisa de quantidade e preço unitário');
        if (tipo !== 'ganho') throw new ValidationError('Quantidade e preço só valem para ganho (venda)');
        const qtd = Number(quantidade);
        const preco = Number(valorUnitario);
        if (!Number.isFinite(qtd) || qtd <= 0) throw new ValidationError('Quantidade deve ser maior que zero');
        if (!Number.isFinite(preco) || preco <= 0) throw new ValidationError('Preço deve ser maior que zero');
        // Either side may have been typed: the total derived from the unit
        // price, or the unit price (2 decimals) derived from the total.
        const r2 = (n: number) => Math.round(n * 100) / 100;
        const bateTotal = Math.abs(r2(qtd * preco) - valor) <= 0.01;
        const batePreco = Math.abs(r2(valor / qtd) - preco) <= 0.005;
        if (!bateTotal && !batePreco) throw new ValidationError('Valor deve ser quantidade × preço unitário');
        return { quantidade: qtd, valor_unitario: preco };
    }

    /** `categoria` continua no payload — derivada do nome da atividade avulsa. */
    private static serializeAtividade<T extends { valor: any; quantidade?: any; valor_unitario?: any; atividade_avulsa?: { nome: string } | null; responsavel?: any }>(row: T) {
        const { atividade_avulsa, responsavel, ...rest } = row as T & { atividade_avulsa?: { nome: string } | null; responsavel?: any };
        return {
            ...rest,
            valor: Number(row.valor),
            quantidade: row.quantidade == null ? null : Number(row.quantidade),
            valor_unitario: row.valor_unitario == null ? null : Number(row.valor_unitario),
            categoria: atividade_avulsa?.nome ?? null,
            responsavel: toResponsavelEmbed(responsavel ?? null),
        };
    }

    private static atividadeSelect = {
        id: true, tipo: true, nome: true, processo_rotulo: true,
        valor: true, quantidade: true, valor_unitario: true, data_atividade: true,
        especie_id: true, produto_artesanal_id: true,
        atividade_avulsa_id: true,
        atividade_avulsa: { select: { nome: true } },
        atividade_id: true,
        grupo_id: true,
        created_at: true,
        responsavel_pessoa_id: true,
        responsavel: { select: responsavelEmbedSelect },
    } as const;

    /**
     * Categoria do ledger: acha a entidade viva (case-insensitive) do MESMO
     * escopo — pessoal ou o grupo — ou cria uma. O escopo espelha a partição
     * do ledger, então "Feira" pessoal e "Feira" do grupo são entidades
     * distintas.
     */
    private static async resolverAvulsa(userId: string, grupoId: string | null, nome: string): Promise<string> {
        const limpo = (nome ?? '').trim();
        if (!limpo) throw new ValidationError('Nome da atividade não pode ser vazio');
        if (limpo.length > NOME_MAX) throw new ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
        const existing = await prisma.atividadeAvulsa.findFirst({
            where: {
                nome: { equals: limpo, mode: 'insensitive' },
                deleted: false,
                ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }),
            },
            select: { id: true },
        });
        if (existing) return existing.id;
        const row = await prisma.atividadeAvulsa.create({
            data: { nome: limpo, grupo_id: grupoId, created_by: userId },
            select: { id: true },
        });
        return row.id;
    }

    /** Partial update — only the fields present in `input` are touched. */
    static async updateAtividade(
        userId: string,
        atividadeId: string,
        input: { tipo?: unknown; nome?: string; valor?: unknown; quantidade?: unknown; valor_unitario?: unknown; data_atividade?: string | null; categoria?: string | null; processo_rotulo?: string | null; responsavel_pessoa_id?: unknown },
    ) {
        await this.assertPodeGerirAtividade(userId, atividadeId);

        const data: Record<string, unknown> = {};
        if (input.responsavel_pessoa_id !== undefined) {
            // D42: só lançamento do grupo tem responsável; pessoa do grupo do lançamento.
            const dono = await prisma.atividadeFinanceira.findUniqueOrThrow({ where: { id: atividadeId }, select: { grupo_id: true } });
            data.responsavel_pessoa_id = await GrupoPessoaService.resolverResponsavel(dono.grupo_id, input.responsavel_pessoa_id);
        }
        if (input.quantidade !== undefined || input.valor_unitario !== undefined) {
            // Venda fields are validated against the resulting row, so pull
            // whatever the patch doesn't carry from the stored one.
            const atual = await prisma.atividadeFinanceira.findUniqueOrThrow({
                where: { id: atividadeId }, select: { tipo: true, valor: true, quantidade: true, valor_unitario: true },
            });
            const tipo = input.tipo !== undefined ? input.tipo : atual.tipo;
            const valor = input.valor !== undefined ? this.parseValor(input.valor) : Number(atual.valor);
            const venda = this.parseVenda(
                tipo,
                input.quantidade !== undefined ? input.quantidade : atual.quantidade,
                input.valor_unitario !== undefined ? input.valor_unitario : atual.valor_unitario,
                valor,
            );
            data.quantidade = venda.quantidade;
            data.valor_unitario = venda.valor_unitario;
        } else if (input.tipo === 'gasto') {
            // A venda turned into a gasto sheds its venda fields.
            data.quantidade = null;
            data.valor_unitario = null;
        }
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
            // Re-aponta o lançamento para outra categoria (find-or-create no
            // MESMO escopo do lançamento). `categoria: null` é ignorado — um
            // lançamento avulso nunca fica sem entidade (invariante do ledger);
            // renomear a categoria inteira é PUT /gastos/atividades-avulsas/:id.
            if (categoria) {
                const alvo = await prisma.atividadeFinanceira.findUniqueOrThrow({
                    where: { id: atividadeId },
                    select: { grupo_id: true, created_by: true, especie_id: true, produto_artesanal_id: true },
                });
                if (!alvo.especie_id && !alvo.produto_artesanal_id) {
                    data.atividade_avulsa_id = await this.resolverAvulsa(alvo.created_by, alvo.grupo_id, categoria);
                }
            }
        }
        if (input.processo_rotulo !== undefined) {
            const rotulo = (input.processo_rotulo ?? '').trim() || null;
            if (rotulo && rotulo.length > NOME_MAX) throw new ValidationError(`Rótulo do processo muito longo (máximo ${NOME_MAX} caracteres)`);
            data.processo_rotulo = rotulo;
        }
        if (!Object.keys(data).length) throw new ValidationError('Informe ao menos um campo para atualizar');

        const row = await prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data,
            select: this.atividadeSelect,
        });
        return this.serializeAtividade(row);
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
            select: {
                created_by: true, deleted: true, grupo_id: true,
                especie_id: true, produto_artesanal_id: true, atividade_avulsa_id: true,
            },
        });
        // Gastos de produção (a antiga tabela `gasto`) dividem a tabela mas não
        // estas rotas — eles têm as próprias (/atividades|plantas/:id/gastos),
        // com a regra de dono do ALVO, não do lançamento.
        const ehManual = existing && (existing.especie_id || existing.produto_artesanal_id || existing.atividade_avulsa_id);
        if (!existing || existing.deleted !== wantDeleted || !ehManual) throw new NotFoundError('Atividade');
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
        return this.serializeAtividade(row);
    }

    static async removeAtividade(userId: string, atividadeId: string) {
        await this.assertPodeGerirAtividade(userId, atividadeId);
        await prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
    }

    // ── Atividade avulsa (categoria do ledger com vida própria) ─────────────────
    /** Mesma regra coletiva dos lançamentos: pessoal → autor; grupo → financeiro/gerenciar. */
    private static async assertPodeGerirAvulsa(userId: string, avulsaId: string) {
        const existing = await prisma.atividadeAvulsa.findUnique({
            where: { id: avulsaId },
            select: { created_by: true, deleted: true, grupo_id: true },
        });
        if (!existing || existing.deleted) throw new NotFoundError('Atividade');
        if (existing.grupo_id) {
            if (!(await GrupoAuthService.hasGrupoGrant(userId, existing.grupo_id, 'financeiro', 'gerenciar'))) {
                throw new NotFoundError('Atividade');
            }
        } else if (existing.created_by !== userId) {
            throw new NotFoundError('Atividade');
        }
        return existing;
    }

    private static avulsaSelect = {
        id: true, nome: true, grupo_id: true, created_at: true,
        imagens: {
            where: { deleted: false },
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            select: { id: true, imagem: { select: { imagem_url: true } } },
        },
    };

    private static serializeAvulsa(a: { id: string; nome: string; grupo_id: string | null; created_at: Date; imagens: { id: string; imagem: { imagem_url: string | null } | null }[] }) {
        return {
            id: a.id, nome: a.nome, grupo_id: a.grupo_id, created_at: a.created_at,
            imagens: a.imagens
                .map((i) => ({ id: i.id, url: i.imagem?.imagem_url ?? '' }))
                .filter((i) => !!i.url),
        };
    }

    /**
     * "+ atividade econômica": a categoria nasce como entidade na hora, mesmo
     * sem lançamento — antes ela era uma string pendente no cliente até o
     * primeiro gasto/ganho. Idempotente por nome (find-or-create no escopo);
     * fotos pré-enviadas do modal colam direto na entidade.
     */
    static async createAtividadeAvulsa(
        userId: string,
        input: { nome: string; imagem_ids?: string[] | null },
        grupoId: string | null = null,
    ) {
        const avulsaId = await this.resolverAvulsa(userId, grupoId, input.nome);

        const imagemIds = [...new Set((input.imagem_ids ?? []).filter((v): v is string => typeof v === 'string'))];
        if (imagemIds.length) {
            const proprias = await prisma.imagem.findMany({
                where: { id: { in: imagemIds }, uploaded_by: userId, deleted: false },
                select: { id: true },
            });
            const validas = new Set(proprias.map((i) => i.id));
            const jaTem = await prisma.atividadeAvulsaImagem.count({
                where: { atividade_avulsa_id: avulsaId, deleted: false },
            });
            let primeira = jaTem === 0;
            for (const id of imagemIds) {
                if (!validas.has(id)) continue;
                await prisma.atividadeAvulsaImagem.create({
                    data: { atividade_avulsa_id: avulsaId, imagem_id: id, principal: primeira, created_by: userId },
                });
                primeira = false;
            }
        }
        const row = await prisma.atividadeAvulsa.findUniqueOrThrow({ where: { id: avulsaId }, select: this.avulsaSelect });
        return this.serializeAvulsa(row);
    }

    /** Cola uma imagem pré-enviada na categoria (modal de editar atividade). */
    static async addImagemAvulsa(userId: string, avulsaId: string, imagemId: string) {
        await this.assertPodeGerirAvulsa(userId, avulsaId);
        const imagem = await prisma.imagem.findFirst({
            where: { id: imagemId, uploaded_by: userId, deleted: false },
            select: { id: true, imagem_url: true },
        });
        if (!imagem) throw new NotFoundError('Imagem');
        const jaTem = await prisma.atividadeAvulsaImagem.count({
            where: { atividade_avulsa_id: avulsaId, deleted: false },
        });
        const link = await prisma.atividadeAvulsaImagem.create({
            data: { atividade_avulsa_id: avulsaId, imagem_id: imagemId, principal: jaTem === 0, created_by: userId },
            select: { id: true },
        });
        return { id: link.id, url: imagem.imagem_url };
    }

    /** Solta uma foto da categoria (soft delete do vínculo). */
    static async removeImagemAvulsa(userId: string, avulsaId: string, linkId: string) {
        await this.assertPodeGerirAvulsa(userId, avulsaId);
        const result = await prisma.atividadeAvulsaImagem.updateMany({
            where: { id: linkId, atividade_avulsa_id: avulsaId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Foto');
    }

    /** Renomeia a categoria num UPDATE só — os lançamentos apontam por id. */
    static async renameAtividadeAvulsa(userId: string, avulsaId: string, nome: string) {
        const existing = await this.assertPodeGerirAvulsa(userId, avulsaId);
        const limpo = (nome ?? '').trim();
        if (!limpo) throw new ValidationError('Nome da atividade não pode ser vazio');
        if (limpo.length > NOME_MAX) throw new ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        // Conflito com outra categoria viva do mesmo escopo (o índice único
        // parcial no SQL pega a corrida; aqui o erro sai legível).
        const conflito = await prisma.atividadeAvulsa.findFirst({
            where: {
                id: { not: avulsaId },
                nome: { equals: limpo, mode: 'insensitive' },
                deleted: false,
                ...(existing.grupo_id ? { grupo_id: existing.grupo_id } : { created_by: existing.created_by, grupo_id: null }),
            },
            select: { id: true },
        });
        if (conflito) throw new ValidationError('Já existe uma atividade com esse nome');
        const row = await prisma.atividadeAvulsa.update({
            where: { id: avulsaId },
            data: { nome: limpo },
            select: this.avulsaSelect,
        });
        return this.serializeAvulsa(row);
    }

    /**
     * Exclui a categoria E move os lançamentos dela para os excluídos (soft
     * delete em ambos) — o mesmo contrato que o front prometia ao apagar uma
     * categoria lançamento a lançamento.
     */
    static async removeAtividadeAvulsa(userId: string, avulsaId: string) {
        await this.assertPodeGerirAvulsa(userId, avulsaId);
        const agora = new Date();
        await prisma.$transaction([
            prisma.atividadeFinanceira.updateMany({
                where: { atividade_avulsa_id: avulsaId, deleted: false },
                data: { deleted: true, deleted_by: userId, deleted_at: agora },
            }),
            prisma.atividadeAvulsa.update({
                where: { id: avulsaId },
                data: { deleted: true, deleted_by: userId, deleted_at: agora },
            }),
        ]);
    }

    // ── Report — totals per species and per process ─────────────────────────────
    // ── Horas trabalhadas ("+ hr trabalhada" no card) ───────────────────────
    // Só tempo, sem dinheiro. O resumo deriva "quanto rende a hora" por
    // produto: (ganhos − gastos do período) ÷ horas. Nunca entra nos totais.
    private static trabalhoSelect = {
        id: true, horas: true, nota: true, data_trabalho: true,
        especie_id: true, produto_artesanal_id: true, atividade_id: true, grupo_id: true, created_at: true,
        atividade: { select: { id: true, tipo: true, subtipo: true, data: true } },
    } as const;

    private static serializeTrabalho<T extends { horas: any; atividade?: { id: string; tipo: string; subtipo: string | null; data: Date | null } | null }>(r: T) {
        return {
            ...r,
            horas: Number(r.horas),
            atividade: r.atividade ? { ...r.atividade, rotulo: rotuloAtividade(r.atividade.tipo, r.atividade.subtipo) } : null,
        };
    }

    /**
     * Alvo das horas: com atividade_id, espécie/produto vêm DA atividade (e a
     * lente tem de bater — produção de grupo só conta no ledger do grupo);
     * sem, exatamente um de especie_id/produto_artesanal_id.
     */
    private static async resolveHorasAlvo(
        userId: string,
        input: { especie_id?: string | null; produto_artesanal_id?: string | null; atividade_id?: string | null },
        grupoId: string | null,
    ) {
        const atividadeId = input.atividade_id || null;
        let especieId = input.especie_id || null;
        let produtoArtesanalId = input.produto_artesanal_id || null;
        if (atividadeId) {
            await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
            const a = await prisma.atividade.findUnique({
                where: { id: atividadeId },
                select: { especie_id: true, produto_artesanal_id: true, grupo_id: true, deleted: true },
            });
            if (!a || a.deleted) throw new NotFoundError('Atividade');
            if ((a.grupo_id ?? null) !== (grupoId ?? null)) {
                throw new ValidationError(a.grupo_id ? 'Esta atividade é do grupo — registre as horas na lente do grupo' : 'Esta atividade é pessoal — registre as horas fora da lente do grupo');
            }
            especieId = a.especie_id ?? null;
            produtoArtesanalId = especieId ? null : (a.produto_artesanal_id ?? null);
        } else if (!!especieId === !!produtoArtesanalId) {
            throw new ValidationError('Informe exatamente um alvo: especie_id ou produto_artesanal_id (ou uma atividade)');
        }
        if (especieId) {
            const especie = await prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
            if (!especie) throw new NotFoundError('Espécie');
        }
        if (produtoArtesanalId) {
            // Produto artesanal não tem eixo de grupo — fica no ledger pessoal.
            if (grupoId) throw new ValidationError('Produto artesanal não pertence à lente de grupo');
            const pa = await prisma.produtoArtesanal.findUnique({ where: { id: produtoArtesanalId }, select: { created_by: true, deleted_at: true } });
            if (!pa || pa.deleted_at || pa.created_by !== userId) throw new NotFoundError('Produto artesanal');
        }
        return { atividadeId, especieId, produtoArtesanalId };
    }

    private static parseHoras(v: unknown): number {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n) || n <= 0) throw new ValidationError('Horas deve ser maior que zero');
        if (n >= 1e6) throw new ValidationError('Horas muito alto');
        return Math.round(n * 100) / 100;
    }

    private static parseNota(v: unknown): string | null {
        const nota = typeof v === 'string' ? v.trim() : '';
        if (nota.length > NOME_MAX) throw new ValidationError(`Nota muito longa (máximo ${NOME_MAX} caracteres)`);
        return nota || null;
    }

    static async addHoras(
        userId: string,
        input: { horas: unknown; nota?: string | null; data_trabalho?: string | null; especie_id?: string | null; produto_artesanal_id?: string | null; atividade_id?: string | null },
        /** Lens: pre-authorized grupo context (financeiro / gerenciar). */
        grupoId: string | null = null,
    ) {
        // Modelo gestora-cêntrico (D42): a lente do grupo não registra horas —
        // as produtoras não vão manter diário; horas ficam na lente pessoal.
        if (grupoId) throw new ValidationError('Horas trabalhadas ficam na lente pessoal — a lente do grupo não registra horas.');
        const horas = this.parseHoras(input.horas);
        const { atividadeId, especieId, produtoArtesanalId } = await this.resolveHorasAlvo(userId, input, grupoId);
        const row = await prisma.trabalhoRegistro.create({
            data: {
                horas, nota: this.parseNota(input.nota), data_trabalho: this.parseDate(input.data_trabalho),
                especie_id: especieId, produto_artesanal_id: produtoArtesanalId, atividade_id: atividadeId,
                grupo_id: grupoId, created_by: userId,
            },
            select: this.trabalhoSelect,
        });
        return this.serializeTrabalho(row);
    }

    /** Same collective rule as lançamentos: pessoal → autor; grupo → financeiro/gerenciar. */
    private static async assertPodeGerirHoras(userId: string, registroId: string) {
        const existing = await prisma.trabalhoRegistro.findUnique({ where: { id: registroId }, select: { created_by: true, grupo_id: true } });
        if (!existing) throw new NotFoundError('Registro de horas');
        if (existing.grupo_id) {
            if (!(await GrupoAuthService.hasGrupoGrant(userId, existing.grupo_id, 'financeiro', 'gerenciar'))) throw new NotFoundError('Registro de horas');
        } else if (existing.created_by !== userId) {
            throw new NotFoundError('Registro de horas');
        }
    }

    static async updateHoras(userId: string, registroId: string, input: { horas?: unknown; nota?: string | null; data_trabalho?: string | null; atividade_id?: string | null }) {
        await this.assertPodeGerirHoras(userId, registroId);
        const data: { horas?: number; nota?: string | null; data_trabalho?: Date | null; atividade_id?: string | null; especie_id?: string | null; produto_artesanal_id?: string | null } = {};
        if (input.horas !== undefined) data.horas = this.parseHoras(input.horas);
        if (input.nota !== undefined) data.nota = this.parseNota(input.nota);
        if (input.data_trabalho !== undefined) data.data_trabalho = this.parseDate(input.data_trabalho);
        if (input.atividade_id !== undefined) {
            // null desvincula (espécie/produto ficam como estão); string
            // re-vincula e re-deriva o alvo a partir da atividade.
            if (input.atividade_id) {
                const existing = await prisma.trabalhoRegistro.findUnique({ where: { id: registroId }, select: { grupo_id: true } });
                const alvo = await this.resolveHorasAlvo(userId, { atividade_id: input.atividade_id }, existing?.grupo_id ?? null);
                data.atividade_id = alvo.atividadeId;
                data.especie_id = alvo.especieId;
                data.produto_artesanal_id = alvo.produtoArtesanalId;
            } else {
                data.atividade_id = null;
            }
        }
        if (!Object.keys(data).length) throw new ValidationError('Informe ao menos um campo para atualizar');
        const row = await prisma.trabalhoRegistro.update({ where: { id: registroId }, data, select: this.trabalhoSelect });
        return this.serializeTrabalho(row);
    }

    /** Apaga de vez — horas não são dinheiro, não passam pelos "excluídos". */
    static async removeHoras(userId: string, registroId: string) {
        await this.assertPodeGerirHoras(userId, registroId);
        await prisma.trabalhoRegistro.delete({ where: { id: registroId } });
    }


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
        // Gastos de produção — a forma "antiga tabela gasto" do ledger unificado.
        const rows = await prisma.atividadeFinanceira.findMany({
            where: grupoId
                ? {
                    ...this.GASTO_PRODUCAO_WHERE,
                    deleted: false,
                    OR: [
                        { atividade: { grupo_id: grupoId } },
                        { planta_ou_semente: { grupo_id: grupoId } },
                    ],
                }
                : {
                    ...this.GASTO_PRODUCAO_WHERE,
                    created_by: userId,
                    deleted: false,
                    // Lente pessoal SEM NADA de grupo: gasto pendurado em
                    // processo do grupo é contabilidade do grupo — vive no
                    // ledger de Nossas Finanças e na face "minhas" da lente
                    // dele, nunca aqui.
                    NOT: {
                        OR: [
                            { atividade: { grupo_id: { not: null } } },
                            { planta_ou_semente: { grupo_id: { not: null } } },
                        ],
                    },
                },
            orderBy: [{ data_atividade: { sort: 'asc', nulls: 'last' } }, { created_at: 'asc' }],
            select: {
                id: true,
                nome: true,
                valor: true,
                descricao: true,
                data_atividade: true,
                created_at: true,
                atividade_id: true,
                planta_ou_semente_id: true,
                // Quem lançou + quando — a lente de grupo mostra a tag
                // "Cadastrado por" em cada item, como a produção faz.
                creator: { select: userProfileSelect },
                responsavel: { select: responsavelEmbedSelect },
                atividade: { select: { tipo: true, subtipo: true, especie_id: true, data: true, descricao: true, produto_artesanal_id: true, produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } }, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } } } },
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
            /** plantio | colheita | fabricacao quando tipo === 'atividade'. */
            atividade_tipo: string | null;
            especie_id: string | null; especie_nome: string | null;
            data: Date | null; rotulo: string;
            total: number;
            itens: { id: string; nome: string; valor: number; descricao: string | null; data_gasto: Date | null; created_at: Date; creator: PublicUserProfile | null; responsavel: ResponsavelEmbed | null }[];
        };
        // Uma linha por COMPRA dentro do drawer de vendas — as vendas
        // discriminadas, como na face "minhas" da lente de grupo.
        type VendaCompraLinha = { compra_id: string; data: Date; quantidade: number; receita: number };
        type VendaGroup = { produto_id: string; titulo: string; unidades: number; receita: number; compras: VendaCompraLinha[] };
        type AtividadeItem = {
            id: string; tipo: 'gasto' | 'ganho'; nome: string;
            categoria: string | null; atividade_avulsa_id: string | null;
            processo_rotulo: string | null; processo_data: Date | null;
            valor: number; data_atividade: Date | null;
            /** Venda manual — units and unit price (both null on plain entries). */
            quantidade: number | null; valor_unitario: number | null;
            /** Photos on this entry ({link id, url}) — cards aggregate the urls;
             *  the edit modal removes by link id. */
            imagens: { id: string; url: string }[];
            created_at: Date;
            creator: PublicUserProfile | null;
            responsavel: ResponsavelEmbed | null;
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
            /** Horas trabalhadas no período (fora dos totais) + os registros. */
            horas: number;
            registros_horas: HorasItem[];
        };
        type HorasItem = { id: string; horas: number; nota: string | null; data_trabalho: Date | null; atividade_id: string | null; atividade: { id: string; tipo: string; subtipo: string | null; rotulo: string; data: Date | null } | null; created_at: Date; creator: PublicUserProfile | null };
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
                    atividades: [], horas: 0, registros_horas: [],
                };
                porEspecie.set(key, e);
            } else {
                // Backfill names if an earlier (gastos-only or sales-only) pass left them null.
                if (!e.especie_nome && nome) e.especie_nome = nome;
                if (!e.especie_nome_popular && popular) e.especie_nome_popular = popular;
            }
            return e;
        };

        // ── Seed: tudo que existe em "Minha produção" vira linha ─────────────
        // Uma espécie/produto artesanal só ganhava linha quando já tinha gasto,
        // venda ou lançamento — a planta recém-cadastrada não aparecia em
        // Minhas finanças e não havia card onde apertar "+ Gasto"/"+ Ganho".
        // Semeia as linhas pela MESMA partição que a aba de produção usa
        // (PlantaService.listMine / listForGrupo): pessoal = plantas do
        // usuário sem grupo + produtos artesanais dele; lente de grupo =
        // plantas do grupo (produto artesanal não tem eixo de grupo — fica só
        // no ledger pessoal). A linha aparece com totais zero, fora de qualquer
        // filtro de período: a produção existe independentemente do período.
        const plantasProducao = await prisma.plantaOuSemente.findMany({
            where: {
                deleted_at: null,
                ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }),
            },
            select: {
                especie_id: true,
                especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
            },
        });
        for (const pl of plantasProducao) {
            if (!pl.especie_id) continue;
            ensureEsp(pl.especie_id, pl.especie_id, pl.especie?.nome_cientifico ?? null, pl.especie?.nomes_populares[0]?.nome_popular ?? null);
        }
        if (!grupoId) {
            const pasProducao = await prisma.produtoArtesanal.findMany({
                where: { created_by: userId, deleted_at: null },
                select: {
                    id: true,
                    produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } },
                },
            });
            for (const pa of pasProducao) {
                ensureEsp(`pa:${pa.id}`, null, null, pa.produto_nomes[0]?.nome ?? 'Produto artesanal', pa.id);
            }
        }

        for (const g of rows) {
            if (!inRange({ data_gasto: g.data_atividade, created_at: g.created_at })) continue;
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
            let atividadeTipo: string | null = null;
            if (g.atividade_id && g.atividade) {
                tipo = 'atividade'; alvoId = g.atividade_id;
                atividadeTipo = g.atividade.tipo;
                especieId = g.atividade.especie_id; especieNome = g.atividade.especie?.nome_cientifico ?? null;
                especieNomePopular = g.atividade.especie?.nomes_populares[0]?.nome_popular ?? null;
                // Fabricação de produto artesanal agrupa no produto, não na espécie.
                paId = especieId ? null : g.atividade.produto_artesanal_id;
                paNome = g.atividade.produto_artesanal?.produto_nomes[0]?.nome ?? null;
                data = g.atividade.data;
                rotulo = rotuloAtividade(g.atividade.tipo, g.atividade.subtipo);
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
                tipo, alvo_id: alvoId, atividade_tipo: atividadeTipo, especie_id: especieId, especie_nome: especieNome,
                data, rotulo, total: 0, itens: [],
            };
            pAgg.total += valor;
            pAgg.itens.push({
                id: g.id, nome: g.nome, valor, descricao: g.descricao, data_gasto: g.data_atividade,
                created_at: g.created_at, creator: toUserProfile(g.creator), responsavel: toResponsavelEmbed(g.responsavel),
            });
            eAgg.processos.set(pkey, pAgg);
        }

        // ── Earnings from marketplace sales (seller side) ────────────────────────
        // A sale counts as earned once it's paid and not refunded/cancelled. Each
        // sold product is mapped to a species through its provenance link
        // (atividade.especie_id).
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
        // fabricação earns into that product's group, mirroring how its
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
            const atividadeSel = {
                select: {
                    ...especieSel.select,
                    produto_artesanal_id: true,
                    produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
                },
            };
            const prods = await prisma.produtoVenda.findMany({
                where: { id: { in: postIds } },
                select: { id: true, atividades: { orderBy: { vinculado_em: 'asc' as const }, select: { atividade: atividadeSel } } },
            });
            for (const p of prods) {
                // Proveniência N:N: a espécie vem da primeira atividade que a
                // tenha (a fabricação de produto artesanal não tem); sem
                // nenhuma com espécie, vale a primeira vinculada.
                const ats = p.atividades.map((v) => v.atividade);
                const src = ats.find((a) => a.especie_id) ?? ats[0] ?? null;
                prodEspecie.set(p.id, {
                    especie_id: src?.especie_id ?? null,
                    nome: src?.especie?.nome_cientifico ?? null,
                    popular: src?.especie?.nomes_populares[0]?.nome_popular ?? null,
                    pa_id: src?.especie_id ? null : (src?.produto_artesanal_id ?? null),
                    pa_nome: src?.produto_artesanal?.produto_nomes[0]?.nome ?? null,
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
            // grupo mode shows only them. Só lançamentos MANUAIS — os gastos de
            // produção da mesma tabela já entraram pelo loop de processos acima.
            where: grupoId
                ? { grupo_id: grupoId, deleted: false, ...this.LANCAMENTO_MANUAL_WHERE }
                : { created_by: userId, grupo_id: null, deleted: false, ...this.LANCAMENTO_MANUAL_WHERE },
            orderBy: [{ data_atividade: { sort: 'desc', nulls: 'first' } }, { created_at: 'desc' }],
            select: {
                id: true, tipo: true, nome: true, processo_rotulo: true,
                atividade_avulsa_id: true,
                atividade_avulsa: { select: { nome: true } },
                valor: true, quantidade: true, valor_unitario: true, data_atividade: true, created_at: true,
                especie_id: true,
                especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                produto_artesanal_id: true,
                produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                    select: { id: true, imagem: { select: { imagem_url: true } } },
                },
                atividade_id: true,
                atividade: { select: { tipo: true, subtipo: true, data: true } },
                creator: { select: userProfileSelect },
                responsavel: { select: responsavelEmbedSelect },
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
                ?? (a.atividade ? rotuloAtividade(a.atividade.tipo, a.atividade.subtipo) : null);
            const processoData = a.atividade?.data ?? null;
            const item: AtividadeItem = {
                id: a.id, tipo: a.tipo as 'gasto' | 'ganho', nome: a.nome,
                categoria: a.atividade_avulsa?.nome ?? null,
                atividade_avulsa_id: a.atividade_avulsa_id,
                processo_rotulo: processoRotulo, processo_data: processoData,
                valor: Number(a.valor), data_atividade: a.data_atividade,
                quantidade: a.quantidade == null ? null : Number(a.quantidade),
                valor_unitario: a.valor_unitario == null ? null : Number(a.valor_unitario),
                imagens: a.imagens
                    .map((i) => ({ id: i.id, url: i.imagem?.imagem_url ?? '' }))
                    .filter((i) => !!i.url),
                created_at: a.created_at, creator: toUserProfile(a.creator), responsavel: toResponsavelEmbed(a.responsavel),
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

        // ── Horas trabalhadas ("+ hr trabalhada") ───────────────────────────
        // Mesma partição do ledger; filtradas pelo período por data_trabalho
        // (ou created_at). Só tempo: o card mostra "N h · R$ X/h", onde X é
        // (ganhos − gastos) ÷ horas — derivado, nunca pedido.
        // Lente de grupo: sem horas (D42) — linhas saem com horas 0 e sem registros.
        if (!grupoId) {
            const horasRows = await prisma.trabalhoRegistro.findMany({
                where: grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null },
                orderBy: [{ data_trabalho: 'desc' }, { created_at: 'desc' }],
                select: {
                    id: true, horas: true, nota: true, data_trabalho: true, created_at: true,
                    especie_id: true, produto_artesanal_id: true, atividade_id: true,
                    especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' as const }, take: 1, select: { nome_popular: true } } } },
                    produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
                    atividade: { select: { id: true, tipo: true, subtipo: true, data: true } },
                    creator: { select: userProfileSelect },
                },
            });
            for (const h of horasRows) {
                if (!inRange({ data_gasto: h.data_trabalho, created_at: h.created_at })) continue;
                const eAgg = h.especie_id
                    ? ensureEsp(h.especie_id, h.especie_id, h.especie?.nome_cientifico ?? null, h.especie?.nomes_populares[0]?.nome_popular ?? null)
                    : h.produto_artesanal_id
                        ? ensureEsp(`pa:${h.produto_artesanal_id}`, null, null, h.produto_artesanal?.produto_nomes[0]?.nome ?? 'Produto artesanal', h.produto_artesanal_id)
                        : null;
                if (!eAgg) continue;
                const horas = Number(h.horas);
                eAgg.horas += horas;
                eAgg.registros_horas.push({
                    id: h.id, horas, nota: h.nota, data_trabalho: h.data_trabalho, atividade_id: h.atividade_id,
                    atividade: h.atividade ? { ...h.atividade, rotulo: rotuloAtividade(h.atividade.tipo, h.atividade.subtipo) } : null,
                    created_at: h.created_at, creator: toUserProfile(h.creator),
                });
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
                horas: Math.round(e.horas * 100) / 100,
                // R$/h derivado: saldo do produto ÷ horas. null sem horas.
                valor_hora: e.horas > 0 ? round((e.earned - e.total) / e.horas) : null,
                registros_horas: e.registros_horas,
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
        // Fotos dos ANÚNCIOS vendidos na linha entram no carrossel DEPOIS das
        // fotos de produção (plantas da espécie / produto artesanal): a farinha
        // vendida sob a mandioca aparece no card da mandioca, não só a planta.
        // Para a linha sem produção fotografável (plantas sem foto, ou linha
        // por-produto — produto_row_id) elas são as únicas fotos.
        const MAX_FOTOS_COM_ANUNCIOS = 12;
        const fotosPorProduto = new Map<string, string[]>();
        const produtoIdsFoto = [...new Set(por_especie.flatMap((e) => e.vendas.map((v) => v.produto_id)))];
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
            const producao = e.produto_artesanal_id
                ? fotosPorPa.get(e.produto_artesanal_id) ?? []
                : e.especie_id ? fotosPorEspecie.get(e.especie_id) ?? [] : [];
            const imagens = [...producao];
            for (const v of e.vendas) {
                for (const url of fotosPorProduto.get(v.produto_id) ?? []) {
                    if (imagens.length < MAX_FOTOS_COM_ANUNCIOS && !imagens.includes(url)) imagens.push(url);
                }
            }
            return { ...e, imagens, imagem_url: imagens[0] ?? null };
        });

        const total_geral = round(por_especie.reduce((s, e) => s + e.total, 0) + atividadesGasto);
        const total_earned = round(por_especie.reduce((s, e) => s + e.earned, 0) + atividadesGanho);

        // Categorias do ledger (atividades avulsas) — inclusive as VAZIAS, para
        // a categoria recém-criada sobreviver ao reload, cada uma com as fotos
        // da própria entidade (as dos lançamentos continuam nos itens).
        const avulsaRows = await prisma.atividadeAvulsa.findMany({
            where: { deleted: false, ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }) },
            orderBy: { created_at: 'asc' },
            select: this.avulsaSelect,
        });

        return {
            total_geral, total_earned, frete,
            from: opts.from ?? null, to: opts.to ?? null, por_especie: por_especie_com_foto, atividades,
            atividades_avulsas: avulsaRows.map((a) => this.serializeAvulsa(a)),
        };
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
        // D42: "meus" anúncios = os de que sou responsável (pessoa vinculada à
        // minha conta) OU, sem responsável, os que eu publiquei (regra antiga).
        const minhasPessoas = await GrupoPessoaService.pessoaIdsDoUsuario(grupoId, userId);
        const meusPosts = await prisma.produtoVenda.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                OR: [
                    ...(minhasPessoas.length ? [{ responsavel_pessoa_id: { in: minhasPessoas } }] : []),
                    { responsavel_pessoa_id: null, usuario_vendedor_id: userId },
                ],
            },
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
                const meuSplit = spProdutores.find((p) => p?.pessoa_id ? minhasPessoas.includes(p.pessoa_id) : p?.id === userId);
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
                    // Cadeia de proveniência, por atividade vinculada (N:N):
                    // atividade → origem → origem da origem (fabricação → colheita → plantio).
                    atividades: { select: { atividade: { select: { id: true, grupo_id: true, origem: { select: { id: true, grupo_id: true, origem: { select: { id: true, grupo_id: true } } } } } } } },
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
            const addAlvo = (proc: { id: string; grupo_id: string | null } | null | undefined, postId: string) => {
                if (!proc) return;
                const lista = alvoParaPosts.get(proc.id) ?? [];
                if (!lista.includes(postId)) lista.push(postId);
                alvoParaPosts.set(proc.id, lista);
            };
            for (const post of posts) {
                for (const { atividade } of post.atividades) {
                    addAlvo(atividade, post.id);
                    addAlvo(atividade.origem, post.id);
                    addAlvo(atividade.origem?.origem, post.id);
                }
            }
            if (alvoParaPosts.size) {
                const gastosRows = await prisma.atividadeFinanceira.findMany({
                    where: {
                        ...this.GASTO_PRODUCAO_WHERE,
                        deleted: false,
                        created_by: userId,
                        atividade_id: { in: [...alvoParaPosts.keys()] },
                    },
                    select: { valor: true, data_atividade: true, created_at: true, atividade_id: true },
                });
                const porPost = new Map<string, number>();
                for (const g of gastosRows) {
                    // Mesmo recorte de período da lente pessoal: data_gasto
                    // quando existe, senão o registro.
                    if (!inRange((g.data_atividade ?? g.created_at).getTime())) continue;
                    if (!g.atividade_id) continue;
                    const posts = alvoParaPosts.get(g.atividade_id) ?? [];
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
