"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoPessoaService = exports.MOTIVO_PESSOA_REMOVIDA = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
const grupoMemberService_1 = require("./grupoMemberService");
const userProfileSelect_1 = require("../user/userProfileSelect");
const responsavelEmbed_1 = require("./responsavelEmbed");
/** Motivo gravado quando os anúncios caem junto com a pessoa. */
exports.MOTIVO_PESSOA_REMOVIDA = 'pessoa_removida';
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
            produtora_autorizada: row.produtora_autorizada,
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
    /** Só as pessoas sem conta (para o roster de membros). `comPix` = quem gerencia/financeiro. */
    static async listarSemConta(grupoId, opts = { comPix: false }) {
        const rows = await prismaClient_1.prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null, usuario_id: null },
            select: this.select,
            orderBy: { nome: 'asc' },
        });
        return rows.map((r) => this.toPessoa(r, opts));
    }
    /** Quem gerencia ou vê o financeiro enxerga chave Pix e o histórico dela. */
    static async podeVerPix(viewerId, grupoId) {
        return (await grupoAuthService_1.GrupoAuthService.canManage(viewerId, grupoId))
            || (await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar'));
    }
    static async criar(grupoId, adminId, input) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(adminId, grupoId);
        const nome = this.parseNome(input.nome);
        const pix_key = this.parsePix(input.pix_key);
        const row = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.grupoPessoa.create({
                data: { grupo_id: grupoId, nome, pix_key, created_by: adminId },
                select: this.select,
            });
            // Primeira chave já entra no histórico: é a prova de quem a cadastrou.
            if (pix_key) {
                await tx.grupoPessoaPixHistorico.create({ data: { pessoa_id: created.id, pix_key, registrado_por: adminId } });
            }
            return created;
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
        const atual = await this.pessoaAtiva(grupoId, pessoaId);
        const data = { updated_at: new Date() };
        if (input.nome !== undefined)
            data.nome = this.parseNome(input.nome);
        if (input.pix_key !== undefined)
            data.pix_key = this.parsePix(input.pix_key);
        if (input.produtora_autorizada !== undefined) {
            if (typeof input.produtora_autorizada !== 'boolean')
                throw new errorHandler_1.ValidationError('produtora_autorizada inválido');
            // Grupo "sem repasse" (MEI, 2026-10-26): só UMA produtora — é na conta dela que tudo cai.
            if (input.produtora_autorizada && !atual.produtora_autorizada) {
                const g = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { repasse_ciclo: true } });
                if (g?.repasse_ciclo === 'nenhum') {
                    const outra = await prismaClient_1.prisma.grupoPessoa.findFirst({ where: { grupo_id: grupoId, deleted_at: null, produtora_autorizada: true, id: { not: pessoaId } }, select: { nome: true } });
                    if (outra)
                        throw new errorHandler_1.ValidationError(`Grupo "sem repasse" tem um único produtor (${outra.nome}). Para marcar outra pessoa, defina um dia de repasse ou desmarque a atual`);
                }
            }
            data.produtora_autorizada = input.produtora_autorizada;
        }
        const row = await prismaClient_1.prisma.$transaction(async (tx) => {
            const updated = await tx.grupoPessoa.update({ where: { id: pessoaId }, data, select: this.select });
            // Só uma troca de verdade vira histórico (salvar o mesmo valor não é troca).
            if (data.pix_key !== undefined && data.pix_key !== atual.pix_key) {
                await tx.grupoPessoaPixHistorico.create({ data: { pessoa_id: pessoaId, pix_key: data.pix_key, registrado_por: adminId } });
            }
            return updated;
        });
        return this.toPessoa(row, { comPix: true });
    }
    /** Histórico da chave Pix, mais recente primeiro. Gerência ou financeiro/visualizar. */
    static async pixHistorico(grupoId, viewerId, pessoaId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(viewerId, grupoId);
        if (!(await this.podeVerPix(viewerId, grupoId))) {
            throw new errorHandler_1.ForbiddenError('Só quem gerencia o grupo ou vê o financeiro consulta o histórico da chave Pix');
        }
        // Pessoa removida ainda tem histórico consultável: é auditoria.
        const pessoa = await prismaClient_1.prisma.grupoPessoa.findFirst({ where: { id: pessoaId, grupo_id: grupoId }, select: { id: true } });
        if (!pessoa)
            throw new errorHandler_1.NotFoundError('Pessoa do grupo');
        const rows = await prismaClient_1.prisma.grupoPessoaPixHistorico.findMany({
            where: { pessoa_id: pessoaId },
            orderBy: { registrado_em: 'desc' },
            select: { id: true, pix_key: true, registrado_em: true, registrador: { select: userProfileSelect_1.userProfileSelect } },
        });
        return rows.map((r) => ({ id: r.id, pix_key: r.pix_key, registrado_em: r.registrado_em, registrado_por: (0, userProfileSelect_1.toUserProfile)(r.registrador) }));
    }
    /**
     * Soft delete. Só pessoa sem conta — a linha de quem tem conta segue a
     * filiação. Os anúncios de que ela é responsável saem junto (excluídos,
     * não apagados: `listarAnunciosExcluidos` mostra para auditoria); plantas
     * e produtos artesanais ficam "do grupo".
     */
    static async remover(grupoId, adminId, pessoaId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(adminId, grupoId);
        const row = await this.pessoaAtiva(grupoId, pessoaId);
        if (row.usuario_id) {
            throw new errorHandler_1.ConflictError('Esta pessoa tem conta vinculada — desvincule antes, ou remova o acesso dela pelo quadro de membros');
        }
        const agora = new Date();
        const anunciosExcluidos = await prismaClient_1.prisma.$transaction(async (tx) => {
            await tx.grupoPessoa.update({
                where: { id: pessoaId },
                data: { deleted_at: agora, deleted_by: adminId },
            });
            const alvos = await tx.produtoVenda.findMany({
                where: { responsavel_pessoa_id: pessoaId, grupo_vendedor_id: grupoId, excluido_em: null },
                select: { id: true },
            });
            if (!alvos.length)
                return 0;
            const ids = alvos.map((a) => a.id);
            await tx.produtoVenda.updateMany({
                where: { id: { in: ids } },
                // ativo=false cobre todo filtro público que já existe (vitrine,
                // carrinho, busca); excluido_em é o que separa "excluído" de "pausado".
                data: { ativo: false, excluido_em: agora, excluido_por: adminId, excluido_motivo: exports.MOTIVO_PESSOA_REMOVIDA, updated_at: agora },
            });
            await tx.produtoEvento.createMany({
                data: ids.map((id) => ({ produto_id: id, tipo: 'excluido', detalhe: `${exports.MOTIVO_PESSOA_REMOVIDA}: ${row.nome}`, created_by: adminId })),
            });
            return ids.length;
        });
        return { removed: true, anuncios_excluidos: anunciosExcluidos };
    }
    /**
     * Anúncios excluídos do grupo (auditoria), mais recente primeiro. Gerência
     * do grupo — é o mesmo quadro de quem removeu a pessoa.
     */
    static async listarAnunciosExcluidos(grupoId, viewerId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(viewerId, grupoId);
        const rows = await prismaClient_1.prisma.produtoVenda.findMany({
            where: { grupo_vendedor_id: grupoId, excluido_em: { not: null } },
            orderBy: { excluido_em: 'desc' },
            select: {
                id: true, created_at: true, excluido_em: true, excluido_motivo: true, usuario_vendedor_id: true,
                titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                imagens: { where: { deleted: false }, orderBy: [{ principal: 'desc' }, { ordem: 'asc' }], take: 1, select: { imagem: { select: { imagem_url: true } } } },
                responsavel: { select: responsavelEmbed_1.responsavelEmbedSelect },
                excluidor: { select: userProfileSelect_1.userProfileSelect },
            },
        });
        const vendedorIds = [...new Set(rows.map((r) => r.usuario_vendedor_id).filter((x) => !!x))];
        const vendedores = vendedorIds.length
            ? await prismaClient_1.prisma.usuario.findMany({ where: { id: { in: vendedorIds } }, select: userProfileSelect_1.userProfileSelect })
            : [];
        const porId = new Map(vendedores.map((u) => [u.id, (0, userProfileSelect_1.toUserProfile)(u)]));
        return rows.map((r) => ({
            id: r.id,
            titulo: r.titulos[0]?.titulo ?? null,
            imagem_url: r.imagens[0]?.imagem?.imagem_url ?? null,
            responsavel: (0, responsavelEmbed_1.toResponsavelEmbed)(r.responsavel),
            publicado_por: r.usuario_vendedor_id ? (porId.get(r.usuario_vendedor_id) ?? null) : null,
            excluido_por: (0, userProfileSelect_1.toUserProfile)(r.excluidor),
            excluido_em: r.excluido_em,
            excluido_motivo: r.excluido_motivo,
            created_at: r.created_at,
        }));
    }
    /**
     * Vincula uma conta a uma pessoa sem conta — só de quem JÁ É do grupo.
     *
     * O vínculo põe o nome e a foto da conta como "responsável" em registros e
     * anúncios do grupo e a torna favorecida de repasses. Isso não pode
     * acontecer com a conta de alguém que nunca aceitou fazer parte: antes a
     * gestora ligava qualquer conta na hora e só o convite ficava pendente.
     * Agora, se a conta ainda não é membro, o convite `producao / visualizar`
     * é aberto (fluxo normal) e o vínculo fica para DEPOIS do aceite.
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
        const grupoAlvo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (grupoAlvo?.created_by !== usuarioId && !(await grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, grupoId))) {
            const par = await grupoAuthService_1.GrupoAuthService.resolvePair('producao', 'visualizar');
            try {
                if (par)
                    await grupoMemberService_1.GrupoMemberService.grantAccess({ granterId: adminId, grupoId, targetUserId: usuarioId, funcionalidadeId: par.funcionalidadeId, acessoId: par.acessoId });
            }
            catch (e) {
                // Convite já pendente: segue para o aviso abaixo.
                if (!(e instanceof errorHandler_1.ConflictError))
                    throw e;
            }
            throw new errorHandler_1.ValidationError('Esta conta ainda não faz parte do grupo. Enviamos o convite: assim que a pessoa aceitar, vincule a conta.');
        }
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
     * Anúncio (2026-10-26): a produtora de um produto à venda precisa estar
     * marcada por quem gerencia (`produtora_autorizada`). Vale para a escolha
     * explícita e para a herdada ("automático").
     */
    /** A pessoa está marcada como produtora? (false também para pessoa removida ou de outro grupo.) */
    static async ehProdutoraAutorizada(grupoId, pessoaId) {
        if (!pessoaId)
            return false;
        const p = await prismaClient_1.prisma.grupoPessoa.findFirst({ where: { id: pessoaId, grupo_id: grupoId, deleted_at: null }, select: { produtora_autorizada: true } });
        return !!p?.produtora_autorizada;
    }
    static async exigirProdutoraAutorizada(grupoId, pessoaId) {
        if (!pessoaId)
            return;
        const p = await prismaClient_1.prisma.grupoPessoa.findFirst({
            where: { id: pessoaId, grupo_id: grupoId, deleted_at: null },
            select: { nome: true, produtora_autorizada: true },
        });
        if (!p)
            throw new errorHandler_1.ValidationError('Responsável não é uma pessoa deste grupo');
        if (!p.produtora_autorizada) {
            throw new errorHandler_1.ValidationError(`${p.nome} ainda não está autorizada como produtora neste grupo — quem gerencia marca em Configurações do grupo → Pessoas`);
        }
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
    /** A pessoa ativa deste grupo vinculada à conta (a primeira, se houver mais de uma). */
    static async pessoaIdDoUsuario(grupoId, usuarioId) {
        return (await this.pessoaIdsDoUsuario(grupoId, usuarioId))[0] ?? null;
    }
    /**
     * Pessoas ativas do grupo vinculadas a estas contas, como embed, por
     * `usuario_id` (2026-10-20). Serve de dona de fallback para o anúncio
     * antigo sem responsável: ele é de quem publicou, nunca "do grupo".
     */
    static async embedsPorUsuario(grupoId, usuarioIds) {
        const ids = [...new Set([...usuarioIds].filter((x) => !!x))];
        const out = new Map();
        if (!ids.length)
            return out;
        const rows = await prismaClient_1.prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, usuario_id: { in: ids }, deleted_at: null },
            orderBy: { created_at: 'asc' },
            select: responsavelEmbed_1.responsavelEmbedSelect,
        });
        for (const r of rows)
            if (r.usuario_id && !out.has(r.usuario_id))
                out.set(r.usuario_id, (0, responsavelEmbed_1.toResponsavelEmbed)(r));
        return out;
    }
}
exports.GrupoPessoaService = GrupoPessoaService;
GrupoPessoaService.select = {
    id: true, grupo_id: true, nome: true, pix_key: true, usuario_id: true, produtora_autorizada: true, created_at: true,
    usuario: { select: userProfileSelect_1.userProfileSelect },
};
/** Serialização mínima para embutir em planta/produto/anúncio/lançamento. */
GrupoPessoaService.embedSelect = responsavelEmbed_1.responsavelEmbedSelect;
GrupoPessoaService.toEmbed = responsavelEmbed_1.toResponsavelEmbed;
//# sourceMappingURL=grupoPessoaService.js.map