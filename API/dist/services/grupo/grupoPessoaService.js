"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoPessoaService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
const grupoMemberService_1 = require("./grupoMemberService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const responsavelEmbed_1 = require("./responsavelEmbed");
const NOME_MIN = 2;
const NOME_MAX = 120;
class GrupoPessoaService {
    static toPessoa(row, opts = { comPix: false }) {
        const usuario = (0, userProfileSelect_1.toUserProfile)(row.usuario);
        const out = {
            id: row.id,
            grupo_id: row.grupo_id,
            // Nome exibido: o da conta vinculada quando houver (a pessoa é dona
            // do próprio nome), senão o que a gestora digitou.
            nome: usuario?.nome ?? row.nome,
            sem_conta: row.usuario_id === null,
            usuario_id: row.usuario_id,
            usuario,
            created_at: row.created_at,
        };
        if (opts.comPix)
            out.pix_key = row.pix_key;
        return out;
    }
    static parseNome(v) {
        const nome = typeof v === 'string' ? v.trim() : '';
        if (nome.length < NOME_MIN || nome.length > NOME_MAX) {
            throw new errorHandler_1.ValidationError(`Nome deve ter entre ${NOME_MIN} e ${NOME_MAX} caracteres`);
        }
        return nome;
    }
    static parsePix(v) {
        if (v === undefined || v === null)
            return null;
        if (typeof v !== 'string')
            throw new errorHandler_1.ValidationError('Chave Pix inválida');
        const k = v.trim();
        if (!k)
            return null;
        if (k.length > 255)
            throw new errorHandler_1.ValidationError('Chave Pix muito longa');
        return k;
    }
    /**
     * Garante uma linha vinculada para cada membro com conta (criador + grants
     * aceitos). Idempotente; chamado ao listar. `created_by` da linha automática
     * é a própria pessoa — ninguém "cadastrou" um membro, ele entrou.
     */
    static async garantirParaMembros(grupoId) {
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                grupo_funcionalidades: {
                    where: { deleted_at: null, accepted_at: { not: null } },
                    select: { usuario_id: true },
                },
            },
        });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        const ids = new Set(grupo.grupo_funcionalidades.map((g) => g.usuario_id));
        if (grupo.created_by)
            ids.add(grupo.created_by);
        if (!ids.size)
            return;
        const existentes = await prismaClient_1.prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null, usuario_id: { in: [...ids] } },
            select: { usuario_id: true },
        });
        const jaTem = new Set(existentes.map((e) => e.usuario_id));
        const faltam = [...ids].filter((id) => !jaTem.has(id));
        if (!faltam.length)
            return;
        const usuarios = await prismaClient_1.prisma.usuario.findMany({
            where: { id: { in: faltam } },
            select: { id: true, username_slug: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
        });
        for (const u of usuarios) {
            const nome = (u.usuario_nomes[0]?.nome ?? u.username_slug ?? 'Membro').slice(0, NOME_MAX);
            try {
                await prismaClient_1.prisma.grupoPessoa.create({ data: { grupo_id: grupoId, usuario_id: u.id, nome, created_by: u.id } });
            }
            catch (e) {
                // Corrida entre duas listagens: a unique parcial segura; ignorar.
                if (e?.code !== 'P2002')
                    throw e;
            }
        }
    }
    /** Todas as pessoas ativas do grupo (com e sem conta), em ordem de nome. */
    static async listar(grupoId, viewerId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(viewerId, grupoId);
        await this.garantirParaMembros(grupoId);
        const comPix = (await grupoAuthService_1.GrupoAuthService.canManage(viewerId, grupoId))
            || (await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar'));
        const rows = await prismaClient_1.prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            select: this.select,
        });
        return rows
            .map((r) => this.toPessoa(r, { comPix }))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }
    /** Só as pessoas sem conta (para o roster de membros). */
    static async listarSemConta(grupoId) {
        const rows = await prismaClient_1.prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null, usuario_id: null },
            select: this.select,
            orderBy: { nome: 'asc' },
        });
        return rows.map((r) => this.toPessoa(r));
    }
    static async criar(grupoId, adminId, input) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(adminId, grupoId);
        const nome = this.parseNome(input.nome);
        const pix_key = this.parsePix(input.pix_key);
        const row = await prismaClient_1.prisma.grupoPessoa.create({
            data: { grupo_id: grupoId, nome, pix_key, created_by: adminId },
            select: this.select,
        });
        return this.toPessoa(row, { comPix: true });
    }
    static async pessoaAtiva(grupoId, pessoaId) {
        const row = await prismaClient_1.prisma.grupoPessoa.findFirst({
            where: { id: pessoaId, grupo_id: grupoId, deleted_at: null },
            select: this.select,
        });
        if (!row)
            throw new errorHandler_1.NotFoundError('Pessoa do grupo');
        return row;
    }
    static async atualizar(grupoId, adminId, pessoaId, input) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(adminId, grupoId);
        await this.pessoaAtiva(grupoId, pessoaId);
        const data = { updated_at: new Date() };
        if (input.nome !== undefined)
            data.nome = this.parseNome(input.nome);
        if (input.pix_key !== undefined)
            data.pix_key = this.parsePix(input.pix_key);
        const row = await prismaClient_1.prisma.grupoPessoa.update({ where: { id: pessoaId }, data, select: this.select });
        return this.toPessoa(row, { comPix: true });
    }
    /** Soft delete. Só pessoa sem conta — a linha de quem tem conta segue a filiação. */
    static async remover(grupoId, adminId, pessoaId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(adminId, grupoId);
        const row = await this.pessoaAtiva(grupoId, pessoaId);
        if (row.usuario_id) {
            throw new errorHandler_1.ConflictError('Esta pessoa tem conta vinculada — desvincule antes, ou remova o acesso dela pelo quadro de membros');
        }
        await prismaClient_1.prisma.grupoPessoa.update({
            where: { id: pessoaId },
            data: { deleted_at: new Date(), deleted_by: adminId },
        });
        return { removed: true };
    }
    /**
     * Vincula uma conta a uma pessoa sem conta. Se a conta ainda não é membro,
     * abre um convite `producao / visualizar` (fluxo normal de convite) para
     * que ela passe a ver a produção do grupo — a gestora amplia depois.
     */
    static async vincular(grupoId, adminId, pessoaId, usuarioId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(adminId, grupoId);
        const row = await this.pessoaAtiva(grupoId, pessoaId);
        if (row.usuario_id)
            throw new errorHandler_1.ConflictError('Esta pessoa já tem conta vinculada');
        const usuario = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true, banned: true, deleted_at: true } });
        if (!usuario || usuario.banned || usuario.deleted_at)
            throw new errorHandler_1.NotFoundError('Usuário');
        const outra = await prismaClient_1.prisma.grupoPessoa.findFirst({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
            select: { id: true },
        });
        if (outra)
            throw new errorHandler_1.ConflictError('Esta conta já é uma pessoa deste grupo');
        let updated;
        try {
            updated = await prismaClient_1.prisma.grupoPessoa.update({
                where: { id: pessoaId },
                data: { usuario_id: usuarioId, updated_at: new Date() },
                select: this.select,
            });
        }
        catch (e) {
            if (e?.code === 'P2002')
                throw new errorHandler_1.ConflictError('Esta conta já é uma pessoa deste grupo');
            throw e;
        }
        const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        const ehCriador = grupo?.created_by === usuarioId;
        if (!ehCriador && !(await grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, grupoId))) {
            const par = await grupoAuthService_1.GrupoAuthService.resolvePair('producao', 'visualizar');
            try {
                if (par)
                    await grupoMemberService_1.GrupoMemberService.grantAccess({ granterId: adminId, grupoId, targetUserId: usuarioId, funcionalidadeId: par.funcionalidadeId, acessoId: par.acessoId });
            }
            catch (e) {
                // Convite já pendente: não é erro do vínculo.
                if (!(e instanceof errorHandler_1.ConflictError))
                    throw e;
            }
        }
        return this.toPessoa(updated, { comPix: true });
    }
    static async desvincular(grupoId, adminId, pessoaId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(adminId, grupoId);
        const row = await this.pessoaAtiva(grupoId, pessoaId);
        if (!row.usuario_id)
            throw new errorHandler_1.ConflictError('Esta pessoa não tem conta vinculada');
        // Mantém o nome que a conta exibia, para a linha não ficar anônima.
        const nomeAtual = (0, userProfileSelect_1.toUserProfile)(row.usuario)?.nome ?? row.nome;
        const updated = await prismaClient_1.prisma.grupoPessoa.update({
            where: { id: pessoaId },
            data: { usuario_id: null, nome: nomeAtual.slice(0, NOME_MAX), updated_at: new Date() },
            select: this.select,
        });
        return this.toPessoa(updated, { comPix: true });
    }
    // ── Helpers para "responsável" (Etapa 4) ─────────────────────────────────
    /** A pessoa existe, está ativa e é deste grupo — senão ValidationError. */
    static async assertPessoaDoGrupo(grupoId, pessoaId) {
        const row = await prismaClient_1.prisma.grupoPessoa.findFirst({
            where: { id: pessoaId, grupo_id: grupoId, deleted_at: null },
            select: { id: true },
        });
        if (!row)
            throw new errorHandler_1.ValidationError('Responsável não é uma pessoa deste grupo');
    }
    /**
     * Resolve o `responsavel_pessoa_id` vindo do body: `undefined`/`null` → sem
     * responsável ("do grupo"); valor sem lente → erro; com lente → tem de ser
     * pessoa do grupo do header. `grupo_id` nunca vem do body; a pessoa sim,
     * mas só vale dentro do grupo autorizado.
     */
    static async resolverResponsavel(grupoId, valor) {
        if (valor === undefined || valor === null || valor === '')
            return null;
        if (typeof valor !== 'string')
            throw new errorHandler_1.ValidationError('responsavel_pessoa_id inválido');
        if (!grupoId)
            throw new errorHandler_1.ValidationError('Responsável só existe na lente do grupo');
        await this.assertPessoaDoGrupo(grupoId, valor);
        return valor;
    }
    /** Ids das pessoas (ativas) deste grupo vinculadas à conta. */
    static async pessoaIdsDoUsuario(grupoId, usuarioId) {
        const rows = await prismaClient_1.prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
            select: { id: true },
        });
        return rows.map((r) => r.id);
    }
}
exports.GrupoPessoaService = GrupoPessoaService;
GrupoPessoaService.select = {
    id: true, grupo_id: true, nome: true, pix_key: true, usuario_id: true, created_at: true,
    usuario: { select: userProfileSelect_1.userProfileSelect },
};
/** Serialização mínima para embutir em planta/produto/anúncio/lançamento. */
GrupoPessoaService.embedSelect = responsavelEmbed_1.responsavelEmbedSelect;
GrupoPessoaService.toEmbed = responsavelEmbed_1.toResponsavelEmbed;
//# sourceMappingURL=grupoPessoaService.js.map