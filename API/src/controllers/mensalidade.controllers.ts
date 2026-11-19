import { Request, Response, NextFunction } from 'express';
import { MensalidadeService } from '../services/marketplace/mensalidadeService';
import { ImageService } from '../services/content/imageService';
import { grupoPlataformaId } from '../services/grupo/plataforma';
import { AdminActionLogService } from '../services/security/adminActionLogService';
import { handleServiceError, ValidationError } from '../middleware/errorHandler';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
import { getClientIP } from '../utils/getClientIP';

// Mensalidade de quem vende (D93). Duas faces:
//   /auth/mensalidade/*             — o cliente (a pessoa, ou quem administra o grupo)
//   /auth/plataforma/mensalidades/* — a operadora (financeiro / gerenciar no grupo da plataforma)

function requireAuth(req: Request, res: Response): string | null {
    const id = req.user?.id;
    if (!id) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return String(id);
}

/** `grupo_id` presente = a mensalidade do grupo; ausente = a da própria pessoa. */
function alvoDe(req: Request, userId: string, origem: 'body' | 'query') {
    const fonte: any = origem === 'body' ? (req.body ?? {}) : req.query;
    const grupoId = typeof fonte.grupo_id === 'string' && fonte.grupo_id.trim() ? fonte.grupo_id.trim() : null;
    if (grupoId && !UUID.test(grupoId)) throw new ValidationError('Grupo inválido');
    return grupoId ? { grupoId } : { usuarioId: userId };
}

/** Guarda das rotas da operadora. 404 para quem não é: a rota não se anuncia. */
export const requireOperadoraMensalidade = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        if (!(await MensalidadeService.ehOperadora(userId))) { res.status(404).json({ error: 'Não encontrado' }); return; }
        next();
    } catch (e) { handleServiceError(e, res); }
};

// ── Cliente ──────────────────────────────────────────────────────────────────

/** GET /auth/mensalidade?grupo_id= — situação, como pagar, comprovantes e períodos. */
export const getMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await MensalidadeService.resumo(alvoDe(req, userId, 'query'), userId));
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/mensalidade/comprovante/arquivo (multipart: file + grupo_id?, observacao?) */
export const enviarComprovanteMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
        const b = req.body ?? {};
        const imagem = await ImageService.createComprovante({ file: req.file, userId });
        const row = await ImageService.descartarSeFalhar(imagem.id, () => MensalidadeService.enviarComprovante({
            alvo: alvoDe(req, userId, 'body'), atorId: userId, imagemId: imagem.id,
            observacao: typeof b.observacao === 'string' ? b.observacao : null,
        }));
        res.status(201).json(row);
    } catch (e) { handleServiceError(e, res); }
};

function servirArquivo(res: Response, arquivo: Awaited<ReturnType<typeof MensalidadeService.getComprovanteArquivo>>) {
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="comprovante-mensalidade${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
        console.error('[comprovanteMensalidade] stream error:', err.message);
        if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
        else res.destroy(err);
    });
    arquivo.body!.pipe(res);
}

/** GET /auth/mensalidade/comprovantes/:id/arquivo — a pessoa / quem administra o grupo. */
export const baixarComprovanteMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        servirArquivo(res, await MensalidadeService.getComprovanteArquivo(req.params.id, userId, false));
    } catch (e) { handleServiceError(e, res); }
};

// ── Operadora ────────────────────────────────────────────────────────────────

