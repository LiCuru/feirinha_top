"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GastoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const diaBrasilia_1 = require("../../utils/diaBrasilia");
const tagProdutoService_1 = require("../marketplace/tagProdutoService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const responsavelEmbed_1 = require("../grupo/responsavelEmbed");
const grupoPessoaService_1 = require("../grupo/grupoPessoaService");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
const atividadeRotulo_1 = require("../atividade/atividadeRotulo");
const cardHistoricoService_1 = require("../historico/cardHistoricoService");
const ALVO_FIELD = {
    atividade: 'atividade_id',
    planta: 'planta_ou_semente_id',
};
const NOME_MAX = 255;
const DESCRICAO_MAX = 2000;
class GastoService {
    static linhaHist(id) {
        return prismaClient_1.prisma.atividadeFinanceira.findUnique({ where: { id }, select: this.linhaHistSelect }).catch(() => null);
    }
    static rotuloLinha(r) {
        const t = r.quantidade ? 'Venda' : r.tipo === 'gasto' ? 'Gasto' : 'Ganho';
        return `${t} “${r.nome}” de ${cardHistoricoService_1.CardHistoricoService.brl(r.valor)}`;
    }
    static diffLinha(a, d) {
        const m = [];
        if (a.tipo !== d.tipo)
            m.push(`tipo ${a.tipo} → ${d.tipo}`);
        if (a.nome !== d.nome)
            m.push(`nome “${a.nome}” → “${d.nome}”`);
        if (Number(a.valor) !== Number(d.valor))
            m.push(`valor ${cardHistoricoService_1.CardHistoricoService.brl(a.valor)} → ${cardHistoricoService_1.CardHistoricoService.brl(d.valor)}`);
        if (Number(a.quantidade ?? 0) !== Number(d.quantidade ?? 0))
            m.push(`unidades ${Number(a.quantidade ?? 0)} → ${Number(d.quantidade ?? 0)}`);
        const da = cardHistoricoService_1.CardHistoricoService.dataBr(a.data_atividade);
        const dd = cardHistoricoService_1.CardHistoricoService.dataBr(d.data_atividade);
        if (da !== dd)
            m.push(`data ${da ?? 'sem data'} → ${dd ?? 'sem data'}`);
        if ((a.descricao ?? null) !== (d.descricao ?? null))
            m.push('descrição alterada');
        if ((a.processo_rotulo ?? null) !== (d.processo_rotulo ?? null))
            m.push(`rótulo “${a.processo_rotulo ?? '—'}” → “${d.processo_rotulo ?? '—'}”`);
        if ((a.atividade_avulsa?.nome ?? null) !== (d.atividade_avulsa?.nome ?? null))
            m.push(`atividade “${a.atividade_avulsa?.nome ?? '—'}” → “${d.atividade_avulsa?.nome ?? '—'}”`);
        return m;
    }
    static async histLinha(userId, r, acao, texto, extra = []) {
        if (!r)
            return;
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [...(await cardHistoricoService_1.CardHistoricoService.cardsDoLancamento(r)), ...extra], 'financeiro', acao, texto);
    }
    static async histEdicao(userId, antes, depois) {
        if (!antes || !depois)
            return;
        const mud = this.diffLinha(antes, depois);
        if (!mud.length)
            return;
        // Mudou de categoria: os dois cards ficam sabendo.
        const extra = await cardHistoricoService_1.CardHistoricoService.cardsDoLancamento(antes);
        await this.histLinha(userId, depois, 'lancamento_editado', `${antes.quantidade ? 'Venda' : antes.tipo === 'gasto' ? 'Gasto' : 'Ganho'} “${antes.nome}” editado: ${mud.join('; ')}`, extra);
    }
    static fmtHorasHist(h) {
        const tot = Math.round(h * 60);
        const hh = Math.floor(tot / 60);
        const mm = tot % 60;
        return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`;
    }
    static descHoras(r) {
        const partes = [cardHistoricoService_1.CardHistoricoService.dataBr(r.data_trabalho ?? null)];
        if (r.hora_inicio_min != null && r.hora_fim_min != null)
            partes.push(`${this.fmtHorario(r.hora_inicio_min)}–${this.fmtHorario(r.hora_fim_min)}`);
        const ctx = partes.filter(Boolean).join(', ');
        return `${this.fmtHorasHist(Number(r.horas))}${ctx ? ` (${ctx})` : ''}${r.nota ? ` — ${r.nota}` : ''}`;
    }
    static async cardsDasHoras(r) {
        if (r.especie_id || r.produto_artesanal_id || r.produto_venda_id)
            return cardHistoricoService_1.CardHistoricoService.cardsDoLancamento(r);
        return cardHistoricoService_1.CardHistoricoService.cardsDaAtividade(r.atividade_id);
    }
    static ehMeu(proprio, pessoaId) {
        return !!proprio && !!pessoaId && proprio.pessoaIds.includes(pessoaId);
    }
    /**
     * Próprio: o responsável do lançamento tem de ser a própria pessoa. Na
     * CRIAÇÃO (`assumirPropria`), sem valor no body assume a pessoa vinculada;
     * na EDIÇÃO, valor vazio significa "devolver ao grupo" — recusado.
     */
    static async resolverResponsavelProprio(grupoId, proprio, valor, opts = { assumirPropria: true }) {
        if (!proprio)
            return grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(grupoId, valor);
        if (!proprio.pessoaIds.length)
            throw new errorHandler_1.ForbiddenError(this.SEM_PESSOA_MSG);
        const vazio = valor === undefined || valor === null || valor === '';
        const resolvido = await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(grupoId, vazio && opts.assumirPropria ? proprio.pessoaIds[0] : valor);
        if (!this.ehMeu(proprio, resolvido))
            throw new errorHandler_1.ForbiddenError(this.SO_O_SEU_MSG);
        return resolvido;
    }
    /** Próprio: a espécie é "minha" quando tenho uma plantação dela no grupo. */
    static async assertEspecieMinha(grupoId, proprio, especieId) {
        const n = await prismaClient_1.prisma.plantaOuSemente.count({
            where: { grupo_id: grupoId, especie_id: especieId, deleted_at: null, responsavel_pessoa_id: { in: proprio.pessoaIds } },
        });
        if (!n)
            throw new errorHandler_1.ForbiddenError('Esta plantação não é sua — só quem gerencia o financeiro lança nela');
    }
    /** Próprio: a atividade (produção) é "minha" quando a planta ou o produto dela é meu. */
    static async assertAtividadeMinha(grupoId, proprio, atividadeId) {
        const a = await prismaClient_1.prisma.atividade.findUnique({
            where: { id: atividadeId },
            select: {
                grupo_id: true, deleted: true, responsavel_pessoa_id: true,
                planta_ou_semente: { select: { responsavel_pessoa_id: true } },
                produto_artesanal: { select: { responsavel_pessoa_id: true } },
            },
        });
        if (!a || a.deleted || a.grupo_id !== grupoId)
            throw new errorHandler_1.NotFoundError('Atividade');
        const dono = a.responsavel_pessoa_id ?? a.planta_ou_semente?.responsavel_pessoa_id ?? a.produto_artesanal?.responsavel_pessoa_id ?? null;
        if (!this.ehMeu(proprio, dono))
            throw new errorHandler_1.ForbiddenError('Esta atividade não é sua — só quem gerencia o financeiro lança nela');
    }
    // ── Authorization (owner-only) ──────────────────────────────────────────────
    // A gasto's permission is "can you manage its target", so we defer to the
    // shared ResourceAuthService. GastoAlvoTipo is the same union as ResourceTipo.
    static async assertCanManage(userId, tipo, alvoId) {
        return resourceAuthService_1.ResourceAuthService.assertCanManage(userId, tipo, alvoId);
    }
    static async canManage(userId, tipo, alvoId) {
        return resourceAuthService_1.ResourceAuthService.canManage(userId, tipo, alvoId);
    }
    static parseDate(d) {
        if (!d)
            return null;
        const trimmed = d.trim();
        if (!trimmed)
            return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime()))
            throw new errorHandler_1.ValidationError('data_gasto inválida');
        return parsed;
    }
    static parseValor(v) {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n))
            throw new errorHandler_1.ValidationError('Valor inválido');
        if (n <= 0)
            throw new errorHandler_1.ValidationError('Valor deve ser maior que zero');
        // DECIMAL(14,4) — guard against absurd magnitudes before the DB rejects it.
        if (n >= 1e10)
            throw new errorHandler_1.ValidationError('Valor muito alto');
        // Round to 4 decimal places to match the column scale.
        return Math.round(n * 1e4) / 1e4;
    }
    static imagensDe(row) {
        return (row?.imagens ?? [])
            .map((i) => ({ id: i.id, url: i.imagem?.imagem_url ?? '' }))
            .filter((i) => !!i.url);
    }
    /**
     * Vincula imagens já enviadas (só as do próprio usuário) a uma linha do
     * ledger — gasto de produção ou lançamento. A primeira vira principal.
     */
    static async vincularImagensProprias(userId, rowId, ids) {
        const imagemIds = [...new Set((Array.isArray(ids) ? ids : []).filter((v) => typeof v === 'string'))];
        if (!imagemIds.length)
            return;
        const proprias = await prismaClient_1.prisma.imagem.findMany({
            where: { id: { in: imagemIds }, uploaded_by: userId, deleted: false },
            select: { id: true },
        });
        const validas = new Set(proprias.map((i) => i.id));
        const jaTem = await prismaClient_1.prisma.atividadeFinanceiraImagem.count({ where: { atividade_financeira_id: rowId, deleted: false } });
        let primeira = jaTem === 0;
        for (const id of imagemIds) {
            if (!validas.has(id))
                continue;
            await prismaClient_1.prisma.atividadeFinanceiraImagem.create({
                data: { atividade_financeira_id: rowId, imagem_id: id, principal: primeira, created_by: userId },
            });
            primeira = false;
        }
    }
    /** Production rows keep the historical wire shape: `data_gasto`. */
    static serialize(g) {
        const { data_atividade, imagens, ...rest } = g;
        return {
            imagens: this.imagensDe({ imagens }),
            ...rest,
            valor: Number(g.valor),
            data_gasto: data_atividade ?? null,
        };
    }
    // ── CRUD (gastos de produção — /atividades/:id/gastos, /plantas/:id/gastos) ─
    static async add(userId, tipo, alvoId, input) {
        await this.assertCanManage(userId, tipo, alvoId);
        // D42: responsável só quando o alvo é do grupo (o gasto herda a lente do alvo).
        const responsavelId = await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(await this.grupoDoAlvo(tipo, alvoId), input.responsavel_pessoa_id);
        const nome = (input.nome ?? '').trim();
        if (!nome)
            throw new errorHandler_1.ValidationError('Nome do gasto não pode ser vazio');
        if (nome.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        const descricao = (input.descricao ?? '').trim() || null;
        if (descricao && descricao.length > DESCRICAO_MAX) {
            throw new errorHandler_1.ValidationError(`Descrição muito longa (máximo ${DESCRICAO_MAX} caracteres)`);
        }
        const valor = this.parseValor(input.valor);
        const row = await prismaClient_1.prisma.atividadeFinanceira.create({
            data: {
                tipo: 'gasto',
                [ALVO_FIELD[tipo]]: alvoId,
                nome,
                valor,
                descricao,
                data_atividade: this.parseDate(input.data_gasto),
                created_by: userId,
                responsavel_pessoa_id: responsavelId,
            },
            select: this.gastoSelect,
        });
        await this.histLinha(userId, await this.linhaHist(row.id), 'gasto_adicionado', `${this.rotuloLinha({ tipo: 'gasto', nome, valor })} adicionado na produção`);
        // Comprovante na criação (fotos já enviadas), como o lançamento manual.
        if (input.imagem_ids) {
            await this.vincularImagensProprias(userId, row.id, input.imagem_ids);
            const comFotos = await prismaClient_1.prisma.atividadeFinanceira.findUnique({ where: { id: row.id }, select: this.gastoSelect });
            return this.serialize(comFotos ?? row);
        }
        return this.serialize(row);
    }
    /**
     * Comprovante de um gasto de produção (2026-10-13): anexa uma foto já
     * enviada / remove uma foto. Mesma regra de quem pode editar o gasto
     * (autora ainda no grupo, ou quem gere o alvo). A foto é sempre
     * opcional: o gasto entra sem ela e a tela marca "sem comprovante".
     */
    static async addImagemGasto(userId, tipo, alvoId, gastoId, imagemId) {
        const existing = await this.findGastoProducao(gastoId, tipo, alvoId);
        if (!existing)
            throw new errorHandler_1.NotFoundError('Gasto');
        if (!(await this.autoraAindaPode(userId, existing)) && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId);
        }
        const imagem = await prismaClient_1.prisma.imagem.findFirst({
            where: { id: imagemId, uploaded_by: userId, deleted: false },
            select: { id: true, imagem_url: true },
        });
        if (!imagem)
            throw new errorHandler_1.NotFoundError('Imagem');
        const jaTem = await prismaClient_1.prisma.atividadeFinanceiraImagem.count({ where: { atividade_financeira_id: gastoId, deleted: false } });
        const link = await prismaClient_1.prisma.atividadeFinanceiraImagem.create({
            data: { atividade_financeira_id: gastoId, imagem_id: imagemId, principal: jaTem === 0, created_by: userId },
            select: { id: true },
        });
        return { id: link.id, url: imagem.imagem_url };
    }
    static async removeImagemGasto(userId, tipo, alvoId, gastoId, linkId) {
        const existing = await this.findGastoProducao(gastoId, tipo, alvoId);
        if (!existing)
            throw new errorHandler_1.NotFoundError('Gasto');
        if (!(await this.autoraAindaPode(userId, existing)) && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId);
        }
        const result = await prismaClient_1.prisma.atividadeFinanceiraImagem.updateMany({
            where: { id: linkId, atividade_financeira_id: gastoId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Foto');
    }
    /** Grupo dono do alvo do gasto de produção (atividade ou planta). */
    static async grupoDoAlvo(tipo, alvoId) {
        if (tipo === 'atividade') {
            return (await prismaClient_1.prisma.atividade.findUnique({ where: { id: alvoId }, select: { grupo_id: true } }))?.grupo_id ?? null;
        }
        return (await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id: alvoId }, select: { grupo_id: true } }))?.grupo_id ?? null;
    }
    static async list(userId, tipo, alvoId) {
        await this.assertCanManage(userId, tipo, alvoId);
        const rows = await prismaClient_1.prisma.atividadeFinanceira.findMany({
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
    static async findGastoProducao(gastoId, tipo, alvoId) {
        const existing = await prismaClient_1.prisma.atividadeFinanceira.findUnique({
            where: { id: gastoId },
            select: {
                created_by: true, deleted: true, tipo: true,
                especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_avulsa_id: true,
                atividade_id: true, planta_ou_semente_id: true, grupo_id: true,
            },
        });
        const ehProducao = existing && existing.tipo === 'gasto'
            && !existing.especie_id && !existing.produto_artesanal_id && !existing.produto_venda_id && !existing.atividade_avulsa_id;
        if (!existing || existing.deleted || !ehProducao || existing[ALVO_FIELD[tipo]] !== alvoId) {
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
    static async autoraAindaPode(userId, linha) {
        if (linha.created_by !== userId)
            return false;
        if (!linha.grupo_id)
            return true;
        return grupoAuthService_1.GrupoAuthService.isMembro(userId, linha.grupo_id);
    }
    /** Partial update — only the fields present in `input` are touched. */
    static async update(userId, tipo, alvoId, gastoId, input) {
        const existing = await this.findGastoProducao(gastoId, tipo, alvoId);
        if (!existing)
            throw new errorHandler_1.NotFoundError('Gasto');
        const isAuthor = await this.autoraAindaPode(userId, existing);
        if (!isAuthor && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId); // throws the standard 403
        }
        const data = {};
        if (input.nome !== undefined) {
            const nome = (input.nome ?? '').trim();
            if (!nome)
                throw new errorHandler_1.ValidationError('Nome do gasto não pode ser vazio');
            if (nome.length > NOME_MAX)
                throw new errorHandler_1.ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
            data.nome = nome;
        }
        if (input.valor !== undefined)
            data.valor = this.parseValor(input.valor);
        if (input.descricao !== undefined) {
            const descricao = (input.descricao ?? '').trim() || null;
            if (descricao && descricao.length > DESCRICAO_MAX) {
                throw new errorHandler_1.ValidationError(`Descrição muito longa (máximo ${DESCRICAO_MAX} caracteres)`);
            }
            data.descricao = descricao;
        }
        if (input.data_gasto !== undefined)
            data.data_atividade = this.parseDate(input.data_gasto);
        if (!Object.keys(data).length)
            throw new errorHandler_1.ValidationError('Informe ao menos um campo para atualizar');
        const antes = await this.linhaHist(gastoId);
        const row = await prismaClient_1.prisma.atividadeFinanceira.update({ where: { id: gastoId }, data, select: this.gastoSelect });
        await this.histEdicao(userId, antes, await this.linhaHist(gastoId));
        return this.serialize(row);
    }
    static async remove(userId, tipo, alvoId, gastoId) {
        const existing = await this.findGastoProducao(gastoId, tipo, alvoId);
        if (!existing)
            throw new errorHandler_1.NotFoundError('Gasto');
        const isAuthor = await this.autoraAindaPode(userId, existing);
        if (!isAuthor && !(await this.canManage(userId, tipo, alvoId))) {
            await this.assertCanManage(userId, tipo, alvoId); // throws the standard 403
        }
        await prismaClient_1.prisma.atividadeFinanceira.update({
            where: { id: gastoId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        const r = await this.linhaHist(gastoId);
        if (r)
            await this.histLinha(userId, r, 'lancamento_excluido', `${this.rotuloLinha(r)} excluído`);
    }
    /**
     * Undo a soft delete. Author-only and keyed by gasto id alone (no target in
     * the route): the trash listing on Minhas finanças spans every target type,
     * and `created_by` is what scopes both that listing and the resumo.
     * Production rows only — manual entries restore via restoreAtividade.
     */
    static async restoreGasto(userId, gastoId) {
        const existing = await prismaClient_1.prisma.atividadeFinanceira.findUnique({
            where: { id: gastoId },
            select: {
                created_by: true, deleted: true, tipo: true, grupo_id: true,
                especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_avulsa_id: true,
            },
        });
        const ehProducao = existing && existing.tipo === 'gasto'
            && !existing.especie_id && !existing.produto_artesanal_id && !existing.produto_venda_id && !existing.atividade_avulsa_id;
        if (!existing || !existing.deleted || !ehProducao || !(await this.autoraAindaPode(userId, existing))) {
            throw new errorHandler_1.NotFoundError('Gasto');
        }
        const row = await prismaClient_1.prisma.atividadeFinanceira.update({
            where: { id: gastoId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
            select: this.gastoSelect,
        });
        const r = await this.linhaHist(gastoId);
        if (r)
            await this.histLinha(userId, r, 'lancamento_recuperado', `${this.rotuloLinha(r)} recuperado dos excluídos`);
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
    static async listExcluidos(userId, grupoId = null) {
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
            prismaClient_1.prisma.atividadeFinanceira.findMany({
                where: gastoWhere,
                orderBy: { deleted_at: 'desc' },
                take: 100,
                select: {
                    id: true, nome: true, valor: true, data_atividade: true, deleted_at: true,
                    atividade_id: true, planta_ou_semente_id: true,
                },
            }),
            prismaClient_1.prisma.atividadeFinanceira.findMany({
                where: manualWhere,
                orderBy: { deleted_at: 'desc' },
                take: 100,
                select: { id: true, tipo: true, nome: true, valor: true, data_atividade: true, deleted_at: true },
            }),
        ]);
        const alvoTipo = (g) => g.atividade_id ? 'atividade' : g.planta_ou_semente_id ? 'planta' : null;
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
    static async addAtividade(userId, input, 
    /** Lens: set (pre-authorized in the controller) when writing to a grupo's ledger. */
    grupoId = null, 
    /** 2026-10-14: membro sem grant financeiro — só lança no que é dele, como ele. */
    proprio = null) {
        if (proprio && !grupoId)
            throw new errorHandler_1.ValidationError('O recorte próprio só existe na lente do grupo');
        const tipo = input.tipo;
        if (tipo !== 'gasto' && tipo !== 'ganho') {
            throw new errorHandler_1.ValidationError("tipo deve ser 'gasto' ou 'ganho'");
        }
        const nome = (input.nome ?? '').trim();
        if (!nome)
            throw new errorHandler_1.ValidationError('Nome da atividade não pode ser vazio');
        if (nome.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        const valor = this.parseValor(input.valor);
        const venda = this.parseVenda(tipo, input.quantidade, input.valor_unitario, valor);
        const categoria = (input.categoria ?? '').trim() || null;
        if (categoria && categoria.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
        const processoRotulo = (input.processo_rotulo ?? '').trim() || null;
        if (processoRotulo && processoRotulo.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Rótulo do processo muito longo (máximo ${NOME_MAX} caracteres)`);
        // Optional attribution (added from a species or produto-artesanal
        // row's details drawer) — at most one of the two. Species are shared
        // botanical entities, so any user may attribute an entry to one; a
        // produto artesanal is private, so it must belong to the caller.
        const especieId = input.especie_id || null;
        const produtoArtesanalId = input.produto_artesanal_id || null;
        const produtoVendaId = input.produto_venda_id || null;
        if ([especieId, produtoArtesanalId, produtoVendaId].filter(Boolean).length > 1) {
            throw new errorHandler_1.ValidationError('Informe apenas um alvo: especie_id, produto_artesanal_id ou produto_venda_id');
        }
        if (especieId) {
            const especie = await prismaClient_1.prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
            if (!especie)
                throw new errorHandler_1.NotFoundError('Espécie');
            if (proprio)
                await this.assertEspecieMinha(grupoId, proprio, especieId);
        }
        if (produtoVendaId) {
            // D67: o anúncio tem de ser da lente (do grupo sob a lente; meu e
            // sem grupo fora dela) e não excluído. Próprio: anúncio meu.
            const pv = await prismaClient_1.prisma.produtoVenda.findUnique({
                where: { id: produtoVendaId },
                select: { usuario_vendedor_id: true, grupo_vendedor_id: true, excluido_em: true, responsavel_pessoa_id: true },
            });
            const daLente = grupoId ? pv?.grupo_vendedor_id === grupoId : (pv?.usuario_vendedor_id === userId && !pv?.grupo_vendedor_id);
            if (!pv || pv.excluido_em || !daLente)
                throw new errorHandler_1.NotFoundError('Anúncio');
            if (proprio && !this.ehMeu(proprio, pv.responsavel_pessoa_id) && pv.usuario_vendedor_id !== userId) {
                throw new errorHandler_1.ForbiddenError('Este anúncio não é seu — só quem gerencia o financeiro lança nele');
            }
        }
        if (produtoArtesanalId) {
            // Partição da lente: sob a lente o produto é DO GRUPO (qualquer
            // pessoa com o grant lança nele — antes a checagem era por autor,
            // o que barrava a gestora no produto cadastrado por outra); fora
            // dela, só o próprio produto pessoal.
            const pa = await prismaClient_1.prisma.produtoArtesanal.findUnique({
                where: { id: produtoArtesanalId },
                select: { created_by: true, deleted_at: true, grupo_id: true, responsavel_pessoa_id: true },
            });
            const doLedger = grupoId ? pa?.grupo_id === grupoId : (pa?.created_by === userId && !pa?.grupo_id);
            if (!pa || pa.deleted_at || !doLedger)
                throw new errorHandler_1.NotFoundError('Produto artesanal');
            if (proprio && !this.ehMeu(proprio, pa.responsavel_pessoa_id)) {
                throw new errorHandler_1.ForbiddenError('Este produto não é seu — só quem gerencia o financeiro lança nele');
            }
        }
        // Optional link to a concrete atividade — the caller must be able to
        // manage it (same rule as gastos on it). Próprio: basta que a
        // atividade seja de uma planta/produto meu.
        const atividadeId = input.atividade_id || null;
        if (atividadeId) {
            if (proprio)
                await this.assertAtividadeMinha(grupoId, proprio, atividadeId);
            else
                await this.assertCanManage(userId, 'atividade', atividadeId);
            // O lançamento entra no ledger da lente ativa (`grupoId`): a
            // atividade a que ele se prende tem que ser do MESMO ledger.
            const ativ = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } });
            if ((ativ?.grupo_id ?? null) !== (grupoId ?? null)) {
                throw new errorHandler_1.ValidationError('Esta atividade é de outra conta (pessoal × grupo) — escolha uma atividade da conta em que você está lançando');
            }
        }
        // D42: de quem é. Próprio: sempre a própria pessoa.
        const responsavelId = await this.resolverResponsavelProprio(grupoId, proprio, input.responsavel_pessoa_id);
        // Sem espécie/produto o lançamento pertence a uma categoria do ledger
        // (atividade avulsa) — SEMPRE materializada como entidade: `categoria`
        // quando veio, senão o próprio nome (o agrupamento legado). Isso mantém
        // o invariante que separa lançamento manual de gasto de produção.
        // Próprio: a categoria existente tem de ser minha; a nova nasce minha.
        let avulsaId = null;
        if (!especieId && !produtoArtesanalId && !produtoVendaId) {
            avulsaId = await this.resolverAvulsa(userId, grupoId, categoria ?? nome, { proprio, responsavelId: proprio ? responsavelId : null });
        }
        const row = await prismaClient_1.prisma.atividadeFinanceira.create({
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
                produto_venda_id: produtoVendaId,
                atividade_id: atividadeId,
                grupo_id: grupoId,
                created_by: userId,
                responsavel_pessoa_id: responsavelId,
            },
            select: this.atividadeSelect,
        });
        // Photos-first flow: link pre-uploaded images. Only the caller's own
        // uploads qualify, so one user can't attach another's imagem rows.
        const imagemIds = [...new Set((input.imagem_ids ?? []).filter((v) => typeof v === 'string'))];
        if (imagemIds.length) {
            const proprias = await prismaClient_1.prisma.imagem.findMany({
                where: { id: { in: imagemIds }, uploaded_by: userId, deleted: false },
                select: { id: true },
            });
            const validas = new Set(proprias.map((i) => i.id));
            let primeira = true;
            for (const id of imagemIds) {
                if (!validas.has(id))
                    continue;
                await prismaClient_1.prisma.atividadeFinanceiraImagem.create({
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
        const rh = await this.linhaHist(row.id);
        if (rh)
            await this.histLinha(userId, rh, 'lancamento_adicionado', `${this.rotuloLinha(rh)} adicionado${rh.processo_rotulo ? ` (${rh.processo_rotulo})` : ''}`);
        return this.serializeAtividade(row);
    }
    // ── Alvos ("vincular a") — the user's own processos of a species/product ────
    /**
     * The plantios/colheitas/processamentos a lançamento can attach to: the
     * caller's own, for the given species (or the processamentos of a produto
     * artesanal). Feeds the pick-or-create dropdown on the Novo gasto/ganho
     * modals.
     */
    static async listAlvos(userId, opts, grupoId = null, proprio = null) {
        const especieId = opts.especieId || null;
        const produtoArtesanalId = opts.produtoArtesanalId || null;
        const produtoVendaId = opts.produtoVendaId || null;
        if ([especieId, produtoArtesanalId, produtoVendaId].filter(Boolean).length > 1)
            throw new errorHandler_1.ValidationError('Informe apenas um: especie_id, produto_artesanal_id ou produto_venda_id');
        if (!especieId && !produtoArtesanalId && !produtoVendaId)
            throw new errorHandler_1.ValidationError('Informe especie_id, produto_artesanal_id ou produto_venda_id');
        // Lens: in grupo context the dropdown offers the grupo's processos,
        // not the member's personal ones. Pessoal: só processos FORA de grupo
        // — lançamento pessoal não pendura em produção do grupo (partição).
        // Próprio (2026-10-14): só os processos de planta/produto MEU.
        const dono = grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null };
        // D67: no card do anúncio, as produções vinculadas a ele (e as do
        // produto artesanal que guarda a produção dele).
        let alvoAnuncio = null;
        if (produtoVendaId) {
            const vinculos = await prismaClient_1.prisma.produtoVendaAtividade.findMany({
                where: { produto_id: produtoVendaId, atividade: { deleted: false } },
                select: { atividade_id: true, atividade: { select: { produto_artesanal_id: true } } },
            });
            const ids = vinculos.map((v) => v.atividade_id);
            const paIds = [...new Set(vinculos.map((v) => v.atividade.produto_artesanal_id).filter((x) => !!x))];
            alvoAnuncio = { OR: [{ id: { in: ids } }, ...(paIds.length ? [{ produto_artesanal_id: { in: paIds } }] : [])] };
        }
        const rowsTodas = await prismaClient_1.prisma.atividade.findMany({
            where: {
                ...(alvoAnuncio ?? (produtoArtesanalId ? { produto_artesanal_id: produtoArtesanalId } : { especie_id: especieId })),
                ...dono, deleted: false,
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: {
                id: true, tipo: true, subtipo: true, data: true, responsavel_pessoa_id: true,
                planta_ou_semente: { select: { responsavel_pessoa_id: true } },
                produto_artesanal: { select: { responsavel_pessoa_id: true } },
            },
        });
        const rows = proprio
            ? rowsTodas.filter((a) => this.ehMeu(proprio, a.responsavel_pessoa_id ?? a.planta_ou_semente?.responsavel_pessoa_id ?? a.produto_artesanal?.responsavel_pessoa_id ?? null))
            : rowsTodas;
        return rows.map((a) => ({
            tipo: 'atividade', id: a.id, atividade_tipo: a.tipo,
            rotulo: (0, atividadeRotulo_1.rotuloAtividade)(a.tipo, a.subtipo), data: a.data,
        }));
    }
    /**
     * Inline "add a new one" from the alvo dropdown: creates a bare atividade
     * (title only — vira o subtipo; tipo default fabricação) under the species
     * or produto artesanal so a lançamento can attach to it right away.
     */
    static async createAtividadeAlvo(userId, input, 
    /** Lens: pre-authorized grupo context — the new processo belongs to the grupo. */
    grupoId = null) {
        const especieId = input.especie_id || null;
        const produtoArtesanalId = input.produto_artesanal_id || null;
        if (especieId && produtoArtesanalId)
            throw new errorHandler_1.ValidationError('Informe apenas um: especie_id ou produto_artesanal_id');
        if (!especieId && !produtoArtesanalId)
            throw new errorHandler_1.ValidationError('Informe especie_id ou produto_artesanal_id');
        const titulo = (input.titulo ?? '').trim();
        if (!titulo)
            throw new errorHandler_1.ValidationError('Título da atividade não pode ser vazio');
        const tipo = input.tipo && (0, atividadeRotulo_1.isAtividadeTipo)(input.tipo) ? input.tipo : 'producao'; // D60: tipo único (o default antigo 'fabricacao' violava atividade_tipo_check)
        // atividade.subtipo is VARCHAR(30) — the Joi schema enforces this too.
        if (titulo.length > 30)
            throw new errorHandler_1.ValidationError('Título muito longo (máximo 30 caracteres)');
        if (especieId) {
            const especie = await prismaClient_1.prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
            if (!especie)
                throw new errorHandler_1.NotFoundError('Espécie');
        }
        if (produtoArtesanalId) {
            // Mesma partição de addAtividade: sob a lente, produto do grupo.
            const pa = await prismaClient_1.prisma.produtoArtesanal.findUnique({
                where: { id: produtoArtesanalId },
                select: { created_by: true, deleted_at: true, grupo_id: true, responsavel_pessoa_id: true },
            });
            const doLedger = grupoId ? pa?.grupo_id === grupoId : (pa?.created_by === userId && !pa?.grupo_id);
            if (!pa || pa.deleted_at || !doLedger)
                throw new errorHandler_1.NotFoundError('Produto artesanal');
        }
        // D42 (2026-10-14): a fabricação solta de um produto do grupo nasce da dona dele.
        const responsavelId = grupoId && produtoArtesanalId
            ? (await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: produtoArtesanalId }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id ?? null
            : null;
        const row = await prismaClient_1.prisma.atividade.create({
            data: { tipo, subtipo: titulo, especie_id: especieId, produto_artesanal_id: produtoArtesanalId, grupo_id: grupoId, created_by: userId, realizado_por: userId, responsavel_pessoa_id: responsavelId },
            select: { id: true, tipo: true, subtipo: true, data: true },
        });
        return {
            tipo: 'atividade',
            id: row.id,
            atividade_tipo: row.tipo,
            rotulo: (0, atividadeRotulo_1.rotuloAtividade)(row.tipo, row.subtipo),
            data: row.data,
        };
    }
    /**
     * Venda manual: quantidade and valor_unitario come together (or not at
     * all), only on a ganho, and valor must be their product — the row is
     * shown like a platform sale, so the three numbers must agree.
     */
    static parseVenda(tipo, quantidade, valorUnitario, valor) {
        const temQtd = quantidade !== undefined && quantidade !== null && quantidade !== '';
        const temPreco = valorUnitario !== undefined && valorUnitario !== null && valorUnitario !== '';
        if (!temQtd && !temPreco)
            return { quantidade: null, valor_unitario: null };
        if (!temQtd || !temPreco)
            throw new errorHandler_1.ValidationError('Venda precisa de quantidade e preço unitário');
        if (tipo !== 'ganho')
            throw new errorHandler_1.ValidationError('Quantidade e preço só valem para ganho (venda)');
        const qtd = Number(quantidade);
        const preco = Number(valorUnitario);
        if (!Number.isFinite(qtd) || qtd <= 0)
            throw new errorHandler_1.ValidationError('Quantidade deve ser maior que zero');
        if (!Number.isFinite(preco) || preco <= 0)
            throw new errorHandler_1.ValidationError('Preço deve ser maior que zero');
        // Either side may have been typed: the total derived from the unit
        // price, or the unit price (2 decimals) derived from the total.
        const r2 = (n) => Math.round(n * 100) / 100;
        const bateTotal = Math.abs(r2(qtd * preco) - valor) <= 0.01;
        const batePreco = Math.abs(r2(valor / qtd) - preco) <= 0.005;
        if (!bateTotal && !batePreco)
            throw new errorHandler_1.ValidationError('Valor deve ser quantidade × preço unitário');
        return { quantidade: qtd, valor_unitario: preco };
    }
    /** `categoria` continua no payload — derivada do nome da atividade avulsa. */
    static serializeAtividade(row) {
        const { atividade_avulsa, responsavel, ...rest } = row;
        return {
            ...rest,
            valor: Number(row.valor),
            quantidade: row.quantidade == null ? null : Number(row.quantidade),
            valor_unitario: row.valor_unitario == null ? null : Number(row.valor_unitario),
            categoria: atividade_avulsa?.nome ?? null,
            responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(responsavel ?? null),
        };
    }
    /**
     * Categoria do ledger: acha a entidade viva (case-insensitive) do MESMO
     * escopo — pessoal ou o grupo — ou cria uma. O escopo espelha a partição
     * do ledger, então "Feira" pessoal e "Feira" do grupo são entidades
     * distintas.
     */
    static async resolverAvulsa(userId, grupoId, nome, 
    /** 2026-10-14: dono da categoria NOVA; próprio exige que a existente seja minha. */
    opts = {}) {
        const limpo = (nome ?? '').trim();
        if (!limpo)
            throw new errorHandler_1.ValidationError('Nome da atividade não pode ser vazio');
        if (limpo.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
        const existing = await prismaClient_1.prisma.atividadeAvulsa.findFirst({
            where: {
                nome: { equals: limpo, mode: 'insensitive' },
                deleted: false,
                ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }),
            },
            select: { id: true, responsavel_pessoa_id: true },
        });
        if (existing) {
            if (opts.proprio && !this.ehMeu(opts.proprio, existing.responsavel_pessoa_id)) {
                throw new errorHandler_1.ForbiddenError('Já existe uma atividade com esse nome no grupo e ela não é sua — escolha outro nome');
            }
            return existing.id;
        }
        const row = await prismaClient_1.prisma.atividadeAvulsa.create({
            data: { nome: limpo, grupo_id: grupoId, created_by: userId, responsavel_pessoa_id: grupoId ? (opts.responsavelId ?? null) : null },
            select: { id: true },
        });
        return row.id;
    }
    /** Partial update — only the fields present in `input` are touched. */
    static async updateAtividade(userId, atividadeId, input) {
        const perm = await this.assertPodeGerirAtividade(userId, atividadeId);
        const data = {};
        if (input.responsavel_pessoa_id !== undefined) {
            // D42: só lançamento do grupo tem responsável; pessoa do grupo do lançamento.
            // Próprio (2026-10-14): o lançamento continua sendo meu — não dá
            // para passá-lo a outra pessoa nem devolvê-lo ao grupo.
            data.responsavel_pessoa_id = await this.resolverResponsavelProprio(perm.grupo_id, perm.proprio, input.responsavel_pessoa_id, { assumirPropria: false });
        }
        if (input.quantidade !== undefined || input.valor_unitario !== undefined) {
            // Venda fields are validated against the resulting row, so pull
            // whatever the patch doesn't carry from the stored one.
            const atual = await prismaClient_1.prisma.atividadeFinanceira.findUniqueOrThrow({
                where: { id: atividadeId }, select: { tipo: true, valor: true, quantidade: true, valor_unitario: true },
            });
            const tipo = input.tipo !== undefined ? input.tipo : atual.tipo;
            const valor = input.valor !== undefined ? this.parseValor(input.valor) : Number(atual.valor);
            const venda = this.parseVenda(tipo, input.quantidade !== undefined ? input.quantidade : atual.quantidade, input.valor_unitario !== undefined ? input.valor_unitario : atual.valor_unitario, valor);
            data.quantidade = venda.quantidade;
            data.valor_unitario = venda.valor_unitario;
        }
        else if (input.tipo === 'gasto') {
            // A venda turned into a gasto sheds its venda fields.
            data.quantidade = null;
            data.valor_unitario = null;
        }
        if (input.tipo !== undefined) {
            if (input.tipo !== 'gasto' && input.tipo !== 'ganho') {
                throw new errorHandler_1.ValidationError("tipo deve ser 'gasto' ou 'ganho'");
            }
            data.tipo = input.tipo;
        }
        if (input.nome !== undefined) {
            const nome = (input.nome ?? '').trim();
            if (!nome)
                throw new errorHandler_1.ValidationError('Nome da atividade não pode ser vazio');
            if (nome.length > NOME_MAX)
                throw new errorHandler_1.ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
            data.nome = nome;
        }
        if (input.valor !== undefined)
            data.valor = this.parseValor(input.valor);
        if (input.data_atividade !== undefined)
            data.data_atividade = this.parseDate(input.data_atividade);
        if (input.categoria !== undefined) {
            const categoria = (input.categoria ?? '').trim() || null;
            if (categoria && categoria.length > NOME_MAX)
                throw new errorHandler_1.ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
            // Re-aponta o lançamento para outra categoria (find-or-create no
            // MESMO escopo do lançamento). `categoria: null` é ignorado — um
            // lançamento avulso nunca fica sem entidade (invariante do ledger);
            // renomear a categoria inteira é PUT /gastos/atividades-avulsas/:id.
            if (categoria) {
                const alvo = await prismaClient_1.prisma.atividadeFinanceira.findUniqueOrThrow({
                    where: { id: atividadeId },
                    select: { grupo_id: true, created_by: true, especie_id: true, produto_artesanal_id: true, produto_venda_id: true },
                });
                if (!alvo.especie_id && !alvo.produto_artesanal_id && !alvo.produto_venda_id) {
                    data.atividade_avulsa_id = await this.resolverAvulsa(alvo.created_by, alvo.grupo_id, categoria);
                }
            }
        }
        if (input.processo_rotulo !== undefined) {
            const rotulo = (input.processo_rotulo ?? '').trim() || null;
            if (rotulo && rotulo.length > NOME_MAX)
                throw new errorHandler_1.ValidationError(`Rótulo do processo muito longo (máximo ${NOME_MAX} caracteres)`);
            data.processo_rotulo = rotulo;
        }
        if (!Object.keys(data).length)
            throw new errorHandler_1.ValidationError('Informe ao menos um campo para atualizar');
        const antes = await this.linhaHist(atividadeId);
        const row = await prismaClient_1.prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data,
            select: this.atividadeSelect,
        });
        await this.histEdicao(userId, antes, await this.linhaHist(atividadeId));
        return this.serializeAtividade(row);
    }
    /**
     * Mover despesas para outro card (2026-10-23, pedido da operadora): a pessoa
     * marca as despesas de um card (ou todas) e escolhe o card de destino —
     * espécie, produto artesanal, anúncio ou atividade avulsa (categoria, pelo
     * nome: acha ou cria no escopo da lente) — e, opcionalmente, a "categoria"
     * dentro dele: a produção (atividade_id) num card de produto, ou o rótulo
     * (processo_rotulo) numa atividade avulsa.
     *
     * Toda linha movida vira lançamento manual do destino, inclusive o gasto
     * de produção (pendurado numa produção/planta do card de origem): ele perde
     * o vínculo com aquela produção, porque ela é de outro card. Valor, data,
     * fotos, autora e "de quem é" ficam como estavam.
     *
     * Só despesas (tipo gasto), só da lente ativa, tudo ou nada. Lente do
     * grupo: financeiro/gerenciar (o controller confere). Pessoal: só as suas.
     */
    static async moverGastos(userId, input, grupoId = null) {
        const ids = [...new Set((Array.isArray(input.ids) ? input.ids : []).filter((v) => typeof v === 'string' && !!v))];
        if (!ids.length)
            throw new errorHandler_1.ValidationError('Selecione ao menos uma despesa');
        if (ids.length > 500)
            throw new errorHandler_1.ValidationError('Selecione no máximo 500 despesas por vez');
        const especieId = input.destino?.especie_id || null;
        const produtoArtesanalId = input.destino?.produto_artesanal_id || null;
        const produtoVendaId = input.destino?.produto_venda_id || null;
        const categoria = (input.destino?.categoria ?? '').trim() || null;
        if ([especieId, produtoArtesanalId, produtoVendaId, categoria].filter(Boolean).length !== 1) {
            throw new errorHandler_1.ValidationError('Escolha um card de destino');
        }
        if (categoria && categoria.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Categoria muito longa (máximo ${NOME_MAX} caracteres)`);
        // Destino: mesma partição do + gasto (addAtividade).
        if (especieId) {
            const especie = await prismaClient_1.prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
            if (!especie)
                throw new errorHandler_1.NotFoundError('Espécie');
        }
        if (produtoArtesanalId) {
            const pa = await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: produtoArtesanalId }, select: { created_by: true, deleted_at: true, grupo_id: true } });
            const doLedger = grupoId ? pa?.grupo_id === grupoId : (pa?.created_by === userId && !pa?.grupo_id);
            if (!pa || pa.deleted_at || !doLedger)
                throw new errorHandler_1.NotFoundError('Produto artesanal');
        }
        if (produtoVendaId) {
            const pv = await prismaClient_1.prisma.produtoVenda.findUnique({ where: { id: produtoVendaId }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true, excluido_em: true } });
            const daLente = grupoId ? pv?.grupo_vendedor_id === grupoId : (pv?.usuario_vendedor_id === userId && !pv?.grupo_vendedor_id);
            if (!pv || pv.excluido_em || !daLente)
                throw new errorHandler_1.NotFoundError('Anúncio');
        }
        // "Categoria" dentro do destino.
        const atividadeId = input.atividade_id || null;
        if (atividadeId) {
            if (categoria)
                throw new errorHandler_1.ValidationError('Atividade avulsa não tem produção — escolha um rótulo');
            const alvos = await this.listAlvos(userId, { especieId, produtoArtesanalId, produtoVendaId }, grupoId);
            if (!alvos.some((a) => a.id === atividadeId))
                throw new errorHandler_1.ValidationError('A produção escolhida não é do card de destino');
        }
        let rotulo;
        if (input.processo_rotulo !== undefined) {
            rotulo = (input.processo_rotulo ?? '').trim() || null;
            if (rotulo && rotulo.length > NOME_MAX)
                throw new errorHandler_1.ValidationError(`Rótulo do processo muito longo (máximo ${NOME_MAX} caracteres)`);
        }
        // Ligada a uma produção, o rótulo vem dela (o resumo deriva).
        if (atividadeId)
            rotulo = null;
        // Origem: cada linha tem de existir, ser despesa viva e ser da lente.
        const rows = await prismaClient_1.prisma.atividadeFinanceira.findMany({
            where: { id: { in: ids } },
            select: {
                id: true, tipo: true, deleted: true, created_by: true, grupo_id: true,
                especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_avulsa_id: true,
                atividade: { select: { grupo_id: true } },
                planta_ou_semente: { select: { grupo_id: true } },
            },
        });
        if (rows.length !== ids.length)
            throw new errorHandler_1.NotFoundError('Despesa');
        for (const r of rows) {
            if (r.deleted)
                throw new errorHandler_1.NotFoundError('Despesa');
            if (r.tipo !== 'gasto')
                throw new errorHandler_1.ValidationError('Só despesas podem ser movidas — desmarque os ganhos');
            const manual = !!(r.especie_id || r.produto_artesanal_id || r.produto_venda_id || r.atividade_avulsa_id);
            // Manual: a lente é a da própria linha. Produção: a da produção/planta.
            const lente = manual ? (r.grupo_id ?? null) : (r.atividade?.grupo_id ?? r.planta_ou_semente?.grupo_id ?? null);
            if (!manual && !r.atividade && !r.planta_ou_semente)
                throw new errorHandler_1.NotFoundError('Despesa');
            if (lente !== (grupoId ?? null))
                throw new errorHandler_1.NotFoundError('Despesa');
            if (!grupoId && r.created_by !== userId)
                throw new errorHandler_1.NotFoundError('Despesa');
        }
        const avulsaId = categoria ? await this.resolverAvulsa(userId, grupoId, categoria) : null;
        // Histórico: de onde saíram (por card de origem) e para onde foram.
        const antes = (await Promise.all(ids.map((id) => this.linhaHist(id)))).filter((r) => !!r);
        const ledgerRef = grupoId ? { grupoId, usuarioId: null } : { grupoId: null, usuarioId: userId };
        const destinoRef = produtoVendaId ? { tipo: 'anuncio', id: produtoVendaId }
            : produtoArtesanalId ? { tipo: 'produto_artesanal', id: produtoArtesanalId }
                : especieId ? { tipo: 'especie', id: especieId, ...ledgerRef } : { tipo: 'atividade_avulsa', id: avulsaId };
        const res = await prismaClient_1.prisma.atividadeFinanceira.updateMany({
            where: { id: { in: ids } },
            data: {
                especie_id: especieId,
                produto_artesanal_id: produtoArtesanalId,
                produto_venda_id: produtoVendaId,
                atividade_avulsa_id: avulsaId,
                atividade_id: atividadeId,
                planta_ou_semente_id: null,
                grupo_id: grupoId,
                ...(rotulo !== undefined ? { processo_rotulo: rotulo } : {}),
            },
        });
        const nomeDestino = await cardHistoricoService_1.CardHistoricoService.nomeDoCard(destinoRef);
        const porOrigem = new Map();
        for (const r of antes) {
            for (const ref of await cardHistoricoService_1.CardHistoricoService.cardsDoLancamento(r)) {
                const k = `${ref.tipo}:${ref.id}`;
                if (!porOrigem.has(k))
                    porOrigem.set(k, { ref, linhas: [] });
                porOrigem.get(k).linhas.push(r);
            }
        }
        const resumo = (ls) => {
            const total = ls.reduce((t, r) => t + Number(r.valor), 0);
            const nomes = ls.slice(0, 5).map((r) => `“${r.nome}”`).join(', ') + (ls.length > 5 ? '…' : '');
            return `${ls.length} ${ls.length === 1 ? 'despesa' : 'despesas'} (${cardHistoricoService_1.CardHistoricoService.brl(total)}: ${nomes})`;
        };
        for (const { ref, linhas } of porOrigem.values()) {
            if (`${ref.tipo}:${ref.id}` === `${destinoRef.tipo}:${destinoRef.id}`)
                continue;
            await cardHistoricoService_1.CardHistoricoService.registrar(userId, [ref], 'financeiro', 'despesas_movidas', `${resumo(linhas)} movida${linhas.length === 1 ? '' : 's'} para “${nomeDestino}”`);
        }
        const origens = await Promise.all([...porOrigem.values()].map((o) => cardHistoricoService_1.CardHistoricoService.nomeDoCard(o.ref)));
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [destinoRef], 'financeiro', 'despesas_recebidas', `${resumo(antes)} recebida${antes.length === 1 ? '' : 's'} de “${[...new Set(origens)].join('”, “') || 'outro card'}”`);
        return { movidos: res.count };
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
    static async assertPodeGerirAtividade(userId, atividadeId, wantDeleted = false) {
        const existing = await prismaClient_1.prisma.atividadeFinanceira.findUnique({
            where: { id: atividadeId },
            select: {
                created_by: true, deleted: true, grupo_id: true, responsavel_pessoa_id: true,
                especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_avulsa_id: true,
            },
        });
        // Gastos de produção (a antiga tabela `gasto`) dividem a tabela mas não
        // estas rotas — eles têm as próprias (/atividades|plantas/:id/gastos),
        // com a regra de dono do ALVO, não do lançamento.
        // D67: o lançamento no card do anúncio (produto_venda_id) também é manual.
        const ehManual = existing && (existing.especie_id || existing.produto_artesanal_id || existing.produto_venda_id || existing.atividade_avulsa_id);
        if (!existing || existing.deleted !== wantDeleted || !ehManual)
            throw new errorHandler_1.NotFoundError('Atividade');
        if (existing.grupo_id) {
            if (await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, existing.grupo_id, 'financeiro', 'gerenciar')) {
                return { grupo_id: existing.grupo_id, proprio: null };
            }
            // Próprio (2026-10-14): o lançamento que EU fiz, EM MEU NOME, eu
            // edito e apago pela face "Minhas finanças" — enquanto for membro.
            const proprio = await this.recorteProprioDe(userId, existing.grupo_id, existing.created_by, existing.responsavel_pessoa_id);
            if (!proprio)
                throw new errorHandler_1.NotFoundError('Atividade');
            return { grupo_id: existing.grupo_id, proprio };
        }
        else if (existing.created_by !== userId) {
            throw new errorHandler_1.NotFoundError('Atividade');
        }
        return { grupo_id: null, proprio: null };
    }
    /**
     * A porta do próprio num registro do grupo: autor = eu, responsável = uma
     * pessoa vinculada à minha conta, e eu ainda membro. Devolve o recorte
     * (para a edição manter a regra) ou null.
     */
    static async recorteProprioDe(userId, grupoId, createdBy, responsavelId) {
        if (createdBy !== userId || !responsavelId)
            return null;
        if (!(await grupoAuthService_1.GrupoAuthService.canView(userId, grupoId)))
            return null;
        const pessoaIds = await grupoPessoaService_1.GrupoPessoaService.pessoaIdsDoUsuario(grupoId, userId);
        return pessoaIds.includes(responsavelId) ? { pessoaIds } : null;
    }
    /** Link a pre-uploaded imagem to a lançamento (edit-modal "+ foto"). */
    static async addImagemAtividade(userId, atividadeId, imagemId) {
        await this.assertPodeGerirAtividade(userId, atividadeId);
        const imagem = await prismaClient_1.prisma.imagem.findFirst({
            where: { id: imagemId, uploaded_by: userId, deleted: false },
            select: { id: true, imagem_url: true },
        });
        if (!imagem)
            throw new errorHandler_1.NotFoundError('Imagem');
        const jaTem = await prismaClient_1.prisma.atividadeFinanceiraImagem.count({
            where: { atividade_financeira_id: atividadeId, deleted: false },
        });
        const link = await prismaClient_1.prisma.atividadeFinanceiraImagem.create({
            data: {
                atividade_financeira_id: atividadeId,
                imagem_id: imagemId,
                principal: jaTem === 0,
                created_by: userId,
            },
            select: { id: true },
        });
        const rh = await this.linhaHist(atividadeId);
        if (rh)
            await this.histLinha(userId, rh, 'comprovante_anexado', `Foto anexada a ${this.rotuloLinha(rh).replace(/^./, (c) => c.toLowerCase())}`);
        return { id: link.id, url: imagem.imagem_url };
    }
    /** Soft-delete a lançamento's photo link (edit-modal ×). */
    static async removeImagemAtividade(userId, atividadeId, linkId) {
        await this.assertPodeGerirAtividade(userId, atividadeId);
        const result = await prismaClient_1.prisma.atividadeFinanceiraImagem.updateMany({
            where: { id: linkId, atividade_financeira_id: atividadeId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Foto');
        const rh = await this.linhaHist(atividadeId);
        if (rh)
            await this.histLinha(userId, rh, 'comprovante_removido', `Foto removida de ${this.rotuloLinha(rh).replace(/^./, (c) => c.toLowerCase())}`);
    }
    static async restoreAtividade(userId, atividadeId) {
        await this.assertPodeGerirAtividade(userId, atividadeId, true);
        const row = await prismaClient_1.prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data: { deleted: false, deleted_by: null, deleted_at: null },
            select: this.atividadeSelect,
        });
        const rh = await this.linhaHist(atividadeId);
        if (rh)
            await this.histLinha(userId, rh, 'lancamento_recuperado', `${this.rotuloLinha(rh)} recuperado dos excluídos`);
        return this.serializeAtividade(row);
    }
    static async removeAtividade(userId, atividadeId) {
        await this.assertPodeGerirAtividade(userId, atividadeId);
        await prismaClient_1.prisma.atividadeFinanceira.update({
            where: { id: atividadeId },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        const rh = await this.linhaHist(atividadeId);
        if (rh)
            await this.histLinha(userId, rh, 'lancamento_excluido', `${this.rotuloLinha(rh)} excluído`);
    }
    // ── Atividade avulsa (categoria do ledger com vida própria) ─────────────────
    /** Mesma regra coletiva dos lançamentos: pessoal → autor; grupo → financeiro/gerenciar. */
    static async assertPodeGerirAvulsa(userId, avulsaId, opts = {}) {
        const existing = await prismaClient_1.prisma.atividadeAvulsa.findUnique({
            where: { id: avulsaId },
            select: { created_by: true, deleted: true, grupo_id: true, responsavel_pessoa_id: true },
        });
        if (!existing || existing.deleted)
            throw new errorHandler_1.NotFoundError('Atividade');
        if (existing.grupo_id) {
            if (await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, existing.grupo_id, 'financeiro', 'gerenciar'))
                return existing;
            // Próprio (2026-10-14): a categoria que EU criei EM MEU NOME eu
            // renomeio, fotografo e apago. Trocar o dono, não — isso é da gestora.
            if (opts.soGestora || !(await this.recorteProprioDe(userId, existing.grupo_id, existing.created_by, existing.responsavel_pessoa_id))) {
                throw new errorHandler_1.NotFoundError('Atividade');
            }
        }
        else if (existing.created_by !== userId) {
            throw new errorHandler_1.NotFoundError('Atividade');
        }
        return existing;
    }
    static serializeAvulsa(a) {
        return {
            id: a.id, nome: a.nome, grupo_id: a.grupo_id, created_at: a.created_at,
            // D42 (2026-10-14): de quem é a categoria; null = do grupo.
            responsavel_pessoa_id: a.responsavel_pessoa_id ?? null,
            responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(a.responsavel ?? null),
            imagens: a.imagens
                .map((i) => ({ id: i.id, url: i.imagem?.imagem_url ?? '' }))
                .filter((i) => !!i.url),
        };
    }
    /**
     * D42 (2026-10-14): troca "de quem é" a atividade avulsa — pela lente do
     * grupo dono, com `financeiro / gerenciar` (a gestora). O próprio não
     * passa por aqui: quem lança em nome próprio não repassa a categoria.
     */
    static async setResponsavelAvulsa(userId, avulsaId, grupoLenteId, pessoaId) {
        const existing = await this.assertPodeGerirAvulsa(userId, avulsaId, { soGestora: true });
        if (!existing.grupo_id)
            throw new errorHandler_1.ValidationError('Só atividade do grupo tem responsável');
        if (grupoLenteId !== existing.grupo_id)
            throw new errorHandler_1.ForbiddenError('Troque o responsável pela lente do grupo dono da atividade');
        const responsavel = await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(existing.grupo_id, pessoaId);
        const row = await prismaClient_1.prisma.atividadeAvulsa.update({
            where: { id: avulsaId },
            data: { responsavel_pessoa_id: responsavel },
            select: this.avulsaSelect,
        });
        if ((existing.responsavel_pessoa_id ?? null) !== (responsavel ?? null)) {
            await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'atividade_avulsa', id: avulsaId }], 'financeiro', 'dono_trocado', row.responsavel?.nome ? `Dono trocado para ${row.responsavel.nome}` : 'Agora é do grupo (sem dono)');
        }
        return this.serializeAvulsa(row);
    }
    /**
     * "+ atividade econômica": a categoria nasce como entidade na hora, mesmo
     * sem lançamento — antes ela era uma string pendente no cliente até o
     * primeiro gasto/ganho. Idempotente por nome (find-or-create no escopo);
     * fotos pré-enviadas do modal colam direto na entidade.
     */
    static async createAtividadeAvulsa(userId, input, grupoId = null, 
    /** 2026-10-14: membro sem grant financeiro — a categoria nasce dele. */
    proprio = null) {
        if (proprio && !grupoId)
            throw new errorHandler_1.ValidationError('O recorte próprio só existe na lente do grupo');
        // D42: de quem é a categoria (só com lente; próprio = a própria pessoa).
        // Se a categoria já existe, o dono dela fica como está — trocar é PUT …/responsavel.
        const responsavelId = await this.resolverResponsavelProprio(grupoId, proprio, input.responsavel_pessoa_id);
        const jaExistia = await prismaClient_1.prisma.atividadeAvulsa.findFirst({
            where: { nome: { equals: (input.nome ?? '').trim(), mode: 'insensitive' }, deleted: false, ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }) },
            select: { id: true },
        });
        const avulsaId = await this.resolverAvulsa(userId, grupoId, input.nome, { responsavelId, proprio });
        if (!jaExistia)
            await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'atividade_avulsa', id: avulsaId }], 'financeiro', 'card_criado', `Atividade “${(input.nome ?? '').trim()}” criada`);
        const imagemIds = [...new Set((input.imagem_ids ?? []).filter((v) => typeof v === 'string'))];
        if (imagemIds.length) {
            const proprias = await prismaClient_1.prisma.imagem.findMany({
                where: { id: { in: imagemIds }, uploaded_by: userId, deleted: false },
                select: { id: true },
            });
            const validas = new Set(proprias.map((i) => i.id));
            const jaTem = await prismaClient_1.prisma.atividadeAvulsaImagem.count({
                where: { atividade_avulsa_id: avulsaId, deleted: false },
            });
            let primeira = jaTem === 0;
            for (const id of imagemIds) {
                if (!validas.has(id))
                    continue;
                await prismaClient_1.prisma.atividadeAvulsaImagem.create({
                    data: { atividade_avulsa_id: avulsaId, imagem_id: id, principal: primeira, created_by: userId },
                });
                primeira = false;
            }
        }
        const row = await prismaClient_1.prisma.atividadeAvulsa.findUniqueOrThrow({ where: { id: avulsaId }, select: this.avulsaSelect });
        return this.serializeAvulsa(row);
    }
    /** Cola uma imagem pré-enviada na categoria (modal de editar atividade). */
    static async addImagemAvulsa(userId, avulsaId, imagemId) {
        await this.assertPodeGerirAvulsa(userId, avulsaId);
        const imagem = await prismaClient_1.prisma.imagem.findFirst({
            where: { id: imagemId, uploaded_by: userId, deleted: false },
            select: { id: true, imagem_url: true },
        });
        if (!imagem)
            throw new errorHandler_1.NotFoundError('Imagem');
        const jaTem = await prismaClient_1.prisma.atividadeAvulsaImagem.count({
            where: { atividade_avulsa_id: avulsaId, deleted: false },
        });
        const link = await prismaClient_1.prisma.atividadeAvulsaImagem.create({
            data: { atividade_avulsa_id: avulsaId, imagem_id: imagemId, principal: jaTem === 0, created_by: userId },
            select: { id: true },
        });
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'atividade_avulsa', id: avulsaId }], 'financeiro', 'foto_adicionada', 'Foto adicionada');
        return { id: link.id, url: imagem.imagem_url };
    }
    /** Solta uma foto da categoria (soft delete do vínculo). */
    static async removeImagemAvulsa(userId, avulsaId, linkId) {
        await this.assertPodeGerirAvulsa(userId, avulsaId);
        const result = await prismaClient_1.prisma.atividadeAvulsaImagem.updateMany({
            where: { id: linkId, atividade_avulsa_id: avulsaId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0)
            throw new errorHandler_1.NotFoundError('Foto');
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'atividade_avulsa', id: avulsaId }], 'financeiro', 'foto_removida', 'Foto removida');
    }
    /** Renomeia a categoria num UPDATE só — os lançamentos apontam por id. */
    static async renameAtividadeAvulsa(userId, avulsaId, nome) {
        const existing = await this.assertPodeGerirAvulsa(userId, avulsaId);
        const limpo = (nome ?? '').trim();
        if (!limpo)
            throw new errorHandler_1.ValidationError('Nome da atividade não pode ser vazio');
        if (limpo.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Nome muito longo (máximo ${NOME_MAX} caracteres)`);
        // Conflito com outra categoria viva do mesmo escopo (o índice único
        // parcial no SQL pega a corrida; aqui o erro sai legível).
        const conflito = await prismaClient_1.prisma.atividadeAvulsa.findFirst({
            where: {
                id: { not: avulsaId },
                nome: { equals: limpo, mode: 'insensitive' },
                deleted: false,
                ...(existing.grupo_id ? { grupo_id: existing.grupo_id } : { created_by: existing.created_by, grupo_id: null }),
            },
            select: { id: true },
        });
        if (conflito)
            throw new errorHandler_1.ValidationError('Já existe uma atividade com esse nome');
        const antigo = await prismaClient_1.prisma.atividadeAvulsa.findUnique({ where: { id: avulsaId }, select: { nome: true } });
        const row = await prismaClient_1.prisma.atividadeAvulsa.update({
            where: { id: avulsaId },
            data: { nome: limpo },
            select: this.avulsaSelect,
        });
        if (antigo && antigo.nome !== limpo) {
            await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'atividade_avulsa', id: avulsaId }], 'financeiro', 'renomeado', `Renomeada: “${antigo.nome}” → “${limpo}”`);
        }
        return this.serializeAvulsa(row);
    }
    /**
     * Exclui a categoria E move os lançamentos dela para os excluídos (soft
     * delete em ambos) — o mesmo contrato que o front prometia ao apagar uma
     * categoria lançamento a lançamento.
     */
    static async removeAtividadeAvulsa(userId, avulsaId) {
        await this.assertPodeGerirAvulsa(userId, avulsaId);
        const agora = new Date();
        const n = await prismaClient_1.prisma.atividadeFinanceira.count({ where: { atividade_avulsa_id: avulsaId, deleted: false } });
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'atividade_avulsa', id: avulsaId }], 'financeiro', 'card_excluido', `Atividade excluída${n ? ` (${n} ${n === 1 ? 'lançamento foi' : 'lançamentos foram'} para os excluídos)` : ''}`);
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.atividadeFinanceira.updateMany({
                where: { atividade_avulsa_id: avulsaId, deleted: false },
                data: { deleted: true, deleted_by: userId, deleted_at: agora },
            }),
            prismaClient_1.prisma.atividadeAvulsa.update({
                where: { id: avulsaId },
                data: { deleted: true, deleted_by: userId, deleted_at: agora },
            }),
        ]);
    }
    static serializeTrabalho(r) {
        const { hora_inicio_min, hora_fim_min, ...rest } = r;
        return {
            ...rest,
            horas: Number(r.horas),
            hora_inicio: GastoService.fmtHorario(hora_inicio_min ?? null),
            hora_fim: GastoService.fmtHorario(hora_fim_min ?? null),
            atividade: r.atividade ? { ...r.atividade, rotulo: (0, atividadeRotulo_1.rotuloAtividade)(r.atividade.tipo, r.atividade.subtipo) } : null,
        };
    }
    // ── Início e fim (2026-10-23) ──────────────────────────────────────────────
    // "HH:MM" na API, minutos desde a meia-noite no banco (sem fuso). Os dois
    // andam juntos; com eles, horas = (fim − início) ÷ 60 e o gráfico semanal
    // desenha a barra. Fim "00:00" (ou "24:00") = meia-noite do fim do dia.
    static fmtHorario(min) {
        if (min == null)
            return null;
        return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    }
    static parseHorario(v, campo) {
        if (v === undefined || v === null || v === '')
            return null;
        const m = typeof v === 'string' ? v.trim().match(/^(\d{1,2}):(\d{2})$/) : null;
        if (!m)
            throw new errorHandler_1.ValidationError(`${campo} deve estar no formato HH:MM`);
        const h = Number(m[1]);
        const mi = Number(m[2]);
        if (h > 24 || mi > 59 || (h === 24 && mi > 0))
            throw new errorHandler_1.ValidationError(`${campo} inválido`);
        return h * 60 + mi;
    }
    /** null = sem horário (só a duração); senão início/fim em minutos. */
    static parseIntervalo(inicio, fim) {
        const ini = this.parseHorario(inicio, 'Início');
        let f = this.parseHorario(fim, 'Fim');
        if (ini == null && f == null)
            return null;
        if (ini == null || f == null)
            throw new errorHandler_1.ValidationError('Informe o início e o fim (ou só a duração)');
        if (ini === 1440)
            throw new errorHandler_1.ValidationError('Início inválido');
        if (f === 0)
            f = 1440;
        if (f <= ini)
            throw new errorHandler_1.ValidationError('O fim deve ser depois do início');
        return { ini, fim: f };
    }
    /**
     * Alvo das horas: com atividade_id, espécie/produto vêm DA atividade (e a
     * lente tem de bater — produção de grupo só conta no ledger do grupo);
     * sem, exatamente um de especie_id/produto_artesanal_id.
     */
    static async resolveHorasAlvo(userId, input, grupoId) {
        const atividadeId = input.atividade_id || null;
        let especieId = input.especie_id || null;
        let produtoArtesanalId = input.produto_artesanal_id || null;
        const produtoVendaId = input.produto_venda_id || null;
        // 2026-10-23: o ANÚNCIO como alvo — o card de Finanças é o anúncio (D67).
        // Na lente, o anúncio tem de ser do grupo da lente (o controller já
        // conferiu que a pessoa é membro); fora dela, só quem publicou.
        if (produtoVendaId) {
            if (especieId || produtoArtesanalId)
                throw new errorHandler_1.ValidationError('Informe um alvo só: produto_venda_id, especie_id ou produto_artesanal_id');
            const pv = await prismaClient_1.prisma.produtoVenda.findUnique({ where: { id: produtoVendaId }, select: { grupo_vendedor_id: true, usuario_vendedor_id: true, excluido_em: true } });
            if (!pv || pv.excluido_em)
                throw new errorHandler_1.NotFoundError('Anúncio');
            if ((pv.grupo_vendedor_id ?? null) !== (grupoId ?? null)) {
                throw new errorHandler_1.ValidationError(pv.grupo_vendedor_id ? 'Este anúncio é do grupo — registre as horas na lente do grupo' : 'Este anúncio é pessoal — registre as horas fora da lente do grupo');
            }
            if (!grupoId && pv.usuario_vendedor_id !== userId)
                throw new errorHandler_1.ForbiddenError('Só quem publicou o anúncio registra horas nele');
            if (atividadeId) {
                // Vínculo opcional com a produção: só confere lente e acesso; o
                // registro continua pendurado no anúncio (a linha do card).
                await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'atividade', atividadeId);
                const a = await prismaClient_1.prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true, deleted: true } });
                if (!a || a.deleted)
                    throw new errorHandler_1.NotFoundError('Atividade');
                if ((a.grupo_id ?? null) !== (grupoId ?? null))
                    throw new errorHandler_1.ValidationError('A produção escolhida não é desta lente');
            }
            return { atividadeId, especieId: null, produtoArtesanalId: null, produtoVendaId };
        }
        if (atividadeId) {
            await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
            const a = await prismaClient_1.prisma.atividade.findUnique({
                where: { id: atividadeId },
                select: { especie_id: true, produto_artesanal_id: true, grupo_id: true, deleted: true },
            });
            if (!a || a.deleted)
                throw new errorHandler_1.NotFoundError('Atividade');
            if ((a.grupo_id ?? null) !== (grupoId ?? null)) {
                throw new errorHandler_1.ValidationError(a.grupo_id ? 'Esta atividade é do grupo — registre as horas na lente do grupo' : 'Esta atividade é pessoal — registre as horas fora da lente do grupo');
            }
            especieId = a.especie_id ?? null;
            produtoArtesanalId = especieId ? null : (a.produto_artesanal_id ?? null);
        }
        else if (!!especieId === !!produtoArtesanalId) {
            throw new errorHandler_1.ValidationError('Informe exatamente um alvo: especie_id ou produto_artesanal_id (ou uma atividade)');
        }
        if (especieId) {
            const especie = await prismaClient_1.prisma.especie.findUnique({ where: { id: especieId }, select: { id: true } });
            if (!especie)
                throw new errorHandler_1.NotFoundError('Espécie');
        }
        if (produtoArtesanalId && !atividadeId) {
            // (Com atividade, o produto vem dela — já conferida na lente acima.)
            // Mesma partição dos lançamentos: sob a lente o produto é DO GRUPO
            // (qualquer membro registra as SUAS horas nele); fora dela, só o
            // próprio produto pessoal. (Antes de produto_artesanal.grupo_id
            // existir, a lente recusava todo produto artesanal.)
            const pa = await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id: produtoArtesanalId }, select: { created_by: true, deleted_at: true, grupo_id: true } });
            const doLedger = grupoId ? pa?.grupo_id === grupoId : (pa?.created_by === userId && !pa?.grupo_id);
            if (!pa || pa.deleted_at || !doLedger)
                throw new errorHandler_1.NotFoundError('Produto artesanal');
        }
        return { atividadeId, especieId, produtoArtesanalId, produtoVendaId: null };
    }
    static parseHoras(v) {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n) || n <= 0)
            throw new errorHandler_1.ValidationError('Horas deve ser maior que zero');
        if (n >= 1e6)
            throw new errorHandler_1.ValidationError('Horas muito alto');
        return Math.round(n * 100) / 100;
    }
    static parseNota(v) {
        const nota = typeof v === 'string' ? v.trim() : '';
        if (nota.length > NOME_MAX)
            throw new errorHandler_1.ValidationError(`Nota muito longa (máximo ${NOME_MAX} caracteres)`);
        return nota || null;
    }
    static async addHoras(userId, input, 
    /** Lens: grupo da lente — a pessoa é membro (controller). */
    grupoId = null) {
        // 2026-10-23: a lente do grupo registra horas — são as horas DA PESSOA
        // (created_by) no anúncio/produção do grupo; a face "Minhas finanças"
        // deriva o R$/h do quinhão dela. (Até aqui, D42: só na lente pessoal.)
        // Com início e fim, a duração sai deles (o que vier em `horas` é ignorado).
        const intervalo = this.parseIntervalo(input.hora_inicio, input.hora_fim);
        const horas = intervalo ? Math.round(((intervalo.fim - intervalo.ini) / 60) * 100) / 100 : this.parseHoras(input.horas);
        const { atividadeId, especieId, produtoArtesanalId, produtoVendaId } = await this.resolveHorasAlvo(userId, input, grupoId);
        const row = await prismaClient_1.prisma.trabalhoRegistro.create({
            data: {
                horas, nota: this.parseNota(input.nota), data_trabalho: this.parseDate(input.data_trabalho),
                hora_inicio_min: intervalo?.ini ?? null, hora_fim_min: intervalo?.fim ?? null,
                especie_id: especieId, produto_artesanal_id: produtoArtesanalId, produto_venda_id: produtoVendaId, atividade_id: atividadeId,
                grupo_id: grupoId, created_by: userId,
            },
            select: this.trabalhoSelect,
        });
        const hh = await prismaClient_1.prisma.trabalhoRegistro.findUnique({ where: { id: row.id }, select: this.horasHistSelect });
        if (hh)
            await cardHistoricoService_1.CardHistoricoService.registrar(userId, await this.cardsDasHoras(hh), 'financeiro', 'horas_registradas', `Horas trabalhadas registradas: ${this.descHoras(hh)}`);
        return this.serializeTrabalho(row);
    }
    /** Same collective rule as lançamentos: pessoal → autor; grupo → financeiro/gerenciar. */
    static async assertPodeGerirHoras(userId, registroId) {
        const existing = await prismaClient_1.prisma.trabalhoRegistro.findUnique({ where: { id: registroId }, select: { created_by: true, grupo_id: true } });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Registro de horas');
        // As horas são da pessoa: quem registrou sempre edita/apaga as suas
        // (2026-10-23, também na lente); no grupo, quem gere o financeiro também.
        if (existing.created_by === userId)
            return;
        if (existing.grupo_id) {
            if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, existing.grupo_id, 'financeiro', 'gerenciar')))
                throw new errorHandler_1.NotFoundError('Registro de horas');
        }
        else {
            throw new errorHandler_1.NotFoundError('Registro de horas');
        }
    }
    static async updateHoras(userId, registroId, input) {
        await this.assertPodeGerirHoras(userId, registroId);
        const data = {};
        if (input.horas !== undefined)
            data.horas = this.parseHoras(input.horas);
        if (input.hora_inicio !== undefined || input.hora_fim !== undefined) {
            // Os dois juntos: ambos vazios tiram o horário (fica a duração).
            const intervalo = this.parseIntervalo(input.hora_inicio ?? null, input.hora_fim ?? null);
            data.hora_inicio_min = intervalo?.ini ?? null;
            data.hora_fim_min = intervalo?.fim ?? null;
            if (intervalo)
                data.horas = Math.round(((intervalo.fim - intervalo.ini) / 60) * 100) / 100;
        }
        if (input.nota !== undefined)
            data.nota = this.parseNota(input.nota);
        if (input.data_trabalho !== undefined)
            data.data_trabalho = this.parseDate(input.data_trabalho);
        if (input.atividade_id !== undefined) {
            // null desvincula (espécie/produto ficam como estão); string
            // re-vincula e re-deriva o alvo a partir da atividade.
            if (input.atividade_id) {
                const existing = await prismaClient_1.prisma.trabalhoRegistro.findUnique({ where: { id: registroId }, select: { grupo_id: true, produto_venda_id: true } });
                const alvo = await this.resolveHorasAlvo(userId, { atividade_id: input.atividade_id, produto_venda_id: existing?.produto_venda_id ?? null }, existing?.grupo_id ?? null);
                data.atividade_id = alvo.atividadeId;
                // Registro de anúncio continua pendurado no anúncio.
                if (!existing?.produto_venda_id) {
                    data.especie_id = alvo.especieId;
                    data.produto_artesanal_id = alvo.produtoArtesanalId;
                }
            }
            else {
                data.atividade_id = null;
            }
        }
        if (!Object.keys(data).length)
            throw new errorHandler_1.ValidationError('Informe ao menos um campo para atualizar');
        const antes = await prismaClient_1.prisma.trabalhoRegistro.findUnique({ where: { id: registroId }, select: this.horasHistSelect });
        const row = await prismaClient_1.prisma.trabalhoRegistro.update({ where: { id: registroId }, data, select: this.trabalhoSelect });
        const depois = await prismaClient_1.prisma.trabalhoRegistro.findUnique({ where: { id: registroId }, select: this.horasHistSelect });
        if (antes && depois && this.descHoras(antes) !== this.descHoras(depois)) {
            await cardHistoricoService_1.CardHistoricoService.registrar(userId, await this.cardsDasHoras(depois), 'financeiro', 'horas_editadas', `Horas editadas: ${this.descHoras(antes)} → ${this.descHoras(depois)}`);
        }
        return this.serializeTrabalho(row);
    }
    /**
     * Gráfico semanal de horas (2026-10-23): as MINHAS horas entre `de` e `ate`
     * (datas YYYY-MM-DD, até 62 dias), na mesma partição do resumo. Cada uma
     * vem com o dia efetivo (data_trabalho, senão o dia do registro), o horário
     * (quando há) e o nome do card. Opcional: só um card.
     */
    static async horasPeriodo(userId, opts, grupoId = null) {
        const dia = /^\d{4}-\d{2}-\d{2}$/;
        if (!dia.test(opts.de) || !dia.test(opts.ate))
            throw new errorHandler_1.ValidationError('Informe de e ate no formato YYYY-MM-DD');
        const de = new Date(`${opts.de}T00:00:00.000Z`);
        const ate = new Date(`${opts.ate}T00:00:00.000Z`);
        if (Number.isNaN(de.getTime()) || Number.isNaN(ate.getTime()) || ate < de)
            throw new errorHandler_1.ValidationError('Período inválido');
        if ((ate.getTime() - de.getTime()) / 86400000 > 62)
            throw new errorHandler_1.ValidationError('Período muito longo (máximo 62 dias)');
        const ateFim = new Date(ate.getTime() + 86400000);
        const alvo = opts.produtoVendaId ? { produto_venda_id: opts.produtoVendaId }
            : opts.produtoArtesanalId ? { produto_artesanal_id: opts.produtoArtesanalId }
                : opts.especieId ? { especie_id: opts.especieId } : {};
        const rows = await prismaClient_1.prisma.trabalhoRegistro.findMany({
            where: {
                ...(grupoId ? { grupo_id: grupoId, created_by: userId } : { created_by: userId, grupo_id: null }),
                ...alvo,
                OR: [
                    { data_trabalho: { gte: de, lt: ateFim } },
                    // Sem data: o dia do registro (folga de um dia para o fuso; o corte fino é abaixo).
                    { data_trabalho: null, created_at: { gte: new Date(de.getTime() - 86400000), lt: new Date(ateFim.getTime() + 86400000) } },
                ],
            },
            orderBy: [{ data_trabalho: 'asc' }, { hora_inicio_min: 'asc' }, { created_at: 'asc' }],
            select: {
                id: true, horas: true, nota: true, data_trabalho: true, created_at: true, hora_inicio_min: true, hora_fim_min: true,
                especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_id: true,
                especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
                produto_venda: { select: { titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } } } },
                atividade: { select: { tipo: true, subtipo: true } },
            },
        });
        // Dia efetivo no fuso de Brasília (o app é brasileiro; o created_at é UTC).
        const diaLocal = (d) => new Date(d.getTime() - 3 * 3600000).toISOString().slice(0, 10);
        return rows
            .map((h) => ({
            id: h.id,
            horas: Number(h.horas),
            nota: h.nota,
            dia: h.data_trabalho ? h.data_trabalho.toISOString().slice(0, 10) : diaLocal(h.created_at),
            hora_inicio: this.fmtHorario(h.hora_inicio_min),
            hora_fim: this.fmtHorario(h.hora_fim_min),
            // 2026-10-27: o botão "editar" na lista do gráfico abre o mesmo
            // formulário de Finanças — ele precisa do alvo e da data.
            data_trabalho: h.data_trabalho ? h.data_trabalho.toISOString().slice(0, 10) : null,
            especie_id: h.especie_id, produto_artesanal_id: h.produto_artesanal_id,
            produto_venda_id: h.produto_venda_id, atividade_id: h.atividade_id,
            // 2026-10-24: qual card (o gráfico destaca as horas de um card só).
            card_chave: h.produto_venda_id ? `pv:${h.produto_venda_id}`
                : h.produto_artesanal_id ? `pa:${h.produto_artesanal_id}`
                    : h.especie_id ? `esp:${h.especie_id}`
                        : h.atividade_id ? `atv:${h.atividade_id}` : 'sem',
            card: h.produto_venda?.titulos[0]?.titulo
                ?? h.produto_artesanal?.produto_nomes[0]?.nome
                ?? h.especie?.nomes_populares[0]?.nome_popular ?? h.especie?.nome_cientifico
                ?? (h.atividade ? (0, atividadeRotulo_1.rotuloAtividade)(h.atividade.tipo, h.atividade.subtipo) : 'Sem card'),
        }))
            .filter((h) => h.dia >= opts.de && h.dia <= opts.ate);
    }
    /** Apaga de vez — horas não são dinheiro, não passam pelos "excluídos". */
    static async removeHoras(userId, registroId) {
        await this.assertPodeGerirHoras(userId, registroId);
        const antes = await prismaClient_1.prisma.trabalhoRegistro.findUnique({ where: { id: registroId }, select: this.horasHistSelect });
        await prismaClient_1.prisma.trabalhoRegistro.delete({ where: { id: registroId } });
        if (antes)
            await cardHistoricoService_1.CardHistoricoService.registrar(userId, await this.cardsDasHoras(antes), 'financeiro', 'horas_apagadas', `Registro de horas apagado: ${this.descHoras(antes)}`);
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
    static async resumo(userId, opts = {}, grupoId = null, 
    /** 2026-10-14: membro sem grant financeiro — o resumo vira "só o que é meu". */
    proprio = null) {
        // ── Filtro "de quem é" (2026-10-14) ──────────────────────────────────
        // `dono`: 'eu' (as pessoas vinculadas à minha conta — a face "Minhas
        // finanças" da lente), 'grupo' (só o que não tem responsável) ou o id
        // de uma pessoa do grupo. Só faz sentido sob a lente; fora dela é
        // ignorado. Próprio força 'eu' — o membro sem grant nunca vê o resto.
        // O recorte é por ITEM: cada gasto, venda e lançamento tem um dono
        // (o próprio responsável ou, sem ele, o da planta / produto /
        // atividade em que pendura); a linha fica quando tem item do dono ou
        // quando a própria produção (plantação / produto / atividade avulsa)
        // é dele — mesmo zerada, para o "+ gasto" ter onde apertar. Os
        // totais são recalculados só com o que passou.
        const donoParam = grupoId ? (proprio ? 'eu' : (opts.dono ?? null)) : null;
        let donoFiltro = { modo: 'nenhum' };
        if (donoParam === 'grupo')
            donoFiltro = { modo: 'grupo' };
        else if (donoParam === 'eu')
            donoFiltro = { modo: 'pessoas', ids: new Set(proprio?.pessoaIds ?? await grupoPessoaService_1.GrupoPessoaService.pessoaIdsDoUsuario(grupoId, userId)) };
        else if (donoParam) {
            await grupoPessoaService_1.GrupoPessoaService.assertPessoaDoGrupo(grupoId, donoParam);
            donoFiltro = { modo: 'pessoas', ids: new Set([donoParam]) };
        }
        const filtrando = donoFiltro.modo !== 'nenhum';
        const passaDono = (dono) => {
            if (donoFiltro.modo === 'nenhum')
                return true;
            if (donoFiltro.modo === 'grupo')
                return !dono;
            return !!dono && donoFiltro.ids.has(dono.id);
        };
        // Vendas: o anúncio sem responsável conta para quem publicou — a mesma
        // regra de resumoMinhaParte, para as duas faces concordarem.
        const passaDonoVenda = (dono, vendedorId) => passaDono(dono) || (donoParam === 'eu' && !dono && vendedorId === userId);
        // ── D67 (2026-10-16): o card padrão é o ANÚNCIO ─────────────────────
        // Todo anúncio da lente vira linha; a produção vinculada a ele (pela
        // proveniência) entra nessa linha — e, por tabela, a planta / o produto
        // artesanal / a espécie que essa produção representa. Só o que não tem
        // anúncio nenhum fica em linha própria (produto artesanal solto) ou
        // numa linha de espécie sem semente (dado antigo sem anúncio).
        const anunciosLente = await prismaClient_1.prisma.produtoVenda.findMany({
            where: {
                excluido_em: null,
                ...(grupoId ? { grupo_vendedor_id: grupoId } : { usuario_vendedor_id: userId, grupo_vendedor_id: null }),
            },
            orderBy: { created_at: 'asc' },
            select: {
                id: true, usuario_vendedor_id: true, do_grupo: true,
                titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                // Etiquetas (2026-10-26): a linha do anúncio leva as dela; Finanças soma por etiqueta.
                tags: { select: { tag: { select: { id: true, nome: true } } } },
                atividades: {
                    orderBy: { vinculado_em: 'asc' },
                    select: { atividade: { select: { id: true, deleted: true, planta_ou_semente_id: true, produto_artesanal_id: true, especie_id: true } } },
                },
            },
        });
        const anuncioPorId = new Map();
        const anuncioPorAtividade = new Map();
        const anuncioPorPlanta = new Map();
        const anuncioPorPa = new Map();
        const anuncioPorEspecie = new Map();
        // Todos os anúncios atrás de cada produto / espécie (etiquetas, 2026-10-26).
        const anunciosPorPa = new Map();
        const anunciosPorEspecie = new Map();
        // Anúncio antigo sem responsável gravado: é de quem publicou, não "do
        // grupo" (2026-10-20) — a mesma regra do repasse e de resumoMinhaParte.
        // Anúncio DO GRUPO (do_grupo) é a exceção: sem dona e sem vendedor.
        const donaPorPublicador = grupoId
            ? await grupoPessoaService_1.GrupoPessoaService.embedsPorUsuario(grupoId, anunciosLente.filter((pv) => !pv.responsavel && !pv.do_grupo).map((pv) => pv.usuario_vendedor_id))
            : new Map();
        for (const pv of anunciosLente) {
            const responsavel = pv.do_grupo ? null
                : (0, responsavelEmbed_1.toResponsavelEmbed)(pv.responsavel) ?? (pv.usuario_vendedor_id ? donaPorPublicador.get(pv.usuario_vendedor_id) ?? null : null);
            const ref = {
                id: pv.id, titulo: pv.titulos[0]?.titulo ?? 'Produto do mercado', responsavel, vendedor_id: pv.do_grupo ? null : pv.usuario_vendedor_id, do_grupo: pv.do_grupo,
                tags: pv.tags.map((t) => ({ id: t.tag.id, nome: t.tag.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
            };
            anuncioPorId.set(pv.id, ref);
            for (const { atividade: a } of pv.atividades) {
                if (a.deleted)
                    continue;
                if (!anuncioPorAtividade.has(a.id))
                    anuncioPorAtividade.set(a.id, ref);
                if (a.planta_ou_semente_id && !anuncioPorPlanta.has(a.planta_ou_semente_id))
                    anuncioPorPlanta.set(a.planta_ou_semente_id, ref);
                if (a.produto_artesanal_id && !anuncioPorPa.has(a.produto_artesanal_id))
                    anuncioPorPa.set(a.produto_artesanal_id, ref);
                if (a.especie_id && !anuncioPorEspecie.has(a.especie_id))
                    anuncioPorEspecie.set(a.especie_id, ref);
                if (a.produto_artesanal_id) {
                    const l = anunciosPorPa.get(a.produto_artesanal_id) ?? [];
                    if (!l.includes(ref))
                        l.push(ref);
                    anunciosPorPa.set(a.produto_artesanal_id, l);
                }
                if (a.especie_id) {
                    const l = anunciosPorEspecie.get(a.especie_id) ?? [];
                    if (!l.includes(ref))
                        l.push(ref);
                    anunciosPorEspecie.set(a.especie_id, l);
                }
            }
        }
        /** O anúncio de um item, do vínculo mais direto ao mais largo: a própria
         *  produção → a planta dela → o produto artesanal → a espécie. */
        const anuncioDe = (x) => (x.atividade_id ? anuncioPorAtividade.get(x.atividade_id) : undefined)
            ?? (x.planta_id ? anuncioPorPlanta.get(x.planta_id) : undefined)
            ?? (x.pa_id ? anuncioPorPa.get(x.pa_id) : undefined)
            ?? (x.especie_id ? anuncioPorEspecie.get(x.especie_id) : undefined)
            ?? null;
        // Gastos de produção — a forma "antiga tabela gasto" do ledger unificado.
        const rows = await prismaClient_1.prisma.atividadeFinanceira.findMany({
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
                creator: { select: userProfileSelect_1.userProfileSelect },
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                // Comprovante do gasto (2026-10-13): a tela marca quem não tem.
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                    select: { id: true, imagem: { select: { imagem_url: true } } },
                },
                // Dono herdado (filtro "de quem é"): a planta / o produto em
                // que o gasto pendura, quando o gasto não tem responsável próprio.
                atividade: { select: { tipo: true, subtipo: true, especie_id: true, planta_ou_semente_id: true, data: true, descricao: true, produto_artesanal_id: true, responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect }, produto_artesanal: { select: { responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect }, produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } }, planta_ou_semente: { select: { responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect } } }, especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } } } },
                planta_ou_semente: {
                    select: {
                        especie_id: true,
                        responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                        especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                        planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
            },
        });
        // Recorte de período, inclusivo nas duas pontas, em DIAS do calendário
        // do Brasil (utils/diaBrasilia.ts, 2026-10-27). A data efetiva de um
        // gasto é a data_gasto (dia de calendário) quando existe, senão o
        // instante do registro (dia no relógio do Brasil) — gasto sem data
        // ainda cai num período por quando foi lançado.
        const janela = (0, diaBrasilia_1.janelaDeDias)(opts.from, opts.to);
        const inRange = (g) => g.data_gasto ? janela.contemCalendario(g.data_gasto) : janela.contemInstante(g.created_at);
        const round = (n) => Math.round(n * 1e4) / 1e4;
        const SEM_ESPECIE = '__sem_especie__';
        const porEspecie = new Map();
        const ensureEsp = (key, especieId, nome, popular, produtoArtesanalId = null, produtoRowId = null) => {
            let e = porEspecie.get(key);
            if (!e) {
                e = {
                    especie_id: especieId, especie_nome: nome, especie_nome_popular: popular,
                    produto_artesanal_id: produtoArtesanalId,
                    produto_row_id: produtoRowId,
                    tags: [], tags_proprias: [], anuncio_ids: [],
                    total: 0, count: 0, processos: new Map(), earned: 0, vendas: new Map(),
                    atividades: [], horas: 0, registros_horas: [], responsaveis: new Map(), plantas: [], atividades_producao: [],
                };
                porEspecie.set(key, e);
            }
            else {
                // Backfill names if an earlier (gastos-only or sales-only) pass left them null.
                if (!e.especie_nome && nome)
                    e.especie_nome = nome;
                if (!e.especie_nome_popular && popular)
                    e.especie_nome_popular = popular;
            }
            return e;
        };
        const addResponsavel = (e, r) => {
            if (e && r && !r.removida && !e.responsaveis.has(r.id))
                e.responsaveis.set(r.id, r);
        };
        /** Linha do anúncio (D67): título no lugar do nome popular, `produto_row_id` = o anúncio. */
        const ensureAnuncio = (an) => {
            const e = ensureEsp(`pv:${an.id}`, null, null, an.titulo, null, an.id);
            addResponsavel(e, an.responsavel);
            e.tags = an.tags;
            e.tags_proprias = an.tags;
            e.anuncio_ids = [an.id];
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
        const plantasProducao = await prismaClient_1.prisma.plantaOuSemente.findMany({
            where: {
                deleted_at: null,
                ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }),
            },
            orderBy: { created_at: 'asc' },
            select: {
                id: true,
                especie_id: true,
                especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
            },
        });
        // D67: os anúncios da lente semeiam as linhas — o card padrão, mesmo
        // zerado (o "+ gasto" tem onde apertar). Filtro de dono: a dona do
        // anúncio (ou quem publicou, na face "minhas").
        const plantasSemAnuncio = new Map();
        const atividadesSemAnuncio = new Map();
        for (const ref of anuncioPorId.values()) {
            if (!passaDonoVenda(ref.responsavel, ref.vendedor_id))
                continue;
            ensureAnuncio(ref);
        }
        for (const pl of plantasProducao) {
            if (!pl.especie_id)
                continue;
            const resp = (0, responsavelEmbed_1.toResponsavelEmbed)(pl.responsavel);
            // Filtro de dono: a plantação de outra pessoa não semeia a linha
            // (ela ainda aparece se tiver item do dono filtrado).
            if (!passaDono(resp))
                continue;
            // D67: a planta não semeia linha própria — entra no card do anúncio
            // que ela abastece (pela proveniência). Sem anúncio, fica guardada
            // para a linha de espécie que algum item dela ainda criar (dado
            // antigo): o "trocar dono" continua sabendo as plantas da linha.
            const an = anuncioDe({ planta_id: pl.id, especie_id: pl.especie_id });
            const plantaRef = { id: pl.id, nome: pl.planta_nomes[0]?.nome ?? null, responsavel: resp };
            if (!an) {
                const lista = plantasSemAnuncio.get(pl.especie_id) ?? [];
                lista.push(plantaRef);
                plantasSemAnuncio.set(pl.especie_id, lista);
                continue;
            }
            const e = ensureAnuncio(an);
            addResponsavel(e, resp);
            e.plantas.push(plantaRef);
        }
        // As produções (atividades) da lente também semeiam a linha e levam
        // a dona — a fabricação solta ou a atividade criada pelo "vincular a"
        // do + gasto não tem planta, e sem isto a linha ficava sem dono e
        // sem a quem atribuir.
        const atividadesProducao = await prismaClient_1.prisma.atividade.findMany({
            where: {
                deleted: false,
                OR: [{ especie_id: { not: null } }, { produto_artesanal_id: { not: null } }],
                ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }),
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: {
                id: true, tipo: true, subtipo: true, data: true, especie_id: true, produto_artesanal_id: true, planta_ou_semente_id: true,
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
            },
        });
        for (const at of atividadesProducao) {
            const resp = (0, responsavelEmbed_1.toResponsavelEmbed)(at.responsavel);
            if (!passaDono(resp))
                continue;
            // D67: a produção entra no card do anúncio dela; sem anúncio, só o
            // produto artesanal solto tem card (a espécie não semeia mais).
            const an = anuncioDe({ atividade_id: at.id, planta_id: at.planta_ou_semente_id, pa_id: at.produto_artesanal_id, especie_id: at.especie_id });
            const ativRef = { id: at.id, rotulo: (0, atividadeRotulo_1.rotuloAtividade)(at.tipo, at.subtipo), data: at.data, responsavel: resp };
            const e = an
                ? ensureAnuncio(an)
                : at.produto_artesanal_id
                    ? ensureEsp(`pa:${at.produto_artesanal_id}`, null, null, at.produto_artesanal?.produto_nomes[0]?.nome ?? 'Produto artesanal', at.produto_artesanal_id)
                    : null;
            if (!e) {
                if (at.especie_id) {
                    const lista = atividadesSemAnuncio.get(at.especie_id) ?? [];
                    lista.push(ativRef);
                    atividadesSemAnuncio.set(at.especie_id, lista);
                }
                continue;
            }
            addResponsavel(e, resp);
            e.atividades_producao.push(ativRef);
        }
        // Produto artesanal particiona como a planta (nasce do grupo sob a
        // lente) — a linha dele entra nas duas lentes, com a dona.
        const pasProducao = await prismaClient_1.prisma.produtoArtesanal.findMany({
            where: { deleted_at: null, ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }) },
            select: {
                id: true,
                produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
            },
        });
        for (const pa of pasProducao) {
            // D67: produto com anúncio vive no card do anúncio.
            if (anuncioPorPa.has(pa.id))
                continue;
            const resp = (0, responsavelEmbed_1.toResponsavelEmbed)(pa.responsavel);
            if (!passaDono(resp))
                continue;
            const e = ensureEsp(`pa:${pa.id}`, null, null, pa.produto_nomes[0]?.nome ?? 'Produto artesanal', pa.id);
            addResponsavel(e, resp);
        }
        for (const g of rows) {
            if (!inRange({ data_gasto: g.data_atividade, created_at: g.created_at }))
                continue;
            // Dono do gasto: o responsável dele ou, sem ele, o da planta / do
            // produto em que pendura.
            const donoItem = (0, responsavelEmbed_1.toResponsavelEmbed)(g.responsavel)
                ?? (0, responsavelEmbed_1.toResponsavelEmbed)(g.planta_ou_semente?.responsavel)
                ?? (0, responsavelEmbed_1.toResponsavelEmbed)(g.atividade?.responsavel)
                ?? (0, responsavelEmbed_1.toResponsavelEmbed)(g.atividade?.planta_ou_semente?.responsavel)
                ?? (0, responsavelEmbed_1.toResponsavelEmbed)(g.atividade?.produto_artesanal?.responsavel);
            if (!passaDono(donoItem))
                continue;
            const valor = Number(g.valor);
            // Resolve which target this gasto points at + its species + a label.
            let tipo;
            let alvoId;
            let especieId = null;
            let especieNome = null;
            let especieNomePopular = null;
            // Produto-artesanal attribution: a processamento owned by an
            // artisanal product groups under that product, not a species.
            let paId = null;
            let paNome = null;
            let data = null;
            let rotulo = '';
            let atividadeTipo = null;
            if (g.atividade_id && g.atividade) {
                tipo = 'atividade';
                alvoId = g.atividade_id;
                atividadeTipo = g.atividade.tipo;
                especieId = g.atividade.especie_id;
                especieNome = g.atividade.especie?.nome_cientifico ?? null;
                especieNomePopular = g.atividade.especie?.nomes_populares[0]?.nome_popular ?? null;
                // Fabricação de produto artesanal agrupa no produto, não na espécie.
                paId = especieId ? null : g.atividade.produto_artesanal_id;
                paNome = g.atividade.produto_artesanal?.produto_nomes[0]?.nome ?? null;
                data = g.atividade.data;
                rotulo = (0, atividadeRotulo_1.rotuloAtividade)(g.atividade.tipo, g.atividade.subtipo);
            }
            else if (g.planta_ou_semente_id && g.planta_ou_semente) {
                tipo = 'planta';
                alvoId = g.planta_ou_semente_id;
                especieId = g.planta_ou_semente.especie_id;
                especieNome = g.planta_ou_semente.especie?.nome_cientifico ?? null;
                especieNomePopular = g.planta_ou_semente.especie?.nomes_populares[0]?.nome_popular ?? null;
                rotulo = g.planta_ou_semente.planta_nomes[0]?.nome ?? 'Planta';
            }
            else {
                continue; // orphan (target soft-deleted out of view) — skip
            }
            // Produto-artesanal processamentos get their own top-level group
            // (keyed off the species namespace via the `pa:` prefix); the
            // product's current name lands in the popular-name slot so the
            // frontend renders it exactly like a species title.
            // D67: o gasto cai no card do anúncio que a produção abastece.
            const anGasto = anuncioDe({
                atividade_id: g.atividade_id,
                planta_id: g.planta_ou_semente_id ?? g.atividade?.planta_ou_semente_id ?? null,
                pa_id: g.atividade?.produto_artesanal_id ?? null,
                especie_id: especieId,
            });
            const ekey = anGasto ? `pv:${anGasto.id}` : paId ? `pa:${paId}` : (especieId ?? SEM_ESPECIE);
            const eAgg = anGasto
                ? ensureAnuncio(anGasto)
                : paId
                    ? ensureEsp(ekey, null, null, paNome ?? 'Produto artesanal', paId)
                    : ensureEsp(ekey, especieId, especieNome, especieNomePopular);
            eAgg.total += valor;
            eAgg.count += 1;
            // Nest the process group inside its species.
            const pkey = `${tipo}:${alvoId}`;
            const pAgg = eAgg.processos.get(pkey) ?? {
                tipo, alvo_id: alvoId, atividade_tipo: atividadeTipo, especie_id: especieId, especie_nome: especieNome,
                data, rotulo, total: 0, itens: [],
            };
            pAgg.total += valor;
            const respItem = (0, responsavelEmbed_1.toResponsavelEmbed)(g.responsavel);
            pAgg.itens.push({
                id: g.id, nome: g.nome, valor, descricao: g.descricao, data_gasto: g.data_atividade,
                created_at: g.created_at, creator: (0, userProfileSelect_1.toUserProfile)(g.creator), responsavel: respItem,
                imagens: this.imagensDe(g),
            });
            addResponsavel(eAgg, respItem);
            eAgg.processos.set(pkey, pAgg);
        }
        // ── Earnings from marketplace sales (seller side) ────────────────────────
        // A sale counts as earned once it's paid and not refunded/cancelled. Each
        // sold product is mapped to a species through its provenance link
        // (atividade.especie_id).
        const EARNING_STATUS = ['pago', 'separado', 'conferido', 'entregue'];
        // Grupo mode earns through the grupo's listings (grupo_vendedor_id);
        // personal mode through the user's own sales.
        let grupoPostIds = null;
        if (grupoId) {
            const posts = await prismaClient_1.prisma.produtoVenda.findMany({
                where: { grupo_vendedor_id: grupoId },
                select: { id: true },
            });
            grupoPostIds = posts.map((p) => p.id);
        }
        const vendaRows = await prismaClient_1.prisma.compraProduto.findMany({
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
                compra: { select: { id: true, paid_at: true, timestamp: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true, comprador_razao_social: true } },
            },
        });
        // Quem comprou, para o rótulo de cada venda no card (2026-10-19).
        const [compradores, gruposCompradores] = await Promise.all([
            (0, marketplaceUtils_1.fetchUserProfiles)(vendaRows.map((v) => v.compra.usuario_comprador_id)),
            (0, marketplaceUtils_1.fetchGrupoRefs)(vendaRows.map((v) => v.compra.grupo_comprador_id)),
        ]);
        const clienteDe = (c) => {
            if (c.grupo_comprador_id)
                return c.comprador_razao_social ?? gruposCompradores.get(c.grupo_comprador_id)?.nome ?? null;
            const p = compradores.get(c.usuario_comprador_id);
            return p?.nome ?? p?.username_slug ?? null;
        };
        // Venda: o dia do pagamento (ou do pedido) no relógio do Brasil — uma
        // venda das 22:00 é do dia em que foi feita, não do seguinte.
        const inRangeSale = (c) => janela.contemInstante(c.paid_at ?? c.timestamp);
        // ── Frete — card PRÓPRIO, fora dos totais ─────────────────────────
        // O que entrou de frete nas vendas (correios ou entrega na cidade,
        // pago pelo comprador) e o que saiu no balcão dos Correios
        // (frete_custo_real, informado na baixa da entrega). Não soma em
        // total_geral/total_earned: os totais são de produção e produto —
        // frete é repasse de custo, não receita nem gasto de produção.
        // Filtrando por dono, o frete fica de fora: ele é do grupo, não de
        // uma pessoa — e a face "Minhas finanças" tem as entregas próprias.
        const freteRows = filtrando ? [] : await prismaClient_1.prisma.compra.findMany({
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
        const freteExtrato = [];
        const fretePedidos = [];
        // compra_id → id de quem recebeu o repasse de entrega (UM por compra —
        // invariante de uq_repasse_entrega_unica); hidratado em lote para o
        // nome público depois do loop.
        const entregadorIdPorPedido = new Map();
        const frete = { recebido_correios: 0, recebido_local: 0, pago_correios: 0, pago_entregador: 0, extrato: [], pedidos: [] };
        for (const f of freteRows) {
            if (!inRangeSale(f))
                continue;
            const data = f.paid_at ?? f.timestamp;
            const valor = Number(f.frete_valor ?? 0);
            // Repasses de papel 'entrega' já pagos deste pedido (regime de
            // caixa, como o custo_real). Atribuídos à data do pedido para as
            // linhas do mesmo pedido ficarem juntas no extrato.
            const pagoEntregador = f.repasses.reduce((s, r) => s + Number(r.valor), 0);
            if (valor > 0 && f.frete_metodo === 'correios')
                frete.recebido_correios += valor;
            else if (valor > 0 && f.frete_metodo === 'local')
                frete.recebido_local += valor;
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
                if (entregadorId)
                    entregadorIdPorPedido.set(f.id, entregadorId);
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
            const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)(todosEntregadorIds);
            for (const p of fretePedidos) {
                const id = entregadorIdPorPedido.get(p.compra_id);
                const perfil = id ? perfis.get(id) : undefined;
                if (perfil)
                    p.entregador = { nome: perfil.nome, username_slug: perfil.username_slug };
            }
        }
        // Mais recente primeiro; dentro do mesmo pedido, recebido antes de pago.
        frete.extrato = freteExtrato.sort((a, b) => b.data.getTime() - a.data.getTime()
            || a.compra_id.localeCompare(b.compra_id)
            || (a.tipo === 'recebido' ? -1 : 1));
        frete.pedidos = fretePedidos;
        const salesByProduct = new Map();
        for (const v of vendaRows) {
            if (!inRangeSale(v.compra))
                continue;
            const receita = Number(v.preco_unitario_snapshot) * v.quantidade;
            const agg = salesByProduct.get(v.post_id)
                ?? { produto_id: v.post_id, titulo: v.titulo_snapshot ?? 'Produto', unidades: 0, receita: 0, compras: [], responsavel: null, do_grupo: false };
            agg.unidades += v.quantidade;
            agg.receita += receita;
            // Variantes do mesmo produto na mesma compra fundem numa linha.
            const linha = agg.compras.find((l) => l.compra_id === v.compra.id);
            if (linha) {
                linha.quantidade += v.quantidade;
                linha.receita = round(linha.receita + receita);
            }
            else {
                agg.compras.push({
                    compra_id: v.compra.id,
                    data: v.compra.paid_at ?? v.compra.timestamp,
                    quantidade: v.quantidade,
                    receita: round(receita),
                    status: v.compra.status,
                    cliente: clienteDe(v.compra),
                });
            }
            salesByProduct.set(v.post_id, agg);
        }
        // Resolve each sold product → species (or produto artesanal) via its
        // provenance link. A product made from a produto-artesanal
        // fabricação earns into that product's group, mirroring how its
        // gastos group above.
        const postIds = [...salesByProduct.keys()];
        const prodEspecie = new Map();
        if (postIds.length) {
            const especieSel = {
                select: {
                    especie_id: true,
                    especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                },
            };
            const atividadeSel = {
                select: {
                    ...especieSel.select,
                    produto_artesanal_id: true,
                    produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
                },
            };
            const prods = await prismaClient_1.prisma.produtoVenda.findMany({
                where: { id: { in: postIds } },
                select: { id: true, usuario_vendedor_id: true, do_grupo: true, atividades: { orderBy: { vinculado_em: 'asc' }, select: { atividade: atividadeSel } }, responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect } },
            });
            // Anúncio sem responsável gravado: dona = quem publicou (2026-10-20);
            // anúncio DO GRUPO fica sem dona e sem vendedor.
            const donaPorPublicadorVenda = grupoId
                ? await grupoPessoaService_1.GrupoPessoaService.embedsPorUsuario(grupoId, prods.filter((p) => !p.responsavel && !p.do_grupo).map((p) => p.usuario_vendedor_id))
                : new Map();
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
                    responsavel: p.do_grupo ? null : (0, responsavelEmbed_1.toResponsavelEmbed)(p.responsavel) ?? (p.usuario_vendedor_id ? donaPorPublicadorVenda.get(p.usuario_vendedor_id) ?? null : null),
                    vendedor_id: p.do_grupo ? null : p.usuario_vendedor_id,
                    do_grupo: p.do_grupo,
                });
            }
        }
        // Fold per-product sales into their species (or produto artesanal) group.
        for (const sale of salesByProduct.values()) {
            const pe = prodEspecie.get(sale.produto_id) ?? { especie_id: null, nome: null, popular: null, pa_id: null, pa_nome: null, responsavel: null, vendedor_id: null, do_grupo: false };
            // Dono da venda: a responsável do anúncio.
            if (!passaDonoVenda(pe.responsavel, pe.vendedor_id))
                continue;
            // Venda sem espécie nem produto artesanal: linha PRÓPRIA por
            // produto (com barras), em vez do balaio "outros produtos" — que
            // segue existindo só para gastos sem espécie.
            // D67: a venda cai no card do PRÓPRIO anúncio.
            const anVenda = anuncioPorId.get(sale.produto_id) ?? null;
            const ekey = anVenda ? `pv:${anVenda.id}` : pe.pa_id ? `pa:${pe.pa_id}` : (pe.especie_id ?? `prod:${sale.produto_id}`);
            const eAgg = anVenda
                ? ensureAnuncio(anVenda)
                : pe.pa_id
                    ? ensureEsp(ekey, null, null, pe.pa_nome ?? 'Produto artesanal', pe.pa_id)
                    : pe.especie_id
                        ? ensureEsp(ekey, pe.especie_id, pe.nome, pe.popular)
                        : ensureEsp(ekey, null, null, sale.titulo, null, sale.produto_id);
            eAgg.earned += sale.receita;
            addResponsavel(eAgg, pe.responsavel);
            eAgg.vendas.set(sale.produto_id, {
                ...sale,
                responsavel: pe.responsavel,
                do_grupo: pe.do_grupo,
                receita: round(sale.receita),
                compras: [...sale.compras].sort((a, b) => b.data.getTime() - a.data.getTime()),
            });
        }
        // ── Manual entries ("+ Atividade") ───────────────────────────────────────
        // Species-attached entries (especie_id set) fold into that species'
        // group — gasto into total, ganho into earned — and are listed in its
        // details drawer. Standalone entries group by category client-side and
        // only their amounts join the grand totals here.
        const atividadeRows = await prismaClient_1.prisma.atividadeFinanceira.findMany({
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
                especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                produto_artesanal_id: true,
                produto_artesanal: { select: { responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect }, produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
                produto_venda_id: true,
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                    select: { id: true, imagem: { select: { imagem_url: true } } },
                },
                atividade_id: true,
                atividade: { select: { tipo: true, subtipo: true, data: true, responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect } } },
                creator: { select: userProfileSelect_1.userProfileSelect },
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
            },
        });
        // Dono da atividade avulsa de cada lançamento (herança no filtro) —
        // lido junto com as entidades, mais abaixo; aqui o mapa por id.
        const donoPorAvulsa = new Map();
        const avulsaRows = await prismaClient_1.prisma.atividadeAvulsa.findMany({
            where: { deleted: false, ...(grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null }) },
            orderBy: { created_at: 'asc' },
            select: this.avulsaSelect,
        });
        for (const av of avulsaRows)
            donoPorAvulsa.set(av.id, (0, responsavelEmbed_1.toResponsavelEmbed)(av.responsavel));
        const atividades = [];
        let atividadesGasto = 0;
        let atividadesGanho = 0;
        // Donos das categorias avulsas: os responsáveis dos lançamentos delas.
        const responsaveisPorAvulsa = new Map();
        for (const a of atividadeRows) {
            if (!inRange({ data_gasto: a.data_atividade, created_at: a.created_at }))
                continue;
            // Dono do lançamento: o responsável dele ou, sem ele, o do produto
            // artesanal / da atividade avulsa. A espécie é compartilhada — o
            // lançamento de espécie sem responsável é do grupo.
            const donoItem = (0, responsavelEmbed_1.toResponsavelEmbed)(a.responsavel)
                ?? (0, responsavelEmbed_1.toResponsavelEmbed)(a.produto_artesanal?.responsavel)
                ?? (0, responsavelEmbed_1.toResponsavelEmbed)(a.atividade?.responsavel)
                ?? (a.atividade_avulsa_id ? donoPorAvulsa.get(a.atividade_avulsa_id) ?? null : null);
            if (!passaDono(donoItem))
                continue;
            // Processo label: the stored free-text label (atividades avulsas) or
            // one derived from the linked processo record (species entries).
            const processoRotulo = a.processo_rotulo
                ?? (a.atividade ? (0, atividadeRotulo_1.rotuloAtividade)(a.atividade.tipo, a.atividade.subtipo) : null);
            const processoData = a.atividade?.data ?? null;
            const item = {
                id: a.id, tipo: a.tipo, nome: a.nome,
                categoria: a.atividade_avulsa?.nome ?? null,
                atividade_avulsa_id: a.atividade_avulsa_id,
                processo_rotulo: processoRotulo, processo_data: processoData,
                valor: Number(a.valor), data_atividade: a.data_atividade,
                quantidade: a.quantidade == null ? null : Number(a.quantidade),
                valor_unitario: a.valor_unitario == null ? null : Number(a.valor_unitario),
                imagens: a.imagens
                    .map((i) => ({ id: i.id, url: i.imagem?.imagem_url ?? '' }))
                    .filter((i) => !!i.url),
                created_at: a.created_at, creator: (0, userProfileSelect_1.toUserProfile)(a.creator), responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(a.responsavel),
            };
            // D67: lançamento do card do anúncio (produto_venda_id) — ou de
            // espécie / produto / produção que algum anúncio da lente abastece.
            const anLanc = a.produto_venda_id
                ? anuncioPorId.get(a.produto_venda_id) ?? null
                : anuncioDe({ atividade_id: a.atividade_id, pa_id: a.produto_artesanal_id, especie_id: a.especie_id });
            if (anLanc) {
                const eAgg = ensureAnuncio(anLanc);
                if (item.tipo === 'gasto')
                    eAgg.total += item.valor;
                else
                    eAgg.earned += item.valor;
                eAgg.atividades.push(item);
                addResponsavel(eAgg, item.responsavel);
            }
            else if (a.especie_id) {
                const eAgg = ensureEsp(a.especie_id, a.especie_id, a.especie?.nome_cientifico ?? null, a.especie?.nomes_populares[0]?.nome_popular ?? null);
                if (item.tipo === 'gasto')
                    eAgg.total += item.valor;
                else
                    eAgg.earned += item.valor;
                eAgg.atividades.push(item);
                addResponsavel(eAgg, item.responsavel);
            }
            else if (a.produto_artesanal_id) {
                const eAgg = ensureEsp(`pa:${a.produto_artesanal_id}`, null, null, a.produto_artesanal?.produto_nomes[0]?.nome ?? 'Produto artesanal', a.produto_artesanal_id);
                if (item.tipo === 'gasto')
                    eAgg.total += item.valor;
                else
                    eAgg.earned += item.valor;
                eAgg.atividades.push(item);
                addResponsavel(eAgg, item.responsavel);
            }
            else {
                if (a.atividade_avulsa_id && item.responsavel && !item.responsavel.removida) {
                    const m = responsaveisPorAvulsa.get(a.atividade_avulsa_id) ?? new Map();
                    if (!m.has(item.responsavel.id))
                        m.set(item.responsavel.id, item.responsavel);
                    responsaveisPorAvulsa.set(a.atividade_avulsa_id, m);
                }
                atividades.push(item);
                if (item.tipo === 'gasto')
                    atividadesGasto += item.valor;
                else
                    atividadesGanho += item.valor;
            }
        }
        // ── Horas trabalhadas ("+ hr trabalhada") ───────────────────────────
        // Mesma partição do ledger; filtradas pelo período por data_trabalho
        // (ou created_at). Só tempo: o card mostra "N h · R$ X/h", onde X é
        // (ganhos − gastos) ÷ horas — derivado, nunca pedido.
        // Lente de grupo (2026-10-23): as horas são as MINHAS (created_by) no
        // ledger do grupo — a face "Minhas finanças" mostra e deriva o R$/h do
        // quinhão; a face do grupo não as mostra (D42: o grupo não mantém diário).
        {
            const horasRows = await prismaClient_1.prisma.trabalhoRegistro.findMany({
                where: grupoId ? { grupo_id: grupoId, created_by: userId } : { created_by: userId, grupo_id: null },
                orderBy: [{ data_trabalho: 'desc' }, { created_at: 'desc' }],
                select: {
                    id: true, horas: true, nota: true, data_trabalho: true, created_at: true,
                    hora_inicio_min: true, hora_fim_min: true,
                    especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_id: true,
                    especie: { select: { nome_cientifico: true, nomes_populares: { orderBy: { created_at: 'asc' }, take: 1, select: { nome_popular: true } } } },
                    produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
                    atividade: { select: { id: true, tipo: true, subtipo: true, data: true } },
                    creator: { select: userProfileSelect_1.userProfileSelect },
                },
            });
            for (const h of horasRows) {
                if (!inRange({ data_gasto: h.data_trabalho, created_at: h.created_at }))
                    continue;
                // Alvo anúncio (2026-10-23): a linha do anúncio (D67). Anúncio que
                // saiu da lente (excluído / migrado) não tem linha: horas somem com ele.
                const anHoras = h.produto_venda_id ? anuncioPorId.get(h.produto_venda_id) : null;
                if (h.produto_venda_id && !anHoras)
                    continue;
                const eAgg = anHoras
                    ? ensureAnuncio(anHoras)
                    : h.especie_id
                        ? ensureEsp(h.especie_id, h.especie_id, h.especie?.nome_cientifico ?? null, h.especie?.nomes_populares[0]?.nome_popular ?? null)
                        : h.produto_artesanal_id
                            ? ensureEsp(`pa:${h.produto_artesanal_id}`, null, null, h.produto_artesanal?.produto_nomes[0]?.nome ?? 'Produto artesanal', h.produto_artesanal_id)
                            : null;
                if (!eAgg)
                    continue;
                const horas = Number(h.horas);
                eAgg.horas += horas;
                eAgg.registros_horas.push({
                    id: h.id, horas, nota: h.nota, data_trabalho: h.data_trabalho, atividade_id: h.atividade_id,
                    hora_inicio: this.fmtHorario(h.hora_inicio_min), hora_fim: this.fmtHorario(h.hora_fim_min),
                    atividade: h.atividade ? { ...h.atividade, rotulo: (0, atividadeRotulo_1.rotuloAtividade)(h.atividade.tipo, h.atividade.subtipo) } : null,
                    created_at: h.created_at, creator: (0, userProfileSelect_1.toUserProfile)(h.creator),
                });
            }
        }
        // D67: a linha de espécie só existe quando algum item sem anúncio a
        // criou; aí ela recebe as plantas e produções da espécie (sem anúncio)
        // para o "trocar dono" e a foto do dono continuarem funcionando.
        for (const e of porEspecie.values()) {
            if (!e.especie_id || e.produto_row_id || e.produto_artesanal_id)
                continue;
            for (const pl of plantasSemAnuncio.get(e.especie_id) ?? []) {
                e.plantas.push(pl);
                addResponsavel(e, pl.responsavel);
            }
            for (const at of atividadesSemAnuncio.get(e.especie_id) ?? []) {
                e.atividades_producao.push(at);
                addResponsavel(e, at.responsavel);
            }
        }
        // Etiquetas (2026-10-26): linha de produto = as do produto ∪ as dos anúncios
        // atrás dele; linha de espécie = as dos anúncios da espécie; linha de
        // anúncio = as dele. `tags_proprias` é o que o lápis do card edita.
        const paIds = [...porEspecie.values()].map((e) => e.produto_artesanal_id).filter((x) => !!x);
        const tagsPorPa = await tagProdutoService_1.TagProdutoService.porProdutoArtesanal(paIds);
        const unir = (...listas) => {
            const m = new Map();
            for (const l of listas)
                for (const t of l)
                    m.set(t.id, t);
            return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        };
        for (const e of porEspecie.values()) {
            if (e.produto_row_id)
                continue;
            const anuncios = e.produto_artesanal_id ? anunciosPorPa.get(e.produto_artesanal_id) ?? [] : e.especie_id ? anunciosPorEspecie.get(e.especie_id) ?? [] : [];
            e.anuncio_ids = anuncios.map((a) => a.id);
            e.tags_proprias = e.produto_artesanal_id ? tagsPorPa.get(e.produto_artesanal_id) ?? [] : [];
            e.tags = unir(e.tags_proprias, ...anuncios.map((a) => a.tags));
        }
        const por_especie = [...porEspecie.values()]
            .map((e) => ({
            especie_id: e.especie_id,
            especie_nome: e.especie_nome,
            especie_nome_popular: e.especie_nome_popular,
            produto_artesanal_id: e.produto_artesanal_id,
            // Linha de anúncio vendido sem produção por trás (2026-10-14):
            // sem isto o card não sabia que era um anúncio e ficava sem
            // "trocar dono" nem o subtítulo "produto do mercado".
            produto_row_id: e.produto_row_id,
            tags: e.tags,
            tags_proprias: e.tags_proprias,
            anuncio_ids: e.anuncio_ids,
            total: round(e.total),
            count: e.count,
            earned: round(e.earned),
            processos: [...e.processos.values()]
                .map((p) => ({ ...p, total: round(p.total) }))
                .sort((a, b) => b.total - a.total),
            vendas: [...e.vendas.values()].sort((a, b) => b.receita - a.receita),
            atividades: e.atividades,
            horas: Math.round(e.horas * 100) / 100,
            // R$/h derivado: saldo do produto ÷ horas. null sem horas. Na
            // lente as horas são as minhas e o saldo é o do grupo — o R$/h
            // da pessoa vem do quinhão (resumoMinhaParte), calculado no front.
            valor_hora: !grupoId && e.horas > 0 ? round((e.earned - e.total) / e.horas) : null,
            registros_horas: e.registros_horas,
            responsaveis: [...e.responsaveis.values()],
            plantas: e.plantas,
            atividades_producao: e.atividades_producao,
        }))
            // Order by overall financial footprint (gastos + ganhos) per species.
            .sort((a, b) => (b.total + b.earned) - (a.total + a.earned));
        // ── Row thumbnails ───────────────────────────────────────────────────
        // A picture per row: the produto artesanal's own photo, or — for a
        // species row — the newest photo among the viewer's (or grupo's)
        // plantas of that species. Batch-resolved (two queries), best-effort:
        // rows without photos just render without a thumb.
        const MAX_FOTOS_POR_LINHA = 8;
        const especieIdsComFoto = por_especie.filter((e) => e.especie_id).map((e) => e.especie_id);
        const paIdsComFoto = por_especie.filter((e) => e.produto_artesanal_id).map((e) => e.produto_artesanal_id);
        const fotosPorEspecie = new Map();
        const fotosPorPa = new Map();
        // 2026-10-23: o card de Finanças mostra e edita a descrição e as fotos da
        // ENTIDADE da linha (produto artesanal ou anúncio) — por isso, além das
        // urls do carrossel, as fotos próprias com id (para excluir) e a descrição.
        const descricaoPorPa = new Map();
        const fotosEditaveisPorPa = new Map();
        const descricaoPorAnuncio = new Map();
        const fotosEditaveisPorAnuncio = new Map();
        if (especieIdsComFoto.length) {
            const plantas = await prismaClient_1.prisma.plantaOuSemente.findMany({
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
                if (!pl.especie_id)
                    continue;
                const lista = fotosPorEspecie.get(pl.especie_id) ?? [];
                for (const pi of pl.planta_imagens) {
                    const url = pi.imagem?.imagem_url;
                    if (url && lista.length < MAX_FOTOS_POR_LINHA && !lista.includes(url))
                        lista.push(url);
                }
                if (lista.length)
                    fotosPorEspecie.set(pl.especie_id, lista);
            }
        }
        if (paIdsComFoto.length) {
            const pas = await prismaClient_1.prisma.produtoArtesanal.findMany({
                where: { id: { in: paIdsComFoto } },
                select: {
                    id: true,
                    produto_descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    produto_imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                        take: MAX_FOTOS_POR_LINHA,
                        select: { id: true, imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            for (const pa of pas) {
                const lista = pa.produto_imagens.map((pi) => pi.imagem?.imagem_url).filter((u) => !!u);
                if (lista.length)
                    fotosPorPa.set(pa.id, lista);
                descricaoPorPa.set(pa.id, pa.produto_descricoes[0]?.descricao ?? null);
                fotosEditaveisPorPa.set(pa.id, pa.produto_imagens.flatMap((pi) => pi.imagem?.imagem_url ? [{ id: pi.id, url: pi.imagem.imagem_url }] : []));
            }
        }
        // Fotos dos ANÚNCIOS vendidos na linha entram no carrossel DEPOIS das
        // fotos de produção (plantas da espécie / produto artesanal): a farinha
        // vendida sob a mandioca aparece no card da mandioca, não só a planta.
        // Para a linha sem produção fotografável (plantas sem foto, ou linha
        // por-produto — produto_row_id) elas são as únicas fotos.
        const MAX_FOTOS_COM_ANUNCIOS = 12;
        const fotosPorProduto = new Map();
        const produtoIdsFoto = [...new Set(por_especie.flatMap((e) => [...e.vendas.map((v) => v.produto_id), ...(e.produto_row_id ? [e.produto_row_id] : [])]))];
        if (produtoIdsFoto.length) {
            const prods = await prismaClient_1.prisma.produtoVenda.findMany({
                where: { id: { in: produtoIdsFoto } },
                select: {
                    id: true,
                    descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                        take: MAX_FOTOS_POR_LINHA,
                        select: { id: true, imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            for (const p of prods) {
                const lista = p.imagens.map((pi) => pi.imagem?.imagem_url).filter((u) => !!u);
                if (lista.length)
                    fotosPorProduto.set(p.id, lista);
                descricaoPorAnuncio.set(p.id, p.descricoes[0]?.descricao ?? null);
                fotosEditaveisPorAnuncio.set(p.id, p.imagens.flatMap((pi) => pi.imagem?.imagem_url ? [{ id: pi.id, url: pi.imagem.imagem_url }] : []));
            }
        }
        // Anúncios ligados à linha pela PROVENIÊNCIA (produto_venda_atividade),
        // vendidos ou não no período (2026-10-16): o produto criado pelo
        // "+ produção" do anúncio (D65) não tem foto própria, mas o anúncio tem.
        const ativIdsLinha = [...new Set(por_especie.flatMap((e) => e.atividades_producao.map((a) => a.id)))];
        const fotosPorAtividade = new Map();
        if (ativIdsLinha.length) {
            const vinculos = await prismaClient_1.prisma.produtoVendaAtividade.findMany({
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
                    if (url && !lista.includes(url))
                        lista.push(url);
                }
                if (lista.length)
                    fotosPorAtividade.set(v.atividade_id, lista);
            }
        }
        const por_especie_com_foto = por_especie.map((e) => {
            const producao = e.produto_artesanal_id
                ? fotosPorPa.get(e.produto_artesanal_id) ?? []
                : e.especie_id ? fotosPorEspecie.get(e.especie_id) ?? [] : [];
            const imagens = [...producao];
            const addAnuncio = (urls) => {
                for (const url of urls) {
                    if (imagens.length < MAX_FOTOS_COM_ANUNCIOS && !imagens.includes(url))
                        imagens.push(url);
                }
            };
            // D67: na linha do anúncio, as fotos do anúncio vêm primeiro.
            if (e.produto_row_id)
                addAnuncio(fotosPorProduto.get(e.produto_row_id) ?? []);
            for (const v of e.vendas)
                addAnuncio(fotosPorProduto.get(v.produto_id) ?? []);
            for (const a of e.atividades_producao)
                addAnuncio(fotosPorAtividade.get(a.id) ?? []);
            // Entidade editável da linha (2026-10-23): anúncio ou produto artesanal.
            const descricao = e.produto_row_id ? descricaoPorAnuncio.get(e.produto_row_id) ?? null
                : e.produto_artesanal_id ? descricaoPorPa.get(e.produto_artesanal_id) ?? null : null;
            const fotos_editaveis = e.produto_row_id ? fotosEditaveisPorAnuncio.get(e.produto_row_id) ?? []
                : e.produto_artesanal_id ? fotosEditaveisPorPa.get(e.produto_artesanal_id) ?? [] : [];
            return { ...e, imagens, imagem_url: imagens[0] ?? null, descricao, fotos_editaveis };
        });
        const total_geral = round(por_especie.reduce((s, e) => s + e.total, 0) + atividadesGasto);
        const total_earned = round(por_especie.reduce((s, e) => s + e.earned, 0) + atividadesGanho);
        // Categorias do ledger (atividades avulsas) — inclusive as VAZIAS, para
        // a categoria recém-criada sobreviver ao reload, cada uma com as fotos
        // da própria entidade (as dos lançamentos continuam nos itens). Com
        // filtro de dono: a categoria do dono (mesmo vazia) ou com item dele.
        const avulsasFiltradas = avulsaRows.filter((a) => passaDono(donoPorAvulsa.get(a.id)) || responsaveisPorAvulsa.has(a.id));
        // Quem sou eu no quadro de pessoas (sob a lente): a face "Minhas
        // finanças" trava o "de quem é" nessa pessoa e libera lápis/lixeira só
        // nos lançamentos dela. null fora da lente ou sem pessoa vinculada.
        const minhaPessoaId = grupoId
            ? (proprio?.pessoaIds[0] ?? (await grupoPessoaService_1.GrupoPessoaService.pessoaIdsDoUsuario(grupoId, userId))[0] ?? null)
            : null;
        return {
            total_geral, total_earned, frete,
            from: opts.from ?? null, to: opts.to ?? null, dono: donoParam, minha_pessoa_id: minhaPessoaId,
            por_especie: por_especie_com_foto, atividades,
            atividades_avulsas: avulsasFiltradas.map((a) => {
                // Donos do card: a dona da categoria primeiro, depois os dos lançamentos.
                const donos = new Map();
                const proprioDono = donoPorAvulsa.get(a.id);
                if (proprioDono && !proprioDono.removida)
                    donos.set(proprioDono.id, proprioDono);
                for (const r of responsaveisPorAvulsa.get(a.id)?.values() ?? [])
                    if (!donos.has(r.id))
                        donos.set(r.id, r);
                return { ...this.serializeAvulsa(a), responsaveis: [...donos.values()] };
            }),
        };
    }
    /**
     * Visão "Comissão" de Finanças do grupo (2026-10-13): quanto o GRUPO
     * ganhou de comissão nas vendas dos membros no período — por produto e
     * por pessoa, com as compras discriminadas. A parte do grupo é a mesma
     * que a face "Minhas finanças" mostra a cada membro, só que somada para
     * todos: bruto da compra × grupo_commission_pct congelado no split.
     * Autorização é do controller (financeiro/visualizar via lente), como o
     * ledger do grupo.
     */
    static async resumoComissao(grupoId, opts = {}) {
        const round = (n) => Math.round(n * 1e4) / 1e4;
        // Recorte em dias do calendário do Brasil (utils/diaBrasilia.ts, 2026-10-27).
        const janela = (0, diaBrasilia_1.janelaDeDias)(opts.from, opts.to);
        const inRange = (d) => janela.contemInstante(d);
        const EARNING_STATUS = ['pago', 'separado', 'conferido', 'entregue'];
        const rateio = (total, brutos) => {
            const soma = brutos.reduce((a, b) => a + b, 0);
            const out = [];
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
        const compras = await prismaClient_1.prisma.compra.findMany({
            where: { grupo_vendedor_id: grupoId, status: { in: EARNING_STATUS } },
            orderBy: { timestamp: 'desc' },
            select: {
                id: true, status: true, paid_at: true, timestamp: true,
                pagamento: { select: { splits: true } },
                itens: { select: { post_id: true, quantidade: true, preco_unitario_snapshot: true, titulo_snapshot: true } },
            },
        });
        const porProduto = new Map();
        const porPessoa = new Map();
        const totais = { vendido: 0, grupo: 0, plataforma: 0, quinhoes: 0, compras: 0, sem_divisao: 0 };
        for (const c of compras) {
            const data = c.paid_at ?? c.timestamp;
            if (!inRange(data))
                continue;
            const porPost = new Map();
            for (const i of c.itens) {
                const agg = porPost.get(i.post_id) ?? { titulo: i.titulo_snapshot ?? 'Produto', quantidade: 0, bruto: 0 };
                agg.quantidade += i.quantidade;
                agg.bruto = round(agg.bruto + Number(i.preco_unitario_snapshot) * i.quantidade);
                porPost.set(i.post_id, agg);
            }
            if (!porPost.size)
                continue;
            const entradas = [...porPost.entries()];
            const vendidoCompra = round(entradas.reduce((a, [, e]) => a + e.bruto, 0));
            // Compras antigas sem o shape novo: só o bruto, sem inventar divisão.
            const sp = c.pagamento?.splits ?? null;
            const temShape = sp != null && sp.subtotal_produtos != null;
            // Anúncios DO GRUPO na compra (2026-10-20): o bruto deles é todo do
            // grupo, fora da porcentagem e do rateio — não vira quinhão.
            const propriosIds = new Set((Array.isArray(sp?.grupo?.proprios) ? sp.grupo.proprios : []).map((x) => x?.post_id).filter(Boolean));
            const ehProprio = ([postId]) => propriosIds.has(postId);
            const comProdutor = entradas.filter((e) => !ehProprio(e));
            const brutos = comProdutor.map(([, e]) => e.bruto);
            const vendidoProdutores = round(brutos.reduce((a, b) => a + b, 0));
            const vendidoProprio = round(vendidoCompra - vendidoProdutores);
            const grupoCompra = temShape ? round(vendidoProdutores * ((Number(sp.grupo_commission_pct ?? 0) || 0) / 100)) : null;
            const platCompra = temShape ? round(vendidoProdutores * ((Number(sp.commission_pct ?? 0) || 0) / 100)) : null;
            const quinhaoCompra = grupoCompra != null ? round(vendidoProdutores - grupoCompra - (platCompra ?? 0)) : null;
            const grupos = grupoCompra != null ? rateio(grupoCompra, brutos) : null;
            const plats = platCompra != null ? rateio(platCompra, brutos) : null;
            const quinhoes = quinhaoCompra != null ? rateio(quinhaoCompra, brutos) : null;
            const linhaDe = (postId, e) => porProduto.get(postId)
                ?? { post_id: postId, titulo: e.titulo, unidades: 0, vendido: 0, parte_grupo: null, parte_plataforma: null, quinhao: null, imagens: [], responsavel: null, do_grupo: false, compras: [] };
            comProdutor.forEach(([postId, e], i) => {
                const prod = linhaDe(postId, e);
                prod.unidades += e.quantidade;
                prod.vendido = round(prod.vendido + e.bruto);
                if (grupos)
                    prod.parte_grupo = round((prod.parte_grupo ?? 0) + grupos[i]);
                if (plats)
                    prod.parte_plataforma = round((prod.parte_plataforma ?? 0) + plats[i]);
                if (quinhoes)
                    prod.quinhao = round((prod.quinhao ?? 0) + quinhoes[i]);
                prod.compras.push({
                    compra_id: c.id, data, quantidade: e.quantidade, vendido: e.bruto,
                    parte_grupo: grupos ? grupos[i] : null,
                    parte_plataforma: plats ? plats[i] : null,
                    quinhao: quinhoes ? quinhoes[i] : null,
                    status: c.status,
                });
                porProduto.set(postId, prod);
            });
            for (const [postId, e] of entradas.filter(ehProprio)) {
                const prod = linhaDe(postId, e);
                prod.do_grupo = true;
                prod.unidades += e.quantidade;
                prod.vendido = round(prod.vendido + e.bruto);
                prod.parte_grupo = round((prod.parte_grupo ?? 0) + e.bruto);
                prod.parte_plataforma = round(prod.parte_plataforma ?? 0);
                prod.quinhao = round(prod.quinhao ?? 0);
                prod.compras.push({ compra_id: c.id, data, quantidade: e.quantidade, vendido: e.bruto, parte_grupo: e.bruto, parte_plataforma: 0, quinhao: 0, status: c.status });
                porProduto.set(postId, prod);
            }
            if (vendidoProprio > 0) {
                const linha = porPessoa.get('grupo') ?? { chave: 'grupo', nome: 'Do grupo', vendido: 0, parte_grupo: 0, quinhao: 0, compras: 0 };
                linha.vendido = round(linha.vendido + vendidoProprio);
                linha.parte_grupo = round(linha.parte_grupo + vendidoProprio);
                linha.compras += 1;
                porPessoa.set('grupo', linha);
            }
            // Por pessoa: a lista de produtores congelada no split (D42) —
            // nome e subtotal de cada; a parte do grupo de cada uma é
            // proporcional ao seu subtotal na compra.
            const produtores = temShape
                ? (Array.isArray(sp.produtores) ? sp.produtores : sp.produtor ? [{ ...sp.produtor, subtotal: vendidoCompra }] : [])
                : [];
            if (produtores.length && grupoCompra != null) {
                const subs = produtores.map((p) => round(Number(p.subtotal ?? 0)));
                const partes = rateio(grupoCompra, subs);
                produtores.forEach((p, i) => {
                    const chave = p.pessoa_id ? `pessoa:${p.pessoa_id}` : p.id ? `usuario:${p.id}` : 'desconhecido';
                    const linha = porPessoa.get(chave) ?? { chave, nome: p.nome ?? 'Membro', vendido: 0, parte_grupo: 0, quinhao: 0, compras: 0 };
                    linha.vendido = round(linha.vendido + subs[i]);
                    linha.parte_grupo = round(linha.parte_grupo + partes[i]);
                    linha.quinhao = round(linha.quinhao + (Number(p.amount ?? 0) || 0));
                    linha.compras += 1;
                    porPessoa.set(chave, linha);
                });
            }
            totais.vendido += vendidoCompra;
            totais.compras += 1;
            if (grupoCompra != null)
                totais.grupo += round(grupoCompra + vendidoProprio);
            else
                totais.sem_divisao += 1;
            if (platCompra != null)
                totais.plataforma += platCompra;
            if (quinhaoCompra != null)
                totais.quinhoes += quinhaoCompra;
        }
        const produtos = [...porProduto.values()].sort((a, b) => (b.parte_grupo ?? 0) - (a.parte_grupo ?? 0) || b.vendido - a.vendido);
        if (produtos.length) {
            const posts = await prismaClient_1.prisma.produtoVenda.findMany({
                where: { id: { in: produtos.map((p) => p.post_id) } },
                select: {
                    id: true, usuario_vendedor_id: true, do_grupo: true,
                    responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                    imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                        take: 8,
                        select: { imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            const porPost = new Map(posts.map((p) => [p.id, p]));
            // Anúncio sem responsável gravado: dona = quem publicou (2026-10-20).
            const donaPorPublicador = await grupoPessoaService_1.GrupoPessoaService.embedsPorUsuario(grupoId, posts.filter((p) => !p.responsavel && !p.do_grupo).map((p) => p.usuario_vendedor_id));
            for (const p of produtos) {
                const post = porPost.get(p.post_id);
                p.imagens = post?.imagens.map((pi) => pi.imagem?.imagem_url).filter((u) => !!u) ?? [];
                p.responsavel = post?.do_grupo ? null : (0, responsavelEmbed_1.toResponsavelEmbed)(post?.responsavel) ?? (post?.usuario_vendedor_id ? donaPorPublicador.get(post.usuario_vendedor_id) ?? null : null);
                if (post?.do_grupo)
                    p.do_grupo = true;
            }
        }
        // Nome atual da pessoa quando o split não congelou nenhum (legado).
        const pessoas = [...porPessoa.values()].sort((a, b) => b.parte_grupo - a.parte_grupo || b.vendido - a.vendido);
        const semNome = pessoas.filter((p) => p.nome === 'Membro' && p.chave.startsWith('usuario:'));
        if (semNome.length) {
            const nomes = await prismaClient_1.prisma.usuarioNome.findMany({
                where: { usuario_id: { in: semNome.map((p) => p.chave.slice('usuario:'.length)) } },
                orderBy: { timestamp: 'desc' },
                select: { usuario_id: true, nome: true },
            });
            const nomePor = new Map();
            for (const n of nomes)
                if (!nomePor.has(n.usuario_id))
                    nomePor.set(n.usuario_id, n.nome);
            for (const p of semNome)
                p.nome = nomePor.get(p.chave.slice('usuario:'.length)) ?? p.nome;
        }
        return {
            produtos,
            pessoas,
            totais: {
                vendido: round(totais.vendido),
                grupo: round(totais.grupo),
                plataforma: round(totais.plataforma),
                quinhoes: round(totais.quinhoes),
                compras: totais.compras,
                sem_divisao: totais.sem_divisao,
            },
            from: opts.from ?? null,
            to: opts.to ?? null,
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
    static async resumoMinhaParte(userId, grupoId, opts = {}) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(grupoId)) {
            throw new errorHandler_1.ValidationError('Contexto de grupo inválido');
        }
        const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        if (!(await grupoAuthService_1.GrupoAuthService.canView(userId, grupoId))) {
            throw new errorHandler_1.ForbiddenError('Você não faz parte deste grupo');
        }
        const round = (n) => Math.round(n * 1e4) / 1e4;
        // Recorte em dias do calendário do Brasil (utils/diaBrasilia.ts, 2026-10-27).
        const janela = (0, diaBrasilia_1.janelaDeDias)(opts.from, opts.to);
        const inRange = (d) => janela.contemInstante(d);
        const EARNING_STATUS = ['pago', 'separado', 'conferido', 'entregue'];
        // ── Minhas vendas sob o grupo ────────────────────────────────────
        // CompraProduto.post_id é scalar (snapshot) — a ponte item→dono passa
        // pelos MEUS anúncios no grupo, como o listSales faz.
        // D42: "meus" anúncios = os de que sou responsável (pessoa vinculada à
        // minha conta) OU, sem responsável, os que eu publiquei (regra antiga).
        const minhasPessoas = await grupoPessoaService_1.GrupoPessoaService.pessoaIdsDoUsuario(grupoId, userId);
        const meusPosts = await prismaClient_1.prisma.produtoVenda.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                OR: [
                    ...(minhasPessoas.length ? [{ responsavel_pessoa_id: { in: minhasPessoas } }] : []),
                    // Anúncio DO GRUPO não é de ninguém (2026-10-20).
                    { responsavel_pessoa_id: null, usuario_vendedor_id: userId, do_grupo: false },
                ],
            },
            select: { id: true },
        });
        const meusPostIds = new Set(meusPosts.map((p) => p.id));
        const porProduto = new Map();
        const totais = { vendido: 0, quinhao: 0, grupo: 0, plataforma: 0 };
        // Rateio proporcional com residual no último — partes somam o total.
        const rateio = (total, brutos) => {
            const soma = brutos.reduce((s, b) => s + b, 0);
            const out = [];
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
            const compras = await prismaClient_1.prisma.compra.findMany({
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
                if (!inRange(c.paid_at ?? c.timestamp))
                    continue;
                // Meus itens agrupados por produto (variantes do mesmo anúncio
                // fundem numa entrada só).
                const porPost = new Map();
                for (const i of c.itens) {
                    if (!meusPostIds.has(i.post_id))
                        continue;
                    const agg = porPost.get(i.post_id) ?? { titulo: i.titulo_snapshot ?? 'Produto', quantidade: 0, bruto: 0 };
                    agg.quantidade += i.quantidade;
                    agg.bruto = round(agg.bruto + Number(i.preco_unitario_snapshot) * i.quantidade);
                    porPost.set(i.post_id, agg);
                }
                if (!porPost.size)
                    continue;
                const entradas = [...porPost.entries()];
                const brutos = entradas.map(([, e]) => e.bruto);
                const vendidoCompra = round(brutos.reduce((s, b) => s + b, 0));
                // Compras antigas sem o shape novo devolvem null — o front
                // mostra só o bruto, sem inventar divisão.
                const sp = c.pagamento?.splits ?? null;
                const spProdutores = Array.isArray(sp?.produtores) ? sp.produtores : sp?.produtor ? [sp.produtor] : [];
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
                    if (quinhoes)
                        prod.quinhao = round((prod.quinhao ?? 0) + quinhoes[i]);
                    if (grupos)
                        prod.parte_grupo = round((prod.parte_grupo ?? 0) + grupos[i]);
                    if (plats)
                        prod.parte_plataforma = round((prod.parte_plataforma ?? 0) + plats[i]);
                    prod.compras.push({
                        compra_id: c.id, data, quantidade: e.quantidade, vendido: e.bruto,
                        quinhao: quinhoes ? quinhoes[i] : null,
                        parte_grupo: grupos ? grupos[i] : null,
                        parte_plataforma: plats ? plats[i] : null,
                        status: c.status,
                    });
                    porProduto.set(postId, prod);
                });
                totais.vendido += vendidoCompra;
                if (quinhaoCompra != null)
                    totais.quinhao += quinhaoCompra;
                if (grupoCompra != null)
                    totais.grupo += grupoCompra;
                if (platCompra != null)
                    totais.plataforma += platCompra;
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
            const posts = await prismaClient_1.prisma.produtoVenda.findMany({
                where: { id: { in: produtos.map((p) => p.post_id) } },
                select: {
                    id: true,
                    // Proveniência, por atividade vinculada (N:N).
                    atividades: { select: { atividade: { select: { id: true, grupo_id: true } } } },
                    // Fotos do anúncio — o card do produto na face "minhas"
                    // é o produto à venda, então a foto é a dele.
                    imagens: {
                        where: { deleted: false },
                        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
                        take: 8,
                        select: { imagem: { select: { imagem_url: true } } },
                    },
                },
            });
            const fotosPorPost = new Map(posts.map((p) => [
                p.id,
                p.imagens.map((pi) => pi.imagem?.imagem_url).filter((u) => !!u),
            ]));
            for (const p of produtos) {
                p.imagens = fotosPorPost.get(p.post_id) ?? [];
            }
            // processo (tipo:id) → anúncios que ele abastece. Um plantio pode
            // alimentar mais de um produto — o gasto aparece nos dois, e a
            // nota no front avisa da sobreposição. Processos do grupo entram
            // na cadeia: o recorte de dono é o created_by do GASTO, não o
            // dono do processo.
            const alvoParaPosts = new Map();
            const addAlvo = (proc, postId) => {
                if (!proc)
                    return;
                const lista = alvoParaPosts.get(proc.id) ?? [];
                if (!lista.includes(postId))
                    lista.push(postId);
                alvoParaPosts.set(proc.id, lista);
            };
            for (const post of posts) {
                for (const { atividade } of post.atividades) {
                    addAlvo(atividade, post.id);
                }
            }
            if (alvoParaPosts.size) {
                const gastosRows = await prismaClient_1.prisma.atividadeFinanceira.findMany({
                    where: {
                        ...this.GASTO_PRODUCAO_WHERE,
                        deleted: false,
                        created_by: userId,
                        atividade_id: { in: [...alvoParaPosts.keys()] },
                    },
                    select: { valor: true, data_atividade: true, created_at: true, atividade_id: true },
                });
                const porPost = new Map();
                for (const g of gastosRows) {
                    // Mesmo recorte de período da lente pessoal: data_gasto
                    // quando existe, senão o registro.
                    if (!(g.data_atividade ? janela.contemCalendario(g.data_atividade) : janela.contemInstante(g.created_at)))
                        continue;
                    if (!g.atividade_id)
                        continue;
                    const posts = alvoParaPosts.get(g.atividade_id) ?? [];
                    if (!posts.length)
                        continue;
                    totalGastos = round(totalGastos + Number(g.valor));
                    if (posts.length > 1)
                        gastosSobrepostos = true;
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
        const entregasRows = await prismaClient_1.prisma.compra.findMany({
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
        const entregas = [];
        const totaisEntregas = { recebido: 0, a_receber: 0 };
        for (const c of entregasRows) {
            const ev = c.eventos[0];
            const meuRepasse = c.repasses.find((r) => r.usuario_id === userId);
            const souEntregadorAtual = ev?.ator_id === userId;
            if (!souEntregadorAtual && !meuRepasse)
                continue;
            const data = ev?.criado_em ?? null;
            if (data && !inRange(data))
                continue;
            const pago = !!meuRepasse;
            const aReceber = !pago && c.status === 'entregue' && c.repasses.length === 0;
            if (!pago && !aReceber)
                continue;
            const valor = meuRepasse ? round(Number(meuRepasse.valor)) : round(Number(c.frete_valor ?? 0));
            entregas.push({ compra_id: c.id, data, valor, pago });
            if (pago)
                totaisEntregas.recebido += valor;
            else
                totaisEntregas.a_receber += valor;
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
exports.GastoService = GastoService;
// ── Histórico do card (2026-10-23) ──────────────────────────────────────────
// Cada mudança no ledger vira uma linha legível no "i" do card dela. Lido
// antes/depois da mudança; gravar nunca derruba a operação.
GastoService.linhaHistSelect = {
    id: true, tipo: true, nome: true, valor: true, quantidade: true, data_atividade: true, descricao: true, processo_rotulo: true,
    especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_avulsa_id: true,
    atividade_id: true, planta_ou_semente_id: true, grupo_id: true, created_by: true,
    atividade_avulsa: { select: { nome: true } },
};
GastoService.horasHistSelect = {
    horas: true, nota: true, data_trabalho: true, hora_inicio_min: true, hora_fim_min: true,
    especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_id: true, grupo_id: true, created_by: true,
};
// ── Recorte próprio ─────────────────────────────────────────────────────────
GastoService.SEM_PESSOA_MSG = 'Sua conta ainda não está no quadro de pessoas deste grupo — peça a quem gerencia o grupo para vincular';
GastoService.SO_O_SEU_MSG = 'Sem acesso ao financeiro do grupo, você só lança o que é seu';
// Discriminador da forma "gasto de produção" dentro do ledger unificado
// (a antiga tabela `gasto`): preso a uma atividade/planta e sem NENHUMA
// atribuição de lançamento manual.
GastoService.GASTO_PRODUCAO_WHERE = {
    tipo: 'gasto',
    especie_id: null,
    produto_artesanal_id: null,
    produto_venda_id: null,
    atividade_avulsa_id: null,
};
// O oposto: lançamento manual (linha de card ou categoria avulsa).
GastoService.LANCAMENTO_MANUAL_WHERE = {
    OR: [
        { especie_id: { not: null } },
        { produto_artesanal_id: { not: null } },
        { produto_venda_id: { not: null } },
        { atividade_avulsa_id: { not: null } },
    ],
};
GastoService.gastoSelect = {
    id: true,
    nome: true,
    valor: true,
    descricao: true,
    data_atividade: true,
    created_by: true,
    created_at: true,
    // Comprovante (2026-10-13): o gasto de produção também guarda fotos —
    // a mesma tabela de vínculo dos lançamentos manuais.
    imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        select: { id: true, imagem: { select: { imagem_url: true } } },
    },
};
GastoService.atividadeSelect = {
    id: true, tipo: true, nome: true, processo_rotulo: true,
    valor: true, quantidade: true, valor_unitario: true, data_atividade: true,
    especie_id: true, produto_artesanal_id: true, produto_venda_id: true,
    atividade_avulsa_id: true,
    atividade_avulsa: { select: { nome: true } },
    atividade_id: true,
    grupo_id: true,
    created_at: true,
    responsavel_pessoa_id: true,
    responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
};
GastoService.avulsaSelect = {
    id: true, nome: true, grupo_id: true, created_at: true,
    responsavel_pessoa_id: true,
    responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
    imagens: {
        where: { deleted: false },
        orderBy: [{ principal: 'desc' }, { created_at: 'desc' }],
        select: { id: true, imagem: { select: { imagem_url: true } } },
    },
};
// ── Report — totals per species and per process ─────────────────────────────
// ── Horas trabalhadas ("+ hr trabalhada" no card) ───────────────────────
// Só tempo, sem dinheiro. O resumo deriva "quanto rende a hora" por
// produto: (ganhos − gastos do período) ÷ horas. Nunca entra nos totais.
GastoService.trabalhoSelect = {
    id: true, horas: true, nota: true, data_trabalho: true,
    especie_id: true, produto_artesanal_id: true, produto_venda_id: true, atividade_id: true, grupo_id: true, created_at: true,
    hora_inicio_min: true, hora_fim_min: true,
    atividade: { select: { id: true, tipo: true, subtipo: true, data: true } },
};
//# sourceMappingURL=gastoService.js.map