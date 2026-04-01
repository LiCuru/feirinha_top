"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendVerificationEmail = sendVerificationEmail;
exports.sendPasswordResetEmail = sendPasswordResetEmail;
exports.sendTwoFactorRecoveryEmail = sendTwoFactorRecoveryEmail;
const nodemailer_1 = __importDefault(require("nodemailer"));
function canSendEmail() {
    // Allow disabling via flag or when SMTP_HOST is not configured
    if ((process.env.EMAIL_VERIFY_DISABLED || '').toLowerCase() === 'true')
        return false;
    return Boolean(process.env.SMTP_HOST);
}
const transportConfig = {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: (process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    requireTLS: true,
    auth: process.env.SMTP_USER && process.env.SMTP_PASS ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    } : undefined,
    family: 4,
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const transporter = nodemailer_1.default.createTransport(transportConfig);
async function sendVerificationEmail(to, verifyUrl) {
    if (!canSendEmail()) {
        // eslint-disable-next-line no-console
        console.warn('[email] SMTP not configured or EMAIL_VERIFY_DISABLED=true; skipping email send. Verify URL:', verifyUrl);
        return;
    }
    const from = process.env.SMTP_FROM || 'no-reply@feirinhadaesquina.com';
    const subject = 'Verifique seu email - Feirinha Da Esquina';
    const text = `Olá!

Para concluir seu cadastro, por favor verifique seu email clicando no link abaixo:

${verifyUrl}

Se você não solicitou este cadastro, ignore esta mensagem.

Obrigado,
Equipe Esquerda Compra`;
    const html = `
  <p>Olá!</p>
  <p>Para concluir seu cadastro, por favor <strong>verifique seu email</strong> clicando no botão abaixo:</p>
  <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Verificar Email</a></p>
  <p>Ou copie e cole este link no seu navegador:</p>
  <p><a href="${verifyUrl}">${verifyUrl}</a></p>
  <p>Se você não solicitou este cadastro, ignore esta mensagem.</p>
  <p>Obrigado,<br/>Equipe Feirinha Da Esquina</p>
  `;
    await transporter.sendMail({ from, to, subject, text, html });
}
async function sendPasswordResetEmail(to, resetUrl) {
    if (!canSendEmail()) {
        console.warn('[email] SMTP not configured or EMAIL_VERIFY_DISABLED=true; skipping password reset email. Reset URL:', resetUrl);
        return;
    }
    const from = process.env.SMTP_FROM || 'no-reply@esquerdacompra.com';
    const subject = 'Redefinição de senha - Feirinha da Esquina';
    const text = `Olá!

Recebemos uma solicitação para redefinir sua senha. Se foi você, clique no link abaixo para continuar:

${resetUrl}

Se você não solicitou a redefinição, ignore este email.

Obrigado,
Equipe Feirinha da Esquina`;
    const html = `
  <p>Olá!</p>
  <p>Recebemos uma solicitação para <strong>redefinir sua senha</strong>. Se foi você, clique no botão abaixo:</p>
  <p><a href="${resetUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Redefinir Senha</a></p>
  <p>Ou copie e cole este link no seu navegador:</p>
  <p><a href="${resetUrl}">${resetUrl}</a></p>
  <p>Se você não solicitou a redefinição, ignore este email.</p>
  <p>Obrigado,<br/>Equipe Feirinha da Esquina</p>
  `;
    await transporter.sendMail({ from, to, subject, text, html });
}
async function sendTwoFactorRecoveryEmail(to, recoveryUrl) {
    if (!canSendEmail()) {
        console.warn('[email] SMTP not configured or EMAIL_VERIFY_DISABLED=true; skipping 2FA recovery email. Recovery URL:', recoveryUrl);
        return;
    }
    const from = process.env.SMTP_FROM || 'no-reply@feirinhadaesquina.com';
    const subject = 'Recuperação de acesso 2FA - Feirinha da Esquina';
    const text = `Olá!

Recebemos uma solicitação para desativar a autenticação de dois fatores (2FA) da sua conta.

Se foi você, clique no link abaixo. Você também precisará informar sua senha para confirmar a operação:

${recoveryUrl}

Este link é válido por 1 hora e só pode ser usado uma vez.

Se você não solicitou a recuperação, ignore este email. Sua conta permanece segura.

Obrigado,
Equipe Feirinha da Esquina`;
    const html = `
  <p>Olá!</p>
  <p>Recebemos uma solicitação para <strong>desativar o 2FA</strong> da sua conta.</p>
  <p>Se foi você, clique no botão abaixo. Você também precisará informar sua <strong>senha</strong> para confirmar:</p>
  <p><a href="${recoveryUrl}" style="display:inline-block;padding:10px 16px;background:#dc2626;color:#fff;text-decoration:none;border-radius:6px">Recuperar acesso — desativar 2FA</a></p>
  <p>Ou copie e cole este link no seu navegador:</p>
  <p><a href="${recoveryUrl}">${recoveryUrl}</a></p>
  <p><strong>Este link é válido por 1 hora e só pode ser usado uma vez.</strong></p>
  <p>Se você não solicitou a recuperação, ignore este email. Sua conta permanece segura.</p>
  <p>Obrigado,<br/>Equipe Feirinha da Esquina</p>
  `;
    await transporter.sendMail({ from, to, subject, text, html });
}
//# sourceMappingURL=emailService.js.map