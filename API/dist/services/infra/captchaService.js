"use strict";
/**
 * Captcha Verification Service
 * Verifies Cloudflare Turnstile captcha tokens
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyCaptcha = verifyCaptcha;
exports.validateCaptcha = validateCaptcha;
/**
 * O captcha só é dispensado em teste, ou em desenvolvimento SEM chave
 * configurada (máquina local, sem widget). Com chave presente ele vale em
 * qualquer ambiente; em production/staging não existe dispensa.
 */
function captchaDispensado() {
    if (process.env.NODE_ENV === 'test')
        return true;
    return process.env.NODE_ENV === 'development' && !(process.env.TURNSTILE_SECRET_KEY || '').trim();
}
/**
 * Verifies a Cloudflare Turnstile captcha token
 * @param token The captcha token from the frontend
 * @param remoteip Optional IP address of the user
 * @returns Promise<boolean> True if verification successful
 */
async function verifyCaptcha(token, remoteip) {
    const secretKey = (process.env.TURNSTILE_SECRET_KEY || '').trim();
    if (captchaDispensado()) {
        return true;
    }
    // Fora de teste/desenvolvimento, sem chave NÃO HÁ como conferir o captcha —
    // e "não dá para conferir" tem que ser "reprovado", nunca "aprovado". (O
    // boot em production/staging já se recusa a subir sem a chave: configGuard.)
    if (!secretKey) {
        console.error('[captcha] TURNSTILE_SECRET_KEY ausente: verificação recusada (fail-closed)');
        return false;
    }
    try {
        const formData = new URLSearchParams();
        formData.append('secret', secretKey);
        formData.append('response', token);
        if (remoteip) {
            formData.append('remoteip', remoteip);
        }
        const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            body: formData,
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
        });
        const data = await response.json();
        if (!data.success) {
            console.error('Captcha verification failed:', data['error-codes']);
            return false;
        }
        return true;
    }
    catch (error) {
        console.error('Error verifying captcha:', error);
        return false;
    }
}
/**
 * Validates captcha token presence and verifies it
 * @param token The captcha token
 * @param remoteip Optional IP address
 * @returns Promise<{valid: boolean; error?: string}>
 */
async function validateCaptcha(token, remoteip) {
    if (captchaDispensado()) {
        return { valid: true };
    }
    if (!token) {
        return { valid: false, error: 'Verificação de segurança ausente' };
    }
    const isValid = await verifyCaptcha(token, remoteip);
    if (!isValid) {
        return { valid: false, error: 'Verificação de segurança falhou. Por favor, tente novamente' };
    }
    return { valid: true };
}
//# sourceMappingURL=captchaService.js.map