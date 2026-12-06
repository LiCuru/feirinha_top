import { Request, Response } from 'express';
import { handleServiceError } from '../middleware/errorHandler';
import { federacaoAtiva } from '../services/federacao/federacaoConfig';
import { CatalogoService } from '../services/federacao/catalogoService';

/**
 * GET /federacao/catalogo — público, somente leitura (D116). O que outras
 * feirinhas buscam de tempos em tempos. Com a federação desligada responde
 * 404, como se o endereço não existisse.
 */
export const getCatalogoFederado = async (_req: Request, res: Response): Promise<void> => {
    try {
        if (!federacaoAtiva()) { res.status(404).json({ error: 'Não encontrado' }); return; }
        const catalogo = await CatalogoService.catalogo();
        res.set('Cache-Control', 'public, max-age=300');
        res.json(catalogo);
    } catch (e) { handleServiceError(e, res); }
};

// ── Lista de confiança (moderação da plataforma: `moderacao / gerenciar`) ──
import { FeirinhaConfiadaService } from '../services/federacao/feirinhaConfiadaService';

const idDe = (req: Request): string => String(req.params.feirinhaId ?? '');
const quem = (req: Request, res: Response): string | null => {
    if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return null; }
    return String(req.user.id);
};

export const listarFeirinhasConfiadas = async (_req: Request, res: Response): Promise<void> => {
    try { res.json({ federacao: federacaoAtiva(), feirinhas: await FeirinhaConfiadaService.listar() }); }
    catch (e) { handleServiceError(e, res); }
};

export const adicionarFeirinhaConfiada = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = quem(req, res); if (!userId) return;
        res.status(201).json(await FeirinhaConfiadaService.adicionar(req.body ?? {}, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const atualizarFeirinhaConfiada = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await FeirinhaConfiadaService.atualizar(idDe(req), req.body ?? {})); }
    catch (e) { handleServiceError(e, res); }
};

export const cortarFeirinhaConfiada = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = quem(req, res); if (!userId) return;
        res.json(await FeirinhaConfiadaService.cortar(idDe(req), (req.body ?? {}).motivo, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const religarFeirinhaConfiada = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await FeirinhaConfiadaService.religar(idDe(req))); }
    catch (e) { handleServiceError(e, res); }
};

export const removerFeirinhaConfiada = async (req: Request, res: Response): Promise<void> => {
    try { await FeirinhaConfiadaService.remover(idDe(req)); res.status(204).end(); }
    catch (e) { handleServiceError(e, res); }
};

/** "Buscar agora": a mesma busca do relógio, a pedido. O resultado (ou o erro) volta na resposta. */
export const buscarFeirinhaConfiadaAgora = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await FeirinhaConfiadaService.buscar(idDe(req))); }
    catch (e) { handleServiceError(e, res); }
};

// ── Anúncios de fora: esconder um, ver os escondidos, mostrar de novo ──
import { AnuncioFederadoService } from '../services/federacao/anuncioFederadoService';

export const listarAnunciosDeForaOcultos = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await AnuncioFederadoService.ocultos(idDe(req))); }
    catch (e) { handleServiceError(e, res); }
};

export const ocultarAnuncioDeFora = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = quem(req, res); if (!userId) return;
        res.json(await AnuncioFederadoService.ocultar(String(req.params.anuncioId ?? ''), (req.body ?? {}).motivo, userId));
    } catch (e) { handleServiceError(e, res); }
};

export const mostrarAnuncioDeFora = async (req: Request, res: Response): Promise<void> => {
    try { res.json(await AnuncioFederadoService.mostrar(String(req.params.anuncioId ?? ''))); }
    catch (e) { handleServiceError(e, res); }
};
