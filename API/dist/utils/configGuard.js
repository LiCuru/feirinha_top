"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.problemasDeConfiguracao = problemasDeConfiguracao;
exports.exigirConfiguracaoSegura = exigirConfiguracaoSegura;
/**
 * Trava de configuração do boot (production/staging).
 *
 * Cada item aqui é uma variável cuja AUSÊNCIA (ou presença) fazia a API subir
 * num modo inseguro em silêncio — captcha que aprova tudo, arquivos "privados"
 * num bucket público, pagamento simulado ligado. Num ambiente exposto isso não
 * pode ser um aviso perdido no log: o processo se recusa a subir e diz o que
 * falta. Em development/test nada é exigido.
 *
 * Ver docs/CORRECOES_SEGURANCA_2026-10-06.md (ALT-7, MED-4, MED-21, BAI-6).
 */
function problemasDeConfiguracao(env = process.env) {
    const exposto = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
    if (!exposto)
        return [];
    const vazio = (nome) => !(env[nome] ?? '').trim();
    const ligado = (nome) => (env[nome] ?? '').trim().toLowerCase() === 'true';
    const problemas = [];
    if (vazio('TURNSTILE_SECRET_KEY')) {
        problemas.push('TURNSTILE_SECRET_KEY ausente: o captcha do login não tem como ser conferido');
    }
    if (vazio('FRONTEND_BASE_URL')) {
        problemas.push('FRONTEND_BASE_URL ausente: os links dos e-mails (verificação, redefinição de senha) não têm para onde apontar');
    }
    if (vazio('EMAIL_VERIFY_SECRET')) {
        problemas.push('EMAIL_VERIFY_SECRET ausente: os tokens de verificação de e-mail e da etapa de 2FA não podem ser assinados');
    }
    if (ligado('EFI_FAKE')) {
        problemas.push('EFI_FAKE=true: pagamento simulado não pode estar ligado neste ambiente');
    }
    const r2 = /r2\.cloudflarestorage\.com/i.test(env.SPACES_ENDPOINT ?? '');
    if (r2 && vazio('SPACES_PRIVATE_BUCKET')) {
        problemas.push('SPACES_PRIVATE_BUCKET ausente com R2: comprovantes e documentos de identidade cairiam no bucket público');
    }
    return problemas;
}
/** Chamado antes do listen: em production/staging, configuração insegura derruba o boot. */
function exigirConfiguracaoSegura() {
    const problemas = problemasDeConfiguracao();
    if (problemas.length === 0)
        return;
    console.error('[config] A API não vai subir com esta configuração:');
    for (const p of problemas)
        console.error(`[config]  - ${p}`);
    process.exit(1);
}
//# sourceMappingURL=configGuard.js.map