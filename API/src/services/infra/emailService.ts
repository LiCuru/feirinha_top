import { Resend } from 'resend';
import nodemailer, { type Transporter } from 'nodemailer';
import { nomeDaFeirinha } from '../../utils/nomeDaFeirinha';
import { hostDoSite } from '../../utils/enderecoDoSite';

// ── Transport selection ────────────────────────────────────────────────────

function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function getSmtpTransport(): Transporter | null {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  return nodemailer.createTransport({
    host,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user, pass },
  });
}

function getFrom(): string {
  // Sem SMTP_FROM: o nome desta feirinha e a própria conta de envio (é o
  // remetente que o provedor de e-mail aceita); sem conta em forma de
  // endereço, um noreply@ no domínio do site.
  const configurado = (process.env.SMTP_FROM || '').trim();
  if (configurado) return configurado;
  const conta = (process.env.SMTP_USER || '').trim();
  const endereco = conta.includes('@') ? conta : `noreply@${hostDoSite() || 'localhost'}`;
  return `${nomeDaFeirinha()} <${endereco}>`;
}

/**
 * Sends an email using Resend if RESEND_API_KEY is set, otherwise falls back
 * to SMTP via nodemailer. Throws if neither transport is configured.
 */
async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const resend = getResend();
  if (resend) {
    console.log(`[email] Sending via Resend → to: ${to} | subject: ${subject}`);
    const result = await resend.emails.send({ from: getFrom(), to, subject, html });
    if (result.error) {
      console.error('[email] Resend error:', result.error);
      throw new Error(`Resend error: ${result.error.message}`);
    }
    console.log('[email] Resend sent OK, id:', result.data?.id);
    return;
  }

  const smtp = getSmtpTransport();
  if (smtp) {
    console.log(`[email] Sending via SMTP (${process.env.SMTP_HOST}) → to: ${to} | subject: ${subject}`);
    const info = await smtp.sendMail({ from: getFrom(), to, subject, html });
    console.log('[email] SMTP sent OK, messageId:', info.messageId);
    return;
  }

  console.warn('[email] No email transport configured (set RESEND_API_KEY or SMTP_HOST/USER/PASS). Email skipped. To:', to, '| Subject:', subject);
}

// ── Public send functions ──────────────────────────────────────────────────

