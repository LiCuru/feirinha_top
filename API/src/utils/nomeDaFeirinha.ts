/**
 * O nome desta instalação nos textos que o SERVIDOR escreve (2026-12-05):
 * e-mails, prévia de link, nome no aplicativo de códigos do 2FA e algumas
 * mensagens. Vem de NOME_DA_FEIRINHA; sem ela, "Feirinha Top".
 *
 * Par de frontend/src/utils/nomeDaFeirinha.ts (VITE_NOME_DA_FEIRINHA), que
 * cuida dos textos das telas: as duas variáveis devem levar o mesmo nome.
 * Os Termos e a Política não usam isto: são documentos, publicados à parte.
 */
export function nomeDaFeirinha(): string {
    return (process.env.NOME_DA_FEIRINHA ?? '').trim().slice(0, 40) || 'Feirinha Top';
}
