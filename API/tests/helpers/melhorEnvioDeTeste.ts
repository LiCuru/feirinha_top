import { jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { MelhorEnvioService, cifrar, DonoConta, ServicoCotado } from '../../src/services/marketplace/melhorEnvioService';

/**
 * Desde a D117 (2026-12-05) o despacho só existe pela conta do Melhor Envio
 * de quem vende. As suítes que precisam de um pedido de despacho (nota
 * fiscal, vitrine, cadastro fiscal, frete) usam isto para ter uma conta
 * conectada e uma cotação fixa, sem falar com a API deles. A integração de
 * verdade (chamadas, etiqueta, falhas) é coberta em melhorEnvio.test.ts.
 */
const VARS: Record<string, string> = {
    MELHOR_ENVIO_CLIENT_ID: '123',
    MELHOR_ENVIO_CLIENT_SECRET: 'segredo-de-teste',
    MELHOR_ENVIO_REDIRECT_URI: 'https://exemplo.test/melhor-envio/retorno',
    MELHOR_ENVIO_USER_AGENT: 'Teste (teste@exemplo.test)',
    MELHOR_ENVIO_TOKEN_KEY: 'ab'.repeat(32),
    MELHOR_ENVIO_SANDBOX: 'true',
};

/** Liga a integração neste processo de teste (as cinco variáveis). Chamar no beforeAll. */
export function ligarMelhorEnvioDeTeste(): void {
    for (const [k, v] of Object.entries(VARS)) process.env[k] = v;
}

/** Desfaz o ligar. Chamar no afterAll. */
export function desligarMelhorEnvioDeTeste(): void {
    for (const k of Object.keys(VARS)) delete process.env[k];
}

/** Conta conectada e válida para a pessoa ou o grupo (apaga a anterior, se houver). */
export async function conectarMelhorEnvioDeTeste(dono: DonoConta, por: string): Promise<void> {
    const where = 'grupoId' in dono ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId };
    await prisma.melhorEnvioConta.deleteMany({ where });
    await prisma.melhorEnvioConta.create({
        data: {
            ...where,
            access_token_cifrado: cifrar('access-de-teste'),
            refresh_token_cifrado: cifrar('refresh-de-teste'),
            access_expira_em: new Date(Date.now() + 20 * 24 * 3600_000),
            refresh_expira_em: new Date(Date.now() + 40 * 24 * 3600_000),
            conectado_por: por,
        },
    });
}

export async function desconectarMelhorEnvioDeTeste(dono: DonoConta): Promise<void> {
    await prisma.melhorEnvioConta.deleteMany({ where: 'grupoId' in dono ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId } });
}

export const SERVICO_DE_TESTE: ServicoCotado = { id: 1, nome: 'PAC', transportadora: 'Correios', valor: 22.5, prazo_dias: 7, coleta: false };

/**
 * Cotação fixa, sem rede. O jest.config tem restoreMocks: true, então o espião
 * some a cada teste: chamar DENTRO do teste (ou num beforeEach).
 */
export function cotacaoFixaDoMelhorEnvio(servicos: ServicoCotado[] = [SERVICO_DE_TESTE]) {
    return jest.spyOn(MelhorEnvioService, 'cotar').mockResolvedValue(servicos);
}
