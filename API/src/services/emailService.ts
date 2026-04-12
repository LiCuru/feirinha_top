import { Resend } from 'resend';

function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function getFrom(): string {
  return process.env.SMTP_FROM || 'Feirinha da Esquina <noreply@feirinhadaesquina.com>';
}

export async function sendVerificationEmail(to: string, verifyUrl: string) {
  const resend = getResend();
  if (!resend) {
    console.warn('[email] RESEND_API_KEY not set; skipping email send. Verify URL:', verifyUrl);
    return;
  }

  const verifyResult = await resend.emails.send({
    from: getFrom(),
    to,
    subject: 'Verifique seu email - Feirinha Da Esquina',
    html: `
      <p>Olá!</p>
      <p>Para concluir seu cadastro, por favor <strong>verifique seu email</strong> clicando no botão abaixo:</p>
      <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Verificar Email</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${verifyUrl}">${verifyUrl}</a></p>
      <p>Se você não solicitou este cadastro, ignore esta mensagem.</p>
      <p>Obrigado,<br/>Equipe Feirinha Da Esquina</p>
    `,
  });
  if (verifyResult.error) throw new Error(`Resend error: ${verifyResult.error.message}`);
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  const resend = getResend();
  if (!resend) {
    console.warn('[email] RESEND_API_KEY not set; skipping password reset email. Reset URL:', resetUrl);
    return;
  }

  const result = await resend.emails.send({
    from: getFrom(),
    to,
    subject: 'Redefinição de senha - Feirinha da Esquina',
    html: `
      <p>Olá!</p>
      <p>Recebemos uma solicitação para <strong>redefinir sua senha</strong>. Se foi você, clique no botão abaixo:</p>
      <p><a href="${resetUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Redefinir Senha</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${resetUrl}">${resetUrl}</a></p>
      <p>Se você não solicitou a redefinição, ignore este email.</p>
      <p>Obrigado,<br/>Equipe Feirinha da Esquina</p>
    `,
  });
  if (result.error) throw new Error(`Resend error: ${result.error.message}`);
}

export async function sendTwoFactorOtpEmail(to: string, code: string) {
  const resend = getResend();
  if (!resend) {
    console.warn('[email] RESEND_API_KEY not set; skipping 2FA OTP email. Code:', code);
    return;
  }

  const result = await resend.emails.send({
    from: getFrom(),
    to,
    subject: 'Código de verificação - Feirinha da Esquina',
    html: `
      <p>Olá!</p>
      <p>Seu código de verificação em duas etapas é:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#4f46e5">${code}</p>
      <p><strong>Este código é válido por 10 minutos e só pode ser usado uma vez.</strong></p>
      <p>Se você não solicitou este código, ignore este email. Sua conta permanece segura.</p>
      <p>Obrigado,<br/>Equipe Feirinha da Esquina</p>
    `,
  });
  if (result.error) throw new Error(`Resend error: ${result.error.message}`);
}

export async function sendTwoFactorRecoveryEmail(to: string, recoveryUrl: string) {
  const resend = getResend();
  if (!resend) {
    console.warn('[email] RESEND_API_KEY not set; skipping 2FA recovery email. Recovery URL:', recoveryUrl);
    return;
  }

  const recoveryResult = await resend.emails.send({
    from: getFrom(),
    to,
    subject: 'Recuperação de acesso 2FA - Feirinha da Esquina',
    html: `
      <p>Olá!</p>
      <p>Recebemos uma solicitação para <strong>desativar o 2FA</strong> da sua conta.</p>
      <p>Se foi você, clique no botão abaixo. Você também precisará informar sua <strong>senha</strong> para confirmar:</p>
      <p><a href="${recoveryUrl}" style="display:inline-block;padding:10px 16px;background:#dc2626;color:#fff;text-decoration:none;border-radius:6px">Recuperar acesso — desativar 2FA</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${recoveryUrl}">${recoveryUrl}</a></p>
      <p><strong>Este link é válido por 1 hora e só pode ser usado uma vez.</strong></p>
      <p>Se você não solicitou a recuperação, ignore este email. Sua conta permanece segura.</p>
      <p>Obrigado,<br/>Equipe Feirinha da Esquina</p>
    `,
  });
  if (recoveryResult.error) throw new Error(`Resend error: ${recoveryResult.error.message}`);
}