export async function sendVerificationEmail(to: string, verifyUrl: string) {
  await sendEmail(
    to,
    `Verifique seu email - ${nomeDaFeirinha()}`,
    `
      <p>Olá!</p>
      <p>Para concluir seu cadastro, por favor <strong>verifique seu email</strong> clicando no botão abaixo:</p>
      <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Verificar Email</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${verifyUrl}">${verifyUrl}</a></p>
      <p>Se você não solicitou este cadastro, ignore esta mensagem.</p>
      <p>Obrigado,<br/>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

/** Escapa o que vai dentro do HTML do e-mail (título e corpo vêm de dados do grupo). */
function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * D53: aviso do app por e-mail (hoje, os de repasse). O mesmo título e corpo
 * do sino, o botão abre a mesma tela que o push abriria, e o rodapé traz o
 * link de descadastro da categoria — sem ele, aviso automático vira spam.
 */
export async function sendAvisoEmail(
  to: string,
  aviso: { titulo: string; corpo: string | null; url: string | null; descadastroUrl: string; categoriaRotulo: string; porque?: string },
) {
  await sendEmail(
    to,
    `${aviso.titulo} - ${nomeDaFeirinha()}`,
    `
      <p><strong>${esc(aviso.titulo)}</strong></p>
      ${aviso.corpo ? `<p>${esc(aviso.corpo)}</p>` : ''}
      ${aviso.url ? `<p><a href="${aviso.url}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Abrir no aplicativo</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${aviso.url}">${aviso.url}</a></p>` : ''}
      <p style="color:#666;font-size:12px">Você recebe este e-mail porque ${esc(aviso.porque ?? 'participa de um grupo que vende')} ${aviso.porque ? 'da' : 'pela'} ${nomeDaFeirinha()}. Os avisos de ${esc(aviso.categoriaRotulo)} continuam no sino do aplicativo. Para não receber mais e-mails sobre ${esc(aviso.categoriaRotulo)}: <a href="${aviso.descadastroUrl}">parar de receber</a>.</p>
      <p>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * 2026-12-20: o pedido foi postado. Dados do pedido (itens, frete, total,
 * endereço), o código de rastreio e o link para acompanhar. Só sai com o
 * código em mãos.
 * Tudo que vem de dado (título do anúncio, nome, endereço) passa por esc().
 */
export async function sendPedidoPostadoEmail(
  to: string,
  p: {
    feitoEm: Date;
    vendedor: string | null;
    itens: Array<{ titulo: string; quantidade: number; rotulo: string | null; subtotal: number | null }>;
    frete: number | null;
    total: number | null;
    servico: string | null;
    endereco: string | null;
    rastreio: string;
    linkRastreio: string;
    url: string;
    descadastroUrl: string;
  },
) {
  const titulo = 'Seu pedido foi postado';
  const data = p.feitoEm.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const celula = 'padding:6px 8px;border-bottom:1px solid #eee';
  const linhas = p.itens.map((i) => `
        <tr>
          <td style="${celula}">${esc(i.titulo)}${i.rotulo ? ` <span style="color:#666">(${esc(i.rotulo)})</span>` : ''}</td>
          <td style="${celula};text-align:center">${i.quantidade}</td>
          <td style="${celula};text-align:right">${i.subtotal != null ? brl(i.subtotal) : ''}</td>
        </tr>`).join('');
  const rastreio = `
      <p><strong>Código de rastreio:</strong> <span style="font-size:18px;font-weight:bold;letter-spacing:1px">${esc(p.rastreio)}</span></p>
      <p><a href="${p.linkRastreio}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Acompanhar a entrega</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${p.linkRastreio}">${p.linkRastreio}</a></p>
      <p style="color:#666;font-size:12px">O rastreio pode levar algumas horas para mostrar a primeira movimentação.</p>`;
  await sendEmail(
    to,
    `${titulo} - ${nomeDaFeirinha()}`,
    `
      <p><strong>${titulo}</strong></p>
      <p>Quem vendeu entregou o seu pedido à transportadora, e ele está a caminho.</p>
      ${rastreio}
      <p><strong>Dados do pedido</strong></p>
      <p>Pedido feito em ${esc(data)}${p.vendedor ? `, vendido por ${esc(p.vendedor)}` : ''}.</p>
      <table style="border-collapse:collapse;width:100%;max-width:520px">
        <tr>
          <th style="${celula};text-align:left">Item</th>
          <th style="${celula};text-align:center">Qtd.</th>
          <th style="${celula};text-align:right">Valor</th>
        </tr>${linhas}
        ${p.frete != null ? `<tr><td style="${celula}" colspan="2">Frete${p.servico ? ` (${esc(p.servico)})` : ''}</td><td style="${celula};text-align:right">${brl(p.frete)}</td></tr>` : ''}
        ${p.total != null ? `<tr><td style="${celula}" colspan="2"><strong>Total</strong></td><td style="${celula};text-align:right"><strong>${brl(p.total)}</strong></td></tr>` : ''}
      </table>
      ${p.endereco ? `<p><strong>Endereço de entrega:</strong> ${esc(p.endereco)}</p>` : ''}
      <p><a href="${p.url}">Ver o pedido no aplicativo</a></p>
      <p style="color:#666;font-size:12px">Você recebe este e-mail porque comprou pela ${nomeDaFeirinha()}. O aviso continua no sino do aplicativo. Para não receber mais e-mails sobre a postagem dos seus pedidos: <a href="${p.descadastroUrl}">parar de receber</a>.</p>
      <p>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  await sendEmail(
    to,
    `Redefinição de senha - ${nomeDaFeirinha()}`,
    `
      <p>Olá!</p>
      <p>Recebemos uma solicitação para <strong>redefinir sua senha</strong>. Se foi você, clique no botão abaixo:</p>
      <p><a href="${resetUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Redefinir Senha</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${resetUrl}">${resetUrl}</a></p>
      <p>Se você não solicitou a redefinição, ignore este email.</p>
      <p>Obrigado,<br/>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

export async function sendTwoFactorOtpEmail(to: string, code: string) {
  await sendEmail(
    to,
    `Código de verificação - ${nomeDaFeirinha()}`,
    `
      <p>Olá!</p>
      <p>Seu código de verificação em duas etapas é:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#4f46e5">${code}</p>
      <p><strong>Este código é válido por 10 minutos e só pode ser usado uma vez.</strong></p>
      <p>Se você não solicitou este código, ignore este email. Sua conta permanece segura.</p>
      <p>Obrigado,<br/>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

export async function sendLoginAlertEmail(
  to: string,
  info: { ip: string | null; userAgent: string | null; timestamp: Date },
) {
  // 2026-10-21: o user-agent vem do corpo do login (deviceInfo.user_agent),
  // ou seja, do atacante quando o acesso não é da dona — sem escape ele
  // enfia um link seu no e-mail legítimo de alerta. esc() em tudo que é dado.
  const when = esc(info.timestamp.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }));
  const ip = esc(info.ip || 'desconhecido');
  const ua = esc((info.userAgent || 'desconhecido').slice(0, 200));

  await sendEmail(
    to,
    `Novo acesso à sua conta - ${nomeDaFeirinha()}`,
    `
      <p>Olá!</p>
      <p>Detectamos um <strong>novo acesso</strong> à sua conta:</p>
      <table style="border-collapse:collapse;margin:12px 0;">
        <tr><td style="padding:4px 12px 4px 0;color:#888">Horário</td><td>${when}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#888">IP</td><td>${ip}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#888">Dispositivo</td><td>${ua}</td></tr>
      </table>
      <p>Se foi você, pode ignorar este email.</p>
      <p>Se <strong>não foi você</strong>, troque sua senha imediatamente e entre em contato com o suporte.</p>
      <p>Obrigado,<br/>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

/**
 * Aviso de senha alterada (2026-10-13): sai em toda troca — pela tela de
 * perfil, pela senha temporária ou pelo link de redefinição. É o que faz a
 * dona da conta perceber uma invasão a tempo: quem não trocou tem o caminho
 * para retomar a conta no próprio e-mail.
 */
export async function sendPasswordChangedEmail(
  to: string,
  info: { ip: string | null; userAgent: string | null; timestamp: Date; origem: 'perfil' | 'temporaria' | 'redefinicao'; recuperarUrl: string },
) {
  const when = esc(info.timestamp.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }));
  const ip = esc(info.ip || 'desconhecido');
  const ua = esc((info.userAgent || 'desconhecido').slice(0, 200));
  const como = {
    perfil:      'pela tela de perfil, com a senha atual',
    temporaria:  'no primeiro acesso com a senha temporária',
    redefinicao: 'pelo link de redefinição enviado por e-mail',
  }[info.origem];

  await sendEmail(
    to,
    `Sua senha foi alterada - ${nomeDaFeirinha()}`,
    `
      <p>Olá!</p>
      <p>A senha da sua conta foi <strong>alterada</strong> ${como}:</p>
      <table style="border-collapse:collapse;margin:12px 0;">
        <tr><td style="padding:4px 12px 4px 0;color:#888">Horário</td><td>${when}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#888">IP</td><td>${ip}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#888">Dispositivo</td><td>${ua}</td></tr>
      </table>
      <p>Se foi você, pode ignorar este email.</p>
      <p>Se <strong>não foi você</strong>, redefina a senha agora mesmo pelo link abaixo — as outras sessões abertas já foram encerradas — e entre em contato com o suporte:</p>
      <p><a href="${info.recuperarUrl}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:6px">Redefinir minha senha</a></p>
      <p>Obrigado,<br/>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

/**
 * Notify a user that an operator reset their password / 2FA. Ensures an
 * admin-initiated credential reset is never silent (BE-04).
 */
export async function sendAdminPasswordResetAlertEmail(to: string) {
  await sendEmail(
    to,
    `Sua senha foi redefinida pelo suporte - ${nomeDaFeirinha()}`,
    `
      <p>Olá!</p>
      <p>Um administrador do ${nomeDaFeirinha()} redefiniu a senha da sua conta e
         gerou uma <strong>senha temporária</strong>. A verificação em duas
         etapas foi desativada e precisará ser reconfigurada por você.</p>
      <p>No próximo acesso, você será solicitado a criar uma nova senha.</p>
      <p>Se <strong>você não solicitou</strong> esta redefinição, entre em
         contato com o suporte imediatamente.</p>
      <p>Obrigado,<br/>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

export async function sendTwoFactorRecoveryEmail(to: string, recoveryUrl: string) {
  await sendEmail(
    to,
    `Recuperação de acesso 2FA - ${nomeDaFeirinha()}`,
    `
      <p>Olá!</p>
      <p>Recebemos uma solicitação para <strong>desativar o 2FA</strong> da sua conta.</p>
      <p>Se foi você, clique no botão abaixo. Você também precisará informar sua <strong>senha</strong> para confirmar:</p>
      <p><a href="${recoveryUrl}" style="display:inline-block;padding:10px 16px;background:#dc2626;color:#fff;text-decoration:none;border-radius:6px">Recuperar acesso — desativar 2FA</a></p>
      <p>Ou copie e cole este link no seu navegador:</p>
      <p><a href="${recoveryUrl}">${recoveryUrl}</a></p>
      <p><strong>Este link é válido por 1 hora e só pode ser usado uma vez.</strong></p>
      <p>Se você não solicitou a recuperação, ignore este email. Sua conta permanece segura.</p>
      <p>Obrigado,<br/>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}

/**
 * Pedido de exclusão de conta registrado (carência de 30 dias, D57). Diz a
 * data e que entrar de novo até lá permite cancelar. E-mail de conta: não
 * tem descadastro.
 */
export async function sendExclusaoAgendadaEmail(to: string, info: { executaEm: Date; loginUrl: string }) {
  const data = info.executaEm.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  await sendEmail(
    to,
    `Sua conta será apagada - ${nomeDaFeirinha()}`,
    `
      <p>Recebemos o seu pedido para apagar a conta.</p>
      <p>Ela será apagada em <strong>${data}</strong>. Até lá, seus anúncios ficam fora da vitrine e a conta não pode ser usada.</p>
      <p>Mudou de ideia? Entre de novo antes dessa data e escolha "Manter minha conta": <a href="${info.loginUrl}">${info.loginUrl}</a></p>
      <p>Depois do apagamento, os dados fiscais ficam guardados por 6 anos e os registros de acesso por 2 anos, por obrigação legal, como explica a Política de Privacidade.</p>
      <p>Equipe ${nomeDaFeirinha()}</p>
    `,
  );
}