/** GET /auth/plataforma/mensalidades/operadora — a tela pergunta se mostra a aba (nunca 403). */
export const souOperadoraMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const operadora = await MensalidadeService.ehOperadora(userId);
        // O id do grupo da plataforma só vai para quem opera: é sob a lente dele que a aba aparece.
        res.json({ operadora, grupo_id: operadora ? grupoPlataformaId() : null });
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/plataforma/mensalidades — preços, fila, clientes e as contas. */
export const getPainelMensalidades = async (_req: Request, res: Response): Promise<void> => {
    try { res.json(await MensalidadeService.painel()); } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/plataforma/mensalidades/comprovantes?status=pendente|conferidos&pagina=&por_pagina= — uma página. */
export const listarComprovantesMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const status = req.query.status === 'conferidos' ? 'conferidos' : 'pendente';
        const num = (v: unknown) => (typeof v === 'string' && /^\d{1,6}$/.test(v) ? Number(v) : undefined);
        res.json(await MensalidadeService.listarComprovantes({ status, pagina: num(req.query.pagina), porPagina: num(req.query.por_pagina) }));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/plataforma/mensalidades/historico?usuario_id=|grupo_id= */
export const getHistoricoMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const usuarioId = typeof req.query.usuario_id === 'string' && req.query.usuario_id ? req.query.usuario_id : null;
        const grupoId = typeof req.query.grupo_id === 'string' && req.query.grupo_id ? req.query.grupo_id : null;
        if ((usuarioId && !UUID.test(usuarioId)) || (grupoId && !UUID.test(grupoId))) throw new ValidationError('Identificador inválido');
        res.json(await MensalidadeService.historico({ usuarioId, grupoId }));
    } catch (e) { handleServiceError(e, res); }
};

/** PUT /auth/plataforma/mensalidades/precos { usuario_centavos, grupo_centavos } */
export const definirPrecosMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const b = req.body ?? {};
        const precos = await MensalidadeService.definirPrecos(userId, { usuarioCentavos: b.usuario_centavos, grupoCentavos: b.grupo_centavos });
        await AdminActionLogService.record({ adminId: userId, action: 'mensalidade_precos', targetType: 'plataforma', targetId: null, reason: null, metadata: precos, ipAddress: getClientIP(req) ?? null });
        res.json(precos);
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/plataforma/mensalidades/cortesia { usuario_id | grupo_id, meses, motivo? } */
export const concederCortesiaMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const b = req.body ?? {};
        const row = await MensalidadeService.concederCortesia(userId, { usuarioId: b.usuario_id ?? null, grupoId: b.grupo_id ?? null }, Number(b.meses), b.motivo ?? null);
        await AdminActionLogService.record({
            adminId: userId, action: 'mensalidade_cortesia', targetType: b.grupo_id ? 'grupo' : 'usuario', targetId: b.grupo_id ?? b.usuario_id,
            reason: b.motivo ?? null, metadata: { meses: row.meses, valido_ate: row.valido_ate, valor_tabela_centavos: row.valor_tabela_centavos }, ipAddress: getClientIP(req) ?? null,
        });
        res.status(201).json(row);
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/plataforma/mensalidades/comprovantes/:id/arquivo */
export const baixarComprovanteMensalidadeOperadora = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        servirArquivo(res, await MensalidadeService.getComprovanteArquivo(req.params.id, userId, true));
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/plataforma/mensalidades/comprovantes/:id/confirmar */
export const confirmarComprovanteMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const out = await MensalidadeService.confirmarComprovante(req.params.id, userId);
        await AdminActionLogService.record({
            adminId: userId, action: 'mensalidade_comprovante_confirmar', targetType: out.comprovante.alvo_tipo, targetId: out.comprovante.alvo_id,
            reason: null, metadata: { comprovante_id: req.params.id, mensalidade_id: out.periodo.id, valor_centavos: out.periodo.valor_centavos, valido_ate: out.periodo.valido_ate }, ipAddress: getClientIP(req) ?? null,
        });
        res.json(out);
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/plataforma/mensalidades/comprovantes/:id/recusar { motivo } */
export const recusarComprovanteMensalidade = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const motivo = String(req.body?.motivo ?? '');
        const out = await MensalidadeService.recusarComprovante(req.params.id, userId, motivo);
        await AdminActionLogService.record({
            adminId: userId, action: 'mensalidade_comprovante_recusar', targetType: out.alvo_tipo, targetId: out.alvo_id,
            reason: motivo, metadata: { comprovante_id: req.params.id }, ipAddress: getClientIP(req) ?? null,
        });
        res.json(out);
    } catch (e) { handleServiceError(e, res); }
};
