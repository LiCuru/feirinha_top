import { Request, Response } from 'express';
import { handleServiceError, ValidationError } from '../middleware/errorHandler';
import { TwoFactorService } from '../services/auth/twoFactorService';
import { PasswordService } from '../services/auth/passwordService';
import { confirmar, metodosDaConta, temSenha, type MetodoConfirmacao } from '../services/security/confirmacaoEmDuasEtapas';
import { otpPorEmailPermitido, OTP_EMAIL_LIMITE_MSG } from './auth.controllers';

/**
 * Confirmação em duas etapas dentro da sessão (D166, 2026-12-25) e cadastro
 * da primeira senha de quem entrou pelo Google.
 */

/** POST /auth/confirmacao/codigo-por-email — manda o código de 6 dígitos ao e-mail da conta. */
export const pedirCodigoDeConfirmacao = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const usuarioId = String(req.user.id);
        const soEmail = req.body?.so_email === true;
        if (!(await metodosDaConta(usuarioId, soEmail)).includes('email')) {
            res.status(400).json({ error: 'Esta conta confirma pelo aplicativo autenticador.' });
            return;
        }
        if (!otpPorEmailPermitido(usuarioId)) { res.status(429).json({ error: OTP_EMAIL_LIMITE_MSG }); return; }
        await TwoFactorService.emitirOtpPorEmail({ id: usuarioId, email: req.user.email });
        res.status(200).json({ message: 'Código enviado para o seu e-mail.' });
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/confirmacao — confere o código (e a senha) e abre a janela de 10 minutos. */
export const confirmarEmDuasEtapas = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const metodo = req.body?.metodo as MetodoConfirmacao;
        if (metodo !== 'app' && metodo !== 'email') throw new ValidationError('Método de confirmação inválido');
        const codigo = typeof req.body?.codigo === 'string' ? req.body.codigo.trim() : '';
        if (!codigo || codigo.length > 64) throw new ValidationError('Digite o código');
        const senha = typeof req.body?.senhaAtual === 'string' ? req.body.senhaAtual : null;
        const r = await confirmar(req.sessionId, String(req.user.id), { metodo, codigo, senha, soEmail: req.body?.so_email === true });
        res.status(200).json({ ok: true, valida_ate: r.valida_ate });
    } catch (e) { handleServiceError(e, res); }
};

/**
 * POST /auth/senha/cadastrar — a primeira senha de uma conta que só entra
 * pelo Google. A rota já exigiu o código do e-mail (confirmarAntes, soEmail).
 * Conta que já tem senha troca pelo caminho de sempre (/auth/change-password).
 */
export const cadastrarSenha = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const usuarioId = String(req.user.id);
        if (await temSenha(usuarioId)) throw new ValidationError('Esta conta já tem senha. Para trocar, use "Alterar senha".');
        await PasswordService.createPassword(usuarioId, String(req.body.novaSenha));
        res.status(200).json({ message: 'Senha cadastrada. Agora você também pode entrar com e-mail e senha.' });
    } catch (e) { handleServiceError(e, res); }
};
