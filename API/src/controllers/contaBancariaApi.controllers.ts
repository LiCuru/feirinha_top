import { Request, Response } from 'express';
import multer from 'multer';
import { ContaBancariaApiService } from '../services/marketplace/pixBanco/contaBancariaApiService';
import { PasswordService } from '../services/auth/passwordService';
import { handleServiceError, ValidationError, UnauthorizedError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

/**
 * Conta da PLATAFORMA com API Pix (2026-10-22): a cobrança de cada mensalidade
 * nasce nela e é confirmada pelo provedor. Rotas /auth/financeiro/conta-bancaria,
 * atrás do grant financeiro/gerenciar (conferido em index.ts). Salvar, ativar e
 * remover exigem a senha. Até 2026-10-26 (D73) este controlador também servia
 * a conta da própria vendedora e do grupo — saiu. Ver contaBancariaApiService.ts.
 */

/** Upload do certificado do banco (.p12/.pfx/.pem), pequeno e em memória. */
export const uploadCertificadoBanco = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 64 * 1024, files: 1, fieldNameSize: 50, fieldSize: 4 * 1024, fields: 12 },
    fileFilter: (_req, file, cb) => {
        const nome = (file.originalname || '').toLowerCase();
        if (!/\.(p12|pfx|pem)$/.test(nome)) {
            return cb(new ValidationError('Envie o certificado do banco: arquivo .p12 (ou .pfx/.pem)'));
        }
        cb(null, true);
    },
});

/**
 * A senha prova que é a dona da sessão, não só alguém com a sessão aberta:
 * quem troca a conta que recebe as mensalidades redireciona dinheiro. Conta
 * sem senha (só Google) não tem o que conferir — passa.
 */
async function exigirSenha(req: Request): Promise<void> {
    const registro = await PasswordService.getLatestPassword(String(req.user!.id));
    if (!registro) return;
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    if (!senha) throw new ValidationError('Informe sua senha para confirmar');
    if (!(await PasswordService.verifyPassword(senha, registro.senha_hash))) throw new UnauthorizedError('Senha incorreta');
}

export const situacaoContaBancaria = async (_req: Request, res: Response): Promise<void> => {
    try {
        res.json(await ContaBancariaApiService.situacao());
    } catch (e) { handleServiceError(e, res); }
};

/** multipart/form-data: banco, ambiente, chave_pix, client_id, client_secret, certificado_senha?, senha + arquivo `certificado`. */
export const salvarContaBancaria = async (req: Request, res: Response): Promise<void> => {
    try {
        await exigirSenha(req);
        const b = req.body ?? {};
        const txt = (k: string) => (typeof b[k] === 'string' ? b[k] : '');
        const arquivo = (req as any).file as Express.Multer.File | undefined;
        const conta = await ContaBancariaApiService.salvar({
            banco: txt('banco'),
            ambiente: txt('ambiente') || 'producao',
            chave_pix: txt('chave_pix'),
            client_id: txt('client_id'),
            client_secret: txt('client_secret'),
            certificado: arquivo?.buffer ?? null,
            certificado_nome: arquivo?.originalname ?? null,
            certificado_senha: txt('certificado_senha') || null,
        }, String(req.user!.id));
        res.json({ message: 'Credenciais salvas. Agora toque em "Testar e ativar".', conta });
        console.log(`[pixBanco] conta da plataforma salva por=${req.user!.id}`);
    } catch (e) { handleServiceError(e, res); }
};

export const ativarContaBancaria = async (req: Request, res: Response): Promise<void> => {
    try {
        await exigirSenha(req);
        const r = await ContaBancariaApiService.ativar();
        res.status(r.ok ? 200 : 422).json({
            ok: r.ok,
            message: r.ok ? 'Conta ativada: as mensalidades passam a ser confirmadas pelo banco.' : 'A ativação não passou — veja as etapas.',
            etapas: r.etapas,
            conta: r.conta,
        });
    } catch (e) { handleServiceError(e, res); }
};

export const removerContaBancaria = async (req: Request, res: Response): Promise<void> => {
    try {
        await exigirSenha(req);
        await ContaBancariaApiService.remover();
        res.json({ message: 'Conta desligada: as credenciais foram apagadas. Ninguém consegue pagar a mensalidade até ligar outra.' });
    } catch (e) { handleServiceError(e, res); }
};

/** Webhook do provedor — público, sem sessão. O token da URL identifica a conta. */
export const webhookPixBanco = async (req: Request, res: Response): Promise<void> => {
    try {
        const token = String(req.params.token ?? '');
        // Mercado Pago (2026-10-26) às vezes manda `?type=payment&data.id=…` na URL com corpo vazio.
        const corpo = { ...(req.query as Record<string, unknown>), ...(req.body && typeof req.body === 'object' ? req.body : {}) };
        const r = await ContaBancariaApiService.receberWebhook(token, corpo);
        res.status(200).json({ ok: true, ...r });
    } catch (e) { handleServiceError(e, res); }
};
