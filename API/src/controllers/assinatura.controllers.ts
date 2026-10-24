import { Request, Response } from 'express';
import { AssinaturaService, Plano, TipoAssinatura, Situacao, StatusComprovante } from '../services/marketplace/assinaturaService';
import { AssinaturaCobrancaService } from '../services/marketplace/assinaturaCobrancaService';
import { ImageService } from '../services/content/imageService';
import { GrupoService } from '../services/grupo/grupoService';
import { AdminActionLogService } from '../services/security/adminActionLogService';
import { handleServiceError } from '../middleware/errorHandler';
import { getClientIP } from '../utils/getClientIP';

function requireAuth(req: Request, res: Response): string | null {
    const id = req.user?.id;
    if (!id) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return id;
}

/** GET /auth/assinatura/minha — a pessoa + os grupos que ela gerencia. */
export const getMinhaAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const pessoa = await AssinaturaService.resumoPessoa(userId);
        const grupos = (await GrupoService.listMine(userId)).filter((g: any) => g.perfil_gerenciar);
        res.json({ pessoa, grupos: grupos.map((g: any) => ({ id: g.id, nome: g.nome, username_slug: g.username_slug, assinatura: g.assinatura })) });
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/financeiro/assinaturas?situacao= — lista do operador. */
export const listAssinaturas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const s = typeof req.query.situacao === 'string' ? (req.query.situacao as Situacao) : null;
        res.json(await AssinaturaService.listar({ situacao: s }));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/financeiro/assinaturas/historico?usuario_id=|grupo_id= */
export const getAssinaturaHistorico = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const usuarioId = typeof req.query.usuario_id === 'string' ? req.query.usuario_id : null;
        const grupoId = typeof req.query.grupo_id === 'string' ? req.query.grupo_id : null;
        res.json(await AssinaturaService.historico({ usuarioId, grupoId }));
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/financeiro/assinaturas — registra pagamento ou cortesia. */
export const registrarAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const b = req.body ?? {};
        const row = await AssinaturaService.registrar({
            alvo: { usuarioId: b.usuario_id ?? null, grupoId: b.grupo_id ?? null },
            plano: b.plano as Plano, tipo: b.tipo as TipoAssinatura, meses: Number(b.meses),
            valorCentavos: b.valor_centavos ?? null, pixE2e: b.pix_e2e ?? null, motivo: b.motivo ?? null, atorId: userId,
        });
        await AdminActionLogService.record({
            adminId: userId, action: 'assinatura_registrar', targetType: b.grupo_id ? 'grupo' : 'usuario', targetId: b.grupo_id ?? b.usuario_id,
            reason: b.motivo ?? null, metadata: { plano: b.plano, tipo: b.tipo, meses: b.meses, valor_centavos: row.valor_centavos, valido_ate: row.valido_ate }, ipAddress: getClientIP(req) ?? null,
        });
        res.status(201).json(row);
    } catch (e) { handleServiceError(e, res); }
};

// ── Cobrança Pix da mensalidade (2026-10-22) ─────────────────────────────────
// O mesmo caminho do pagamento de um pedido, com a plataforma como favorecida:
// a cob nasce no banco da plataforma, o banco confirma, a assinatura nasce.

function alvoDe(req: Request, userId: string, origem: 'body' | 'query') {
    const fonte: any = origem === 'body' ? (req.body ?? {}) : req.query;
    const grupoId = typeof fonte.grupo_id === 'string' && fonte.grupo_id.trim() ? fonte.grupo_id.trim() : null;
    return grupoId ? { grupoId } : { usuarioId: userId };
}

/** POST /auth/assinatura/cobranca { grupo_id?, meses, plano? } — pede o QR dinâmico. */
export const criarCobrancaAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const b = req.body ?? {};
        const row = await AssinaturaCobrancaService.criar({
            alvo: alvoDe(req, userId, 'body'), atorId: userId, meses: Number(b.meses ?? 1),
            plano: typeof b.plano === 'string' && b.plano ? (b.plano as Plano) : null,
        });
        res.status(201).json(row);
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/assinatura/cobrancas?grupo_id= — a aberta e o histórico (quem paga vê as suas). */
export const listCobrancasAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await AssinaturaCobrancaService.listar(alvoDe(req, userId, 'query'), userId));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/assinatura/cobrancas/:id/situacao — "já caiu?" (confere no banco sob demanda). */
export const situacaoCobrancaAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await AssinaturaCobrancaService.situacao(req.params.id, userId));
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/assinatura/cobrancas/:id/cancelar — desistiu; a cob é removida no banco. */
export const cancelarCobrancaAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await AssinaturaCobrancaService.cancelar(req.params.id, userId));
    } catch (e) { handleServiceError(e, res); }
};

