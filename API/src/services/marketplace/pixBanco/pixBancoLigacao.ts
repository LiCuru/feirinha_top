import crypto from 'crypto';
import { prisma } from '../../../prismaClient';
import type { ConfigPixBanco } from './configPixBanco';
import { moderadores } from '../../security/avisoModeracaoService';
import { NotificacaoService } from '../notificacaoService';

/**
 * Aviso quando a LIGAÇÃO de uma conta ao banco muda entre uma partida e
 * outra (2026-12-26; caminho S5 do mapa de riscos do Pix).
 *
 * A ligação de cada conta (de quem é, em que banco, em que chave) fica no
 * arquivo de ambiente. Quem edita esse arquivo muda para onde o dinheiro das
 * próximas vendas vai. Aqui, a cada partida, o servidor compara a ligação de
 * cada conta com a última que ele registrou; se mudou, avisa a moderação no
 * sino e registra a nova. A primeira vez só registra.
 *
 * O registro mora na trilha da moderação (`moderacao_evento`, alvo
 * `pix_banco`), que só cresce. Guarda o banco (domínio) e um resumo da chave;
 * a chave Pix em si, a credencial e o segredo do aviso não são gravados.
 *
 * Limite: quem alcança o arquivo de ambiente E o banco de dados consegue
 * forjar o registro. Isto pega a troca feita só no arquivo — inclusive a
 * troca honesta que alguém esqueceu de contar.
 */
const ALVO = 'pix_banco';
const ACAO = 'pix_banco_ligacao';

function host(url: string): string {
    try { return new URL(url).hostname.toLowerCase(); } catch { return url.split('/')[0] || url; }
}

/** O que identifica a ligação, em texto legível e sem segredo. */
export function impressaoDaLigacao(c: ConfigPixBanco): string {
    const resumoChave = crypto.createHash('sha256').update(c.chave).digest('hex').slice(0, 12);
    const banco = c.simulador ? 'banco de mentira' : `${host(c.urlApi)} (token: ${host(c.urlToken)})`;
    return `dono: ${c.dono.tipo} · banco: ${banco} · chave: resumo ${resumoChave} · aviso do banco: ${c.webhookSegredo ? 'ligado' : 'desligado'}`;
}

/** Compara cada conta com o último registro. Nunca lança: é aviso, não trava. Devolve quantas mudaram. */
export async function conferirLigacaoDasContas(contas: readonly ConfigPixBanco[]): Promise<number> {
    let mudaram = 0;
    for (const c of contas) {
        try {
            const atual = impressaoDaLigacao(c);
            const ultimo = await prisma.moderacaoEvento.findFirst({
                where: { alvo_tipo: ALVO, alvo_id: c.dono.id, acao: ACAO },
                orderBy: { registrado_em: 'desc' },
                select: { motivo: true },
            });
            if (ultimo?.motivo === atual) continue;
            await prisma.moderacaoEvento.create({ data: { alvo_tipo: ALVO, alvo_id: c.dono.id, acao: ACAO, motivo: atual } });
            if (!ultimo) continue; // primeira vez: só registra
            mudaram++;
            console.warn(`🏦 Pix pelo banco [${c.rotulo}]: a ligação desta conta MUDOU desde a última partida. Antes — ${ultimo.motivo}. Agora — ${atual}. Se ninguém fez essa troca de propósito, desligue a conta e confira o arquivo de ambiente.`);
            for (const mod of await moderadores()) {
                await NotificacaoService.emit({
                    usuarioId: mod,
                    tipo: 'pix_banco_ligacao_mudou',
                    titulo: 'A ligação de uma conta ao banco mudou',
                    corpo: `No arquivo de ambiente, a conta ${c.rotulo} do Pix pelo banco está diferente da última partida do servidor. Antes: ${ultimo.motivo}. Agora: ${atual}. `
                        + 'Se a troca foi feita de propósito por quem instala o servidor, não há nada a fazer. Se ninguém fez, o dinheiro das próximas vendas pode estar indo para outra conta: desligue a conta e confira o arquivo.',
                });
            }
        } catch (e) {
            console.error(`🏦 Pix pelo banco [${c.rotulo}]: não consegui conferir se a ligação mudou —`, (e as Error).message);
        }
    }
    return mudaram;
}
