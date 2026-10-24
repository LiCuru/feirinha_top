import { Request, Response } from 'express';
import multer from 'multer';
import { ContaBancariaApiService, type Dono } from '../services/marketplace/pixBanco/contaBancariaApiService';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { PasswordService } from '../services/auth/passwordService';
import { handleServiceError, ValidationError, UnauthorizedError, ForbiddenError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

/**
 * Conta bancária com API Pix (2026-10-21): confirmação automática do
 * pagamento pelo banco de quem vende. Rotas da pessoa (/auth/conta-bancaria)
 * e do grupo (/auth/grupos/:grupoId/conta-bancaria), mesmo controlador —
 * só muda quem é o dono e quem pode mexer. Ver contaBancariaApiService.ts.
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

async function donoDaRota(req: Request, acao: 'ler' | 'gerir'): Promise<Dono> {
    const userId = String(req.user!.id);
    // A conta da PLATAFORMA (2026-10-22): rota /auth/financeiro/conta-bancaria,
    // atrás do grant financeiro/gerenciar (conferido na rota, em index.ts).
    if (req.path.startsWith('/auth/financeiro/conta-bancaria')) return { plataforma: true };
    const grupoId = typeof req.params.grupoId === 'string' ? req.params.grupoId : null;
    if (!grupoId) return { usuarioId: userId };
    if (acao === 'gerir') {
        await GrupoAuthService.assertCanManage(userId, grupoId);
    } else {
        const pode = (await GrupoAuthService.canManage(userId, grupoId))
            || (await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', 'visualizar'));
        if (!pode) throw new ForbiddenError('Você não tem permissão para ver os dados financeiros deste grupo');
    }
    return { grupoId };
}

/**
 * A senha prova que é a dona da sessão, não só alguém com a sessão aberta:
 * quem troca a conta que recebe as cobranças redireciona dinheiro. Conta sem
 * senha (só Google) não tem o que conferir — passa.
 */
async function exigirSenha(req: Request): Promise<void> {
    const registro = await PasswordService.getLatestPassword(String(req.user!.id));
    if (!registro) return;
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    if (!senha) throw new ValidationError('Informe sua senha para confirmar');
    if (!(await PasswordService.verifyPassword(senha, registro.senha_hash))) throw new UnauthorizedError('Senha incorreta');
}

export const situacaoContaBancaria = async (req: Request, res: Response): Promise<void> => {
    try {
        const dono = await donoDaRota(req, 'ler');
        res.json(await ContaBancariaApiService.situacao(dono));
    } catch (e) { handleServiceError(e, res); }
};

/** multipart/form-data: banco, ambiente, chave_pix, client_id, client_secret, certificado_senha?, senha + arquivo `certificado`. */
export const salvarContaBancaria = async (req: Request, res: Response): Promise<void> => {
    try {
        const dono = await donoDaRota(req, 'gerir');
        await exigirSenha(req);
        const b = req.body ?? {};
        const txt = (k: string) => (typeof b[k] === 'string' ? b[k] : '');
        const arquivo = (req as any).file as Express.Multer.File | undefined;
        const conta = await ContaBancariaApiService.salvar(dono, {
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
        if (dono.plataforma) console.log(`[pixBanco] conta da plataforma salva por=${req.user!.id}`);
    } catch (e) { handleServiceError(e, res); }
};

export const ativarContaBancaria = async (req: Request, res: Response): Promise<void> => {
    try {
        const dono = await donoDaRota(req, 'gerir');
        await exigirSenha(req);
        const r = await ContaBancariaApiService.ativar(dono);
        res.status(r.ok ? 200 : 422).json({
            ok: r.ok,
            message: r.ok
                ? (dono.plataforma ? 'Conta ativada: as mensalidades passam a ser confirmadas pelo banco.' : 'Conta ativada: os pedidos passam a ser confirmados pelo banco.')
                : 'A ativação não passou — veja as etapas.',
            etapas: r.etapas,
            conta: r.conta,
        });
    } catch (e) { handleServiceError(e, res); }
};

export const removerContaBancaria = async (req: Request, res: Response): Promise<void> => {
    try {
        const dono = await donoDaRota(req, 'gerir');
        await exigirSenha(req);
        await ContaBancariaApiService.remover(dono);
        res.json({ message: dono.plataforma
            ? 'Conta desligada: as credenciais foram apagadas. Ninguém consegue pagar a mensalidade até ligar outra.'
            : 'Conta desligada: as credenciais foram apagadas. Os pedidos voltam ao comprovante.' });
    } catch (e) { handleServiceError(e, res); }
};

/** Webhook do banco — público, sem sessão. O token da URL identifica a conta. */
export const webhookPixBanco = async (req: Request, res: Response): Promise<void> => {
    try {
        const token = String(req.params.token ?? '');
        const r = await ContaBancariaApiService.receberWebhook(token, req.body);
        res.status(200).json({ ok: true, ...r });
    } catch (e) { handleServiceError(e, res); }
};

/** "Já caiu?" — situação da cobrança do pedido para a tela do comprador (confere no banco sob demanda). */
export const situacaoPagamentoCompra = async (req: Request, res: Response): Promise<void> => {
    try {
        const { CompraService } = await import('../services/marketplace/compraService');
        res.json(await CompraService.situacaoPagamento(req.params.compraId, String(req.user!.id)));
    } catch (e) { handleServiceError(e, res); }
};