// ── Comprovantes da mensalidade (modelo ANTIGO, 2026-08-25 → 2026-10-22) ────
// A caixa da assinatura não oferece mais o anexo; as rotas ficam para o
// operador conferir o que já foi enviado e para quem ainda tiver um pendente.

/** POST /auth/assinatura/comprovante/arquivo (multipart: file + grupo_id?, meses, plano?, pix_e2e?, observacao?) */
export const enviarComprovanteAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        if (!req.file) { res.status(400).json({ error: 'Nenhum arquivo foi enviado' }); return; }
        const b = req.body ?? {};
        const grupoId = typeof b.grupo_id === 'string' && b.grupo_id.trim() ? b.grupo_id.trim() : null;
        const imagem = await ImageService.createComprovante({ file: req.file, userId });
        const row = await ImageService.descartarSeFalhar(imagem.id, () => AssinaturaService.enviarComprovante({
            alvo: grupoId ? { grupoId } : { usuarioId: userId }, atorId: userId, imagemId: imagem.id,
            meses: Number(b.meses ?? 1), plano: typeof b.plano === 'string' && b.plano ? (b.plano as Plano) : null,
            pixE2e: typeof b.pix_e2e === 'string' ? b.pix_e2e : null, observacao: typeof b.observacao === 'string' ? b.observacao : null,
        }));
        res.status(201).json(row);
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/assinatura/comprovantes?grupo_id= — os meus (ou do grupo que gerencio). */
export const listMeusComprovantesAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = typeof req.query.grupo_id === 'string' && req.query.grupo_id ? req.query.grupo_id : null;
        res.json(await AssinaturaService.meusComprovantes(grupoId ? { grupoId } : { usuarioId: userId }, userId));
    } catch (e) { handleServiceError(e, res); }
};

function servirArquivo(res: Response, arquivo: Awaited<ReturnType<typeof AssinaturaService.getComprovanteArquivo>>, nome: string) {
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="${nome}${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) { res.end(arquivo.buffer); return; }
    arquivo.body!.on('error', (err: Error) => {
        console.error('[comprovanteAssinatura] stream error:', err.message);
        if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler o comprovante do armazenamento' });
        else res.destroy(err);
    });
    arquivo.body!.pipe(res);
}

/** GET /auth/assinatura/comprovantes/:id/arquivo — dono / gestor do grupo. */
export const baixarComprovanteAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        servirArquivo(res, await AssinaturaService.getComprovanteArquivo(req.params.id, userId, false), 'comprovante-mensalidade');
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/financeiro/assinaturas/comprovantes/:id/arquivo — operador (grant na rota). */
export const baixarComprovanteAssinaturaFinanceiro = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        servirArquivo(res, await AssinaturaService.getComprovanteArquivo(req.params.id, userId, true), 'comprovante-mensalidade');
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/financeiro/assinaturas/comprovantes?status= */
export const listComprovantesAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const s = typeof req.query.status === 'string' && req.query.status ? (req.query.status as StatusComprovante) : null;
        res.json(await AssinaturaService.listarComprovantes({ status: s }));
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/financeiro/assinaturas/comprovantes/:id/confirmar */
export const confirmarComprovanteAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const b = req.body ?? {};
        const out = await AssinaturaService.confirmarComprovante(req.params.id, userId, {
            plano: (b.plano as Plano) ?? null, meses: b.meses != null ? Number(b.meses) : null,
            valorCentavos: b.valor_centavos ?? null, pixE2e: b.pix_e2e ?? null, motivo: b.motivo ?? null,
        });
        await AdminActionLogService.record({
            adminId: userId, action: 'assinatura_comprovante_confirmar', targetType: out.comprovante.alvo_tipo, targetId: out.comprovante.alvo_id,
            reason: b.motivo ?? null, metadata: { comprovante_id: req.params.id, assinatura_id: out.assinatura.id, valor_centavos: out.assinatura.valor_centavos, valido_ate: out.assinatura.valido_ate }, ipAddress: getClientIP(req) ?? null,
        });
        res.json(out);
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/financeiro/assinaturas/comprovantes/:id/recusar */
export const recusarComprovanteAssinatura = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const motivo = String(req.body?.motivo ?? '');
        const out = await AssinaturaService.recusarComprovante(req.params.id, userId, motivo);
        await AdminActionLogService.record({
            adminId: userId, action: 'assinatura_comprovante_recusar', targetType: out.alvo_tipo, targetId: out.alvo_id,
            reason: motivo, metadata: { comprovante_id: req.params.id }, ipAddress: getClientIP(req) ?? null,
        });
        res.json(out);
    } catch (e) { handleServiceError(e, res); }
};
