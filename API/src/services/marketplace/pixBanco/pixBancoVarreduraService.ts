import { CompraService } from '../compraService';
import { PixBancoService } from './pixBancoService';
import { PixBancoAvisoService } from './pixBancoAvisoService';
import type { ConfigPixBanco } from './configPixBanco';
import { conferirLigacaoDasContas } from './pixBancoLigacao';
import { prisma } from '../../../prismaClient';
import { fetchGrupoRefs, fetchUserProfiles } from '../marketplaceUtils';

/**
 * Relógio do Pix conferido pelo banco (D123): a regra vive em
 * CompraService.varrerPixDoBanco; aqui é só o intervalo e o recado de
 * partida no log. Sem nenhuma conta PIX_BANCO_* isto nem liga.
 */
export class PixBancoVarreduraService {
    private interval: NodeJS.Timeout | null = null;
    private rodando = false;

    start(intervalMs: number = 60 * 1000) { // a cada minuto
        void this.anunciar();
        if (!PixBancoService.configurado()) return;
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }

    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('🛑 Bank Pix charge sweep stopped');
        }
    }

    /** Diz no log, na partida, quais contas ligaram — e por que não, as que não ligaram. */
    private async anunciar() {
        if (PixBancoService.configurado() && PixBancoService.somenteWebhook()) {
            console.warn('🏦 Pix pelo banco: MODO DE TESTE DO AVISO (PIX_BANCO_SO_WEBHOOK=true) — o servidor NÃO pergunta ao banco por conta própria (nem de minuto em minuto, nem no "Já paguei"). Só o aviso do banco (webhook) fecha pedido. Tire a linha para voltar ao normal.');
        }
        for (const inv of PixBancoService.invalidas()) {
            console.error(`🏦 Pix pelo banco [${inv.rotulo}] NÃO ligado — configuração incompleta: ${inv.problemas.join('; ')}. Este vendedor segue no Pix manual.`);
        }
        // 2026-12-26: avisa a moderação se a ligação de alguma conta mudou no
        // arquivo de ambiente desde a última partida.
        await conferirLigacaoDasContas(PixBancoService.contas());
        for (const cfg of PixBancoService.contas()) {
            try {
                const est = await PixBancoService.estado(cfg);
                if (!est.ligado) continue; // 'recusado'/'banco_fora' já foram ditos por estado()
                const { tipo, id } = cfg.dono;
                let nome: string | null = null;
                let chaveCadastrada: string | null = null;
                if (tipo === 'grupo') {
                    const grupo = await prisma.grupo.findUnique({ where: { id }, select: { pix_key: true } });
                    if (grupo) { nome = (await fetchGrupoRefs([id])).get(id)?.nome ?? 'sem nome'; chaveCadastrada = grupo.pix_key; }
                } else {
                    const usuario = await prisma.usuario.findUnique({ where: { id }, select: { pix_key: true } });
                    if (usuario) { const p = (await fetchUserProfiles([id])).get(id); nome = p?.nome ?? p?.username_slug ?? 'sem nome'; chaveCadastrada = usuario.pix_key; }
                }
                const quem = tipo === 'grupo' ? 'o grupo' : 'a pessoa';
                if (nome === null) {
                    console.error(`🏦 Pix pelo banco [${cfg.rotulo}]: o id ${id} não é ${tipo === 'grupo' ? 'um grupo' : 'um usuário'} desta feirinha — nenhum pedido vai usar a conta.`);
                    continue;
                }
                console.log(`🏦 Pix pelo banco [${cfg.rotulo}] LIGADO para ${quem} "${nome}"${est.simulador ? ' (Banco de Mentira — nenhum dinheiro de verdade)' : ''}.`);
                if (cfg.webhookSegredo) void this.cadastrarAviso(cfg, 0);
                if ((chaveCadastrada ?? '').trim() !== cfg.chave) {
                    console.warn(`🏦 Pix pelo banco [${cfg.rotulo}]: a chave Pix cadastrada no site é diferente de ${cfg.rotulo}_CHAVE. Quando o banco falhar, o pedido cai no Pix manual na chave CADASTRADA — confira se as duas são da mesma conta.`);
                }
            } catch (e) {
                console.error(`🏦 Pix pelo banco [${cfg.rotulo}]: falha ao conferir a configuração na partida:`, (e as Error).message);
            }
        }
    }

    /**
     * Cadastra no banco o endereço de aviso (webhook) da conta. O banco testa
     * o endereço na hora, e um endereço público recém-criado (túnel de
     * desenvolvimento, DNS novo) pode levar alguns segundos para responder de
     * fora: quando o banco recusa, tenta de novo em 30 s, 90 s e 4 min. Falta
     * de endereço ou de permissão não se resolve esperando, então não repete.
     */
    private static readonly ESPERAS_DO_AVISO_MS = [30_000, 90_000, 240_000];
    private async cadastrarAviso(cfg: ConfigPixBanco, tentativa: number): Promise<void> {
        const r = await PixBancoAvisoService.registrarNoBanco(cfg);
        if (r.resultado === 'registrado') {
            console.log(`🏦 Pix pelo banco [${cfg.rotulo}]: aviso do banco (webhook) cadastrado — o pedido fecha assim que o Pix cair.`);
            return;
        }
        const espera = r.resultado === 'falhou' ? PixBancoVarreduraService.ESPERAS_DO_AVISO_MS[tentativa] : undefined;
        if (espera === undefined) {
            console.warn(`🏦 Pix pelo banco [${cfg.rotulo}]: aviso do banco (webhook) NÃO cadastrado — ${r.detalhe}. A conta segue ligada, conferindo de minuto em minuto.`);
            return;
        }
        console.warn(`🏦 Pix pelo banco [${cfg.rotulo}]: o banco ainda não aceitou o endereço do aviso (webhook) — ${r.detalhe}. Tento de novo em ${Math.round(espera / 1000)} s.`);
        const t = setTimeout(() => { void this.cadastrarAviso(cfg, tentativa + 1); }, espera);
        t.unref?.();
    }

    async run() {
        if (this.rodando) return; // banco lento: não empilha rodadas
        this.rodando = true;
        try {
            const { conferidos, confirmados } = await CompraService.varrerPixDoBanco();
            if (confirmados > 0) console.log(`🏦 ${confirmados} de ${conferidos} cobrança(s) confirmada(s) pelo banco`);
        } catch (error) {
            console.error('🏦 Bank Pix charge sweep failed:', (error as any)?.message || '');
        } finally {
            this.rodando = false;
        }
    }
}

export const pixBancoVarreduraService = new PixBancoVarreduraService();
