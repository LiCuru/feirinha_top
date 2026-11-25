import { Request, Response } from 'express';
import { getClientIP } from '../utils/getClientIP';
import { ContaAnteriorService } from '../services/user/contaAnteriorService';
import { ContaExclusaoHistoricoService } from '../services/user/contaExclusaoHistoricoService';
import { IdentidadeService } from '../services/user/identidadeService';
import { VendedorAutorizacaoService } from '../services/marketplace/vendedorAutorizacaoService';
import { TesteFechadoService } from '../services/marketplace/testeFechadoService';
import { ImageService } from '../services/content/imageService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    const userId = (req as any).user?.id as string | undefined;
    if (!userId) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return userId;
};

/** Serve um arquivo privado resolvido (mesmo shape dos proxies de comprovante). */
function servirArquivo(res: Response, arquivo: Awaited<ReturnType<typeof ImageService.resolveArquivoPrivado>>, nome: string) {
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="${nome}${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
        console.error('[identidade] stream error:', err.message);
        if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o arquivo do armazenamento' });
        else res.destroy(err);
    });
    arquivo.body!.pipe(res);
}

/**
 * Documento de identidade: upload (bucket privado, pasta documentos/) +
 * vínculo num passo só — o modal da lente chama isto.
 */
export const enviarDocumentoIdentidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
        const imagem = await ImageService.createDocumento({ file: req.file, userId });
        res.json(await ImageService.descartarSeFalhar(imagem.id, () => IdentidadeService.enviar(userId, imagem.id)));
    } catch (e) { handleServiceError(e, res); }
};

/** Estado da própria identidade — o modal da lente decide por aqui. */
export const getIdentidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await IdentidadeService.status(userId));
    } catch (e) { handleServiceError(e, res); }
};

/** Fila da moderação (rota protegida por requireGrant no router). */
export const listIdentidades = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const status = typeof req.query.status === 'string' && ['pendente', 'aprovada', 'rejeitada'].includes(req.query.status)
            ? (req.query.status as 'pendente' | 'aprovada' | 'rejeitada') : 'pendente';
        res.json(await IdentidadeService.listar(status));
    } catch (e) { handleServiceError(e, res); }
};

export const aprovarIdentidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await IdentidadeService.aprovar(req.params.id, userId));
    } catch (e) { handleServiceError(e, res); }
};

/** Moderação liga a conta nova à conta apagada com o mesmo CPF/CNPJ (D57). */
export const vincularContaAnterior = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await IdentidadeService.vincularContaAnterior(req.params.id, userId, getClientIP(req) ?? null));
    } catch (e) { handleServiceError(e, res); }
};

/** Moderação: trilha de exclusão/recuperação de uma conta (D57). */
export const getHistoricoExclusaoUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await ContaExclusaoHistoricoService.listar(req.params.usuarioId));
    } catch (e) { handleServiceError(e, res); }
};

/** A própria pessoa: o que foi recuperado da conta anterior (ou null). */
export const getMinhaContaAnterior = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await ContaAnteriorService.dadosRecuperados(userId));
    } catch (e) { handleServiceError(e, res); }
};

export const rejeitarIdentidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await IdentidadeService.rejeitar(req.params.id, userId, req.body?.motivo ?? ''));
    } catch (e) { handleServiceError(e, res); }
};

/** Arquivo do documento — a autorização (dono ou moderador) é do service. */
export const baixarIdentidadeArquivo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        servirArquivo(res, await IdentidadeService.arquivo(req.params.id, userId), 'documento-identidade');
    } catch (e) { handleServiceError(e, res); }
};

/**
 * Upload de documento da SOLICITAÇÃO de vendedor — mesmo pipeline privado.
 * Substitui o POST /imagens (bucket público) que o fluxo usava: documento de
 * identificação nunca ganha URL pública.
 */
export const enviarDocumentoVendedor = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
        // Teste fechado (D100): quem não foi convidado não chega a enviar documento.
        await TesteFechadoService.exigirPessoaConvidada(userId);
        const imagem = await ImageService.createDocumento({ file: req.file, userId });
        res.status(201).json({ imagem: { id: imagem.id } });
    } catch (e) { handleServiceError(e, res); }
};

/**
 * D95 — POST /auth/vendedor/autorizacao/:autorizacaoId/documento-pedido (multipart: file).
 * A pessoa responde ao pedido da moderação: a foto vai para o bucket privado,
 * entra na solicitação e ela volta para a fila. Se o vínculo falhar, o arquivo é descartado.
 */
export const enviarDocumentoPedidoVendedor = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
        const imagem = await ImageService.createDocumento({ file: req.file, userId });
        const out = await ImageService.descartarSeFalhar(imagem.id, () =>
            VendedorAutorizacaoService.enviarDocumentoPedido(req.params.autorizacaoId, userId, imagem.id));
        res.status(201).json({ id: out.id, status: out.status });
    } catch (e) { handleServiceError(e, res); }
};

/** Arquivo de um documento da solicitação (rota já exige moderacao/gerenciar). */
export const baixarDocumentoVendedor = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        servirArquivo(res, await VendedorAutorizacaoService.documentoArquivo(req.params.id, req.params.docId), 'documento-vendedor');
    } catch (e) { handleServiceError(e, res); }
};
