"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.problemasDeConfiguracao = problemasDeConfiguracao;
exports.segredoWebhookOpenFinanceServe = segredoWebhookOpenFinanceServe;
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
const cofre_1 = require("./cofre");
function problemasDeConfiguracao(env = process.env) {
    const exposto = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
    if (!exposto)
        return [];
    const vazio = (nome) => !(env[nome] ?? '').trim();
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
    const r2 = /r2\.cloudflarestorage\.com/i.test(env.SPACES_ENDPOINT ?? '');
    if (r2 && vazio('SPACES_PRIVATE_BUCKET')) {
        problemas.push('SPACES_PRIVATE_BUCKET ausente com R2: comprovantes e documentos de identidade cairiam no bucket público');
    }
    // 2026-10-21: com o Open Finance ligado, o webhook marca pedidos como
    // pagos a quem apresentar o HMAC certo — com o texto de exemplo do
    // exemplo.env.docker como segredo, qualquer um que leu o repositório
    // forja a assinatura.
    if ((env.PAGAMENTO_OPEN_FINANCE_ATIVO ?? '').trim() === 'true' && !segredoWebhookOpenFinanceServe(env.OPEN_FINANCE_WEBHOOK_SEGREDO)) {
        problemas.push('OPEN_FINANCE_WEBHOOK_SEGREDO ausente, curto ou igual ao texto de exemplo: o webhook de pagamento aceitaria assinaturas forjadas (gere com openssl rand -hex 32)');
    }
    // 2026-10-21: com a confirmação pelo banco de quem vende ligada, as
    // credenciais bancárias de terceiros só podem existir cifradas — sem
    // COFRE_CHAVE utilizável a função não sobe. E o banco só chama webhook em
    // https: API_BASE_URL em http deixaria toda ativação falhando.
    if ((env.PIX_BANCO_ATIVO ?? '').trim() === 'true') {
        const p = cofre_1.Cofre.problema(env);
        if (p)
            problemas.push(`${p}: as credenciais bancárias das vendedoras não podem ser guardadas sem cifra (gere com openssl rand -base64 32)`);
        const base = (env.API_BASE_URL || env.PUBLIC_API_URL || '').trim();
        if (!/^https:\/\//i.test(base))
            problemas.push('API_BASE_URL precisa ser https com PIX_BANCO_ATIVO=true: o banco só chama webhook em https');
    }
    return problemas;
}
/**
 * O segredo do webhook serve quando tem pelo menos 32 caracteres e não é o
 * placeholder dos modelos de .env ("troque..."). Usado no boot (acima) e na
 * própria conferência do webhook, que trata segredo imprestável como ausente.
 */
function segredoWebhookOpenFinanceServe(segredo) {
    const s = (segredo ?? '').trim();
    return s.length >= 32 && !/^troque/i.test(s);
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