"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AfiliacaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const grupoPessoaService_1 = require("../grupo/grupoPessoaService");
const afiliacaoTexto_1 = require("./afiliacaoTexto");
/**
 * Afiliação (2026-10-23): a Feirinha vende a própria assinatura pelo link de
 * quem faz parte do GRUPO DA PLATAFORMA (env GRUPO_PLATAFORMA_ID — o grupo da
 * própria empresa dentro do app).
 *
 *  - Link: `/?v=@slug`. O front guarda a indicação por 30 dias e a manda no
 *    cadastro da conta e na criação de grupo (`indicacao_slug`); aqui ela vira
 *    `indicado_por_usuario_id` — a PRIMEIRA indicação vale, não se troca;
 *    ninguém indica a própria conta nem um grupo que cria.
 *  - Aceite: quem vende aceita o contrato (docs/CONTRATO_AFILIACAO.md) na
 *    versão vigente; sem aceite, ou fora do grupo, a indicação não gera
 *    comissão (a venda interna sai "do grupo").
 *  - A comissão em si é o split do grupo da plataforma (AssinaturaVendaService).
 */
class AfiliacaoService {
    static grupoPlataformaId() {
        const v = process.env.GRUPO_PLATAFORMA_ID?.trim();
        return v || null;
    }
    static ehGrupoPlataforma(grupoId) {
        const p = this.grupoPlataformaId();
        return !!p && p === grupoId;
    }
    /** `@slug` ou `slug` → id da conta indicadora (viva), ou null. */
    static async resolverIndicador(slug) {
        if (typeof slug !== 'string')
            return null;
        const limpo = slug.trim().replace(/^@/, '').toLowerCase();
        if (!limpo || limpo.length > 100)
            return null;
        const u = await prismaClient_1.prisma.usuario.findFirst({
            where: { username_slug: limpo, deleted: false },
            select: { id: true },
        });
        return u?.id ?? null;
    }
    /** No cadastro: grava quem indicou a conta nova (primeira indicação vale; nunca a si mesma). */
    static async registrarIndicacaoUsuario(usuarioId, slug) {
        const indicador = await this.resolverIndicador(slug);
        if (!indicador || indicador === usuarioId)
            return null;
        const atual = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { indicado_por_usuario_id: true } });
        if (!atual || atual.indicado_por_usuario_id)
            return atual?.indicado_por_usuario_id ?? null;
        await prismaClient_1.prisma.usuario.update({ where: { id: usuarioId }, data: { indicado_por_usuario_id: indicador, indicado_em: new Date() } });
        return indicador;
    }
    /** Na criação do grupo: idem; quem cria não indica o próprio grupo. */
    static async registrarIndicacaoGrupo(grupoId, criadorId, slug) {
        const indicador = await this.resolverIndicador(slug);
        if (!indicador || indicador === criadorId)
            return null;
        const atual = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { indicado_por_usuario_id: true } });
        if (!atual || atual.indicado_por_usuario_id)
            return atual?.indicado_por_usuario_id ?? null;
        await prismaClient_1.prisma.grupo.update({ where: { id: grupoId }, data: { indicado_por_usuario_id: indicador, indicado_em: new Date() } });
        return indicador;
    }
    static async aceiteVigente(usuarioId, grupoId) {
        return prismaClient_1.prisma.afiliacaoAceite.findFirst({
            where: { usuario_id: usuarioId, grupo_id: grupoId, versao: this.VERSAO },
            select: { aceito_em: true },
        });
    }
    /** Situação de quem vende, para a tela "Vender a Feirinha" (só no grupo da plataforma, só membro). */
    static async status(usuarioId, grupoId) {
        if (!this.ehGrupoPlataforma(grupoId))
            throw new errorHandler_1.NotFoundError('Afiliação');
        if (!(await grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, grupoId)))
            throw new errorHandler_1.ForbiddenError('Só quem faz parte do grupo da Feirinha vende pelo link');
        const [u, aceite] = await Promise.all([
            prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { username_slug: true } }),
            this.aceiteVigente(usuarioId, grupoId),
        ]);
        return {
            versao: this.VERSAO,
            janela_dias: this.JANELA_DIAS,
            texto: afiliacaoTexto_1.CONTRATO_AFILIACAO_TEXTO,
            aceito: !!aceite,
            aceito_em: aceite?.aceito_em ?? null,
            // Sem @ não há link: a tela pede para definir o @ em Configurações do perfil.
            slug: u?.username_slug ?? null,
        };
    }
    static async aceitar(usuarioId, grupoId, evidencia) {
        if (!this.ehGrupoPlataforma(grupoId))
            throw new errorHandler_1.NotFoundError('Afiliação');
        if (!(await grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, grupoId)))
            throw new errorHandler_1.ForbiddenError('Só quem faz parte do grupo da Feirinha vende pelo link');
        const u = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { username_slug: true } });
        if (!u?.username_slug)
            throw new errorHandler_1.ValidationError('Defina o seu @ em Configurações do perfil antes de aceitar — ele é o seu link');
        if (!(await this.aceiteVigente(usuarioId, grupoId))) {
            await prismaClient_1.prisma.afiliacaoAceite.create({
                data: {
                    usuario_id: usuarioId, grupo_id: grupoId, versao: this.VERSAO,
                    ip: evidencia?.ip?.slice(0, 45) ?? null, user_agent: evidencia?.userAgent?.slice(0, 255) ?? null,
                },
            });
        }
        // A pessoa do grupo (D42) é quem recebe o quinhão: garante que existe e tem conta vinculada.
        await grupoPessoaService_1.GrupoPessoaService.garantirParaMembros(grupoId);
        return this.status(usuarioId, grupoId);
    }
    /**
     * Quem indicou uma conta/grupo pagante, se a indicação ainda gera comissão:
     * aceite vigente + membro do grupo da plataforma + pessoa do grupo. Devolve
     * a pessoa do grupo (responsável da venda interna) ou null ("do grupo").
     */
    static async pessoaIndicadora(alvo) {
        const plataforma = this.grupoPlataformaId();
        if (!plataforma)
            return null;
        let indicador = null;
        if (alvo.grupo_id) {
            indicador = (await prismaClient_1.prisma.grupo.findUnique({ where: { id: alvo.grupo_id }, select: { indicado_por_usuario_id: true } }))?.indicado_por_usuario_id ?? null;
        }
        else if (alvo.usuario_id) {
            indicador = (await prismaClient_1.prisma.usuario.findUnique({ where: { id: alvo.usuario_id }, select: { indicado_por_usuario_id: true } }))?.indicado_por_usuario_id ?? null;
        }
        if (!indicador)
            return null;
        if (!(await this.aceiteVigente(indicador, plataforma)))
            return null;
        if (!(await grupoAuthService_1.GrupoAuthService.isMembro(indicador, plataforma)))
            return null;
        await grupoPessoaService_1.GrupoPessoaService.garantirParaMembros(plataforma);
        return grupoPessoaService_1.GrupoPessoaService.pessoaIdDoUsuario(plataforma, indicador);
    }
}
exports.AfiliacaoService = AfiliacaoService;
/** Versão do contrato. Mudar o texto = nova versão = novo aceite. */
AfiliacaoService.VERSAO = '2026-10-23';
/** Janela do link no front (dias) — documentada no contrato; o back não a impõe. */
AfiliacaoService.JANELA_DIAS = 30;
//# sourceMappingURL=afiliacaoService.js.map