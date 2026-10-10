"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.contaExclusaoService = exports.ContaExclusaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const userService_1 = require("./userService");
const sessionServiceSecure_1 = require("../auth/sessionServiceSecure");
const contaExclusaoHistoricoService_1 = require("./contaExclusaoHistoricoService");
/**
 * Exclusão de conta com carência (D57, 2026-10-10).
 *
 * "Apagar minha conta" não apaga na hora: registra o pedido
 * (usuario.exclusao_solicitada_em), encerra as sessões e tira os anúncios da
 * vitrine. Dentro da carência a pessoa pode entrar de novo e cancelar — a
 * sessão só serve para isso (sessionAuth devolve ACCOUNT_DELETION_PENDING no
 * resto). Uma varredura diária executa o apagamento de verdade
 * (UserService.deleteUser) quando o pedido completa a carência.
 *
 * A mesma varredura cuida da RETENÇÃO FISCAL: os dados fiscais de uma conta
 * excluída (cpf/cnpj/IE/MEI/perfil e cadastro_fiscal_historico) ficam 6 anos
 * depois da exclusão e só então são apagados. Prazos declarados na Política de
 * Privacidade, item 5.
 */
function envDias(nome, padrao) {
    const raw = parseInt(process.env[nome] ?? '', 10);
    return Number.isFinite(raw) && raw >= 0 ? raw : padrao;
}
const DIA_MS = 24 * 60 * 60 * 1000;
class ContaExclusaoService {
    constructor() {
        // ── Relógio diário (mesmo shape dos outros cleanup services) ──────────────
        this.interval = null;
    }
    static descreverPedido(solicitadaEm) {
        const executa = new Date(solicitadaEm.getTime() + ContaExclusaoService.CARENCIA_DIAS * DIA_MS);
        const restantes = Math.max(0, Math.ceil((executa.getTime() - Date.now()) / DIA_MS));
        return { solicitada_em: solicitadaEm, executa_em: executa, dias_restantes: restantes };
    }
    static async status(usuarioId) {
        const u = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { exclusao_solicitada_em: true } });
        return u?.exclusao_solicitada_em ? ContaExclusaoService.descreverPedido(u.exclusao_solicitada_em) : null;
    }
    /** Idempotente: pedir de novo não reinicia a contagem. Encerra todas as sessões. */
    static async solicitar(usuarioId, ip = null) {
        const atual = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { exclusao_solicitada_em: true, deleted: true } });
        if (!atual || atual.deleted)
            throw new Error('Conta não encontrada');
        let quando = atual.exclusao_solicitada_em;
        if (!quando) {
            quando = new Date();
            await prismaClient_1.prisma.usuario.update({ where: { id: usuarioId }, data: { exclusao_solicitada_em: quando }, select: { id: true } });
            const pedido = ContaExclusaoService.descreverPedido(quando);
            await contaExclusaoHistoricoService_1.ContaExclusaoHistoricoService.registrar({
                usuarioId, evento: 'exclusao_solicitada', atorId: usuarioId, ip,
                detalhe: `Apagamento marcado para ${pedido.executa_em.toISOString().slice(0, 10)} (carência de ${ContaExclusaoService.CARENCIA_DIAS} dias).`,
                metadata: { executa_em: pedido.executa_em.toISOString() },
            });
        }
        await sessionServiceSecure_1.SecureSessionService.deleteAllUserSessions(usuarioId);
        return ContaExclusaoService.descreverPedido(quando);
    }
    static async cancelar(usuarioId, ip = null) {
        const r = await prismaClient_1.prisma.usuario.updateMany({
            where: { id: usuarioId, deleted: false, exclusao_solicitada_em: { not: null } },
            data: { exclusao_solicitada_em: null },
        });
        if (r.count > 0) {
            await contaExclusaoHistoricoService_1.ContaExclusaoHistoricoService.registrar({ usuarioId, evento: 'exclusao_cancelada', atorId: usuarioId, ip, detalhe: 'A pessoa entrou de novo e escolheu manter a conta.' });
        }
    }
    /** Pedidos que completaram a carência → apagamento (anonimização) de verdade. */
    static async executarPendentes(agora = new Date()) {
        const limite = new Date(agora.getTime() - ContaExclusaoService.CARENCIA_DIAS * DIA_MS);
        const pendentes = await prismaClient_1.prisma.usuario.findMany({
            where: { deleted: false, exclusao_solicitada_em: { not: null, lte: limite } },
            select: { id: true },
        });
        const feitos = [];
        for (const { id } of pendentes) {
            try {
                await userService_1.UserService.deleteUser(id);
                await sessionServiceSecure_1.SecureSessionService.deleteAllUserSessions(id);
                await contaExclusaoHistoricoService_1.ContaExclusaoHistoricoService.registrar({ usuarioId: id, evento: 'exclusao_executada', detalhe: `Varredura diária, carência de ${ContaExclusaoService.CARENCIA_DIAS} dias cumprida.` });
                feitos.push(id);
            }
            catch (e) {
                console.error(`[ContaExclusao] falha ao apagar ${id}:`, e?.message);
            }
        }
        return feitos;
    }
    /**
     * Contas excluídas há mais de RETENCAO_FISCAL_ANOS: apaga o histórico fiscal
     * que ficou por obrigação legal (deleteUser já zerou as colunas vivas e
     * guardou o retrato final lá). O retrato fiscal dentro de cada pedido
     * (compra) é registro da outra parte também e segue o prazo do pedido.
     * Devolve quantas contas foram purgadas.
     */
    static async purgarFiscalExpirado(agora = new Date()) {
        const limite = new Date(agora);
        limite.setFullYear(limite.getFullYear() - ContaExclusaoService.RETENCAO_FISCAL_ANOS);
        const alvo = await prismaClient_1.prisma.usuario.findMany({
            where: { deleted: true, deleted_at: { lte: limite }, cadastro_fiscal_historico: { some: {} } },
            select: { id: true },
        });
        if (alvo.length === 0)
            return 0;
        await prismaClient_1.prisma.cadastroFiscalHistorico.deleteMany({ where: { usuario_id: { in: alvo.map((u) => u.id) } } });
        for (const { id } of alvo) {
            await contaExclusaoHistoricoService_1.ContaExclusaoHistoricoService.registrar({ usuarioId: id, evento: 'fiscal_purgado', detalhe: `Histórico fiscal apagado ${ContaExclusaoService.RETENCAO_FISCAL_ANOS} anos depois da exclusão.` });
        }
        return alvo.length;
    }
    start(intervalMs = DIA_MS) {
        console.log(`🗑️  Starting conta-exclusão sweep (carência ${ContaExclusaoService.CARENCIA_DIAS}d, fiscal ${ContaExclusaoService.RETENCAO_FISCAL_ANOS}a)...`);
        void this.run();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }
    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
    }
    async run() {
        try {
            const feitos = await ContaExclusaoService.executarPendentes();
            if (feitos.length)
                console.log(`🗑️  ${feitos.length} conta(s) apagada(s) após a carência`);
            const fiscal = await ContaExclusaoService.purgarFiscalExpirado();
            if (fiscal)
                console.log(`🗑️  dados fiscais de ${fiscal} conta(s) excluída(s) há mais de ${ContaExclusaoService.RETENCAO_FISCAL_ANOS} anos apagados`);
        }
        catch (e) {
            console.error('🗑️  conta-exclusão sweep failed:', e?.message);
        }
    }
}
exports.ContaExclusaoService = ContaExclusaoService;
/** Carência entre o pedido e o apagamento. */
ContaExclusaoService.CARENCIA_DIAS = envDias('CONTA_EXCLUSAO_CARENCIA_DIAS', 30);
/** Retenção dos dados fiscais de uma conta já excluída, em anos. */
ContaExclusaoService.RETENCAO_FISCAL_ANOS = 6;
exports.contaExclusaoService = new ContaExclusaoService();
//# sourceMappingURL=contaExclusaoService.js.map