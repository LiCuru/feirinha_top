import { Request, Response } from 'express';
import { EspecieService } from '../services/especie/especieService';
import { VariedadeService } from '../services/especie/variedadeService';
import { EspecieUnificacaoService } from '../services/especie/especieUnificacaoService';
import { EspecieProfileService } from '../services/especie/especieProfileService';
import { DiscussaoBotanicaService } from '../services/especie/discussaoBotanicaService';
import { handleServiceError, ForbiddenError } from '../middleware/errorHandler';
import { prisma } from '../prismaClient';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
  if (!req.user) {
    res.status(401).json({ error: 'Usuário não autenticado' });
    return null;
  }
  return String(req.user.id);
};

// ── Espécie ─────────────────────────────────────────────────────────────────

export const searchEspecies = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(await EspecieService.search(q));
  } catch (e) { handleServiceError(e, res); }
};

export const createEspecie = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const { nome_cientifico, nome_popular, familia, genero } = req.body ?? {};
    const created = await EspecieService.create(userId, {
      nome_cientifico,
      nome_popular,
      familia: typeof familia === 'string' ? familia : null,
      genero:  typeof genero  === 'string' ? genero  : null,
    });
    res.status(201).json(created);
  } catch (e) { handleServiceError(e, res); }
};

// ── Variedade ───────────────────────────────────────────────────────────────

export const listVariedadesForEspecie = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json(await VariedadeService.listForEspecie(req.params.especieId, q));
  } catch (e) { handleServiceError(e, res); }
};

export const createVariedade = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const { nome, is_crioula } = req.body ?? {};
    const created = await VariedadeService.create(userId, {
      especie_id: req.params.especieId,
      nome,
      is_crioula: !!is_crioula,
    });
    res.status(201).json(created);
  } catch (e) { handleServiceError(e, res); }
};

// ── Planta admin: species deduplication ─────────────────────────────────────

export const mergeEspecies = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const { especie_duplicada_id, especie_canonica_id, motivo } = req.body ?? {};
    const result = await EspecieUnificacaoService.merge(
      userId,
      typeof especie_duplicada_id === 'string' ? especie_duplicada_id : '',
      typeof especie_canonica_id === 'string' ? especie_canonica_id : '',
      typeof motivo === 'string' ? motivo : null,
    );
    res.status(201).json({ message: 'Espécies unificadas com sucesso', unificacao: result });
  } catch (e) { handleServiceError(e, res); }
};

export const listEspecieUnificacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    res.json(await EspecieUnificacaoService.listHistory());
  } catch (e) { handleServiceError(e, res); }
};

export const desfazerUnificacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const result = await EspecieUnificacaoService.unmerge(userId, req.params.unificacaoId);
    res.json({ message: 'Unificação desfeita com sucesso', unificacao: result });
  } catch (e) { handleServiceError(e, res); }
};

// ── Espécie profile: crowdsourced botanical data ────────────────────────────

export const getEspecieProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    res.json(await EspecieProfileService.getProfile(
      req.params.especieId,
      typeof req.query.variedade_id === 'string' ? req.query.variedade_id : undefined,
      // Phase 5 viewer-region boost. The route is `auth`-gated so userId is
      // always defined here; passing it lets the service look up the
      // viewer's UF and rank entries from the same UF higher.
      userId,
    ));
  } catch (e) { handleServiceError(e, res); }
};

export const listEspecieProfileOpcoes = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await EspecieProfileService.getOpcoes(req.params.categoria));
  } catch (e) { handleServiceError(e, res); }
};

export const getEspecieProfileFotos = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await EspecieProfileService.getFotos(req.params.especieId));
  } catch (e) { handleServiceError(e, res); }
};

export const addEspecieProfileEntry = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const created = await EspecieProfileService.addEntry(
      req.params.categoria, req.params.especieId, userId, req.body ?? {},
    );
    res.status(201).json(created);
  } catch (e) { handleServiceError(e, res); }
};

export const deleteEspecieProfileEntry = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const result = await EspecieProfileService.deleteEntry(
      req.params.categoria, req.params.especieId, req.params.entryId, userId,
    );
    res.json(result);
  } catch (e) { handleServiceError(e, res); }
};

// Credentialed-reviewer endpoints (Phase 4). The route layer gates these with
// `requireGrant('revisor_botanico', 'gerenciar')`, so by the time we land here
// the caller is known to hold the grant.

export const confirmEspecieProfileEntry = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const nota = typeof req.body?.nota === 'string' ? req.body.nota : null;
    const result = await EspecieProfileService.confirmEntry(
      req.params.categoria, req.params.especieId, req.params.entryId, userId, nota,
    );
    res.json(result);
  } catch (e) { handleServiceError(e, res); }
};

export const unconfirmEspecieProfileEntry = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const reason = typeof req.body?.motivo === 'string' ? req.body.motivo : '';
    const result = await EspecieProfileService.unconfirmEntry(
      req.params.categoria, req.params.especieId, req.params.entryId, userId, reason,
    );
    res.json(result);
  } catch (e) { handleServiceError(e, res); }
};

// Phase 6 — botanical discussion. Reads are open to any authenticated user;
// posts require auth; removals require the message author OR moderacao grant.

export const listBotanicalDiscussao = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await DiscussaoBotanicaService.list(
      req.params.especieId,
      req.params.dimensao,
      typeof req.query.regiao === 'string' ? req.query.regiao : null,
    ));
  } catch (e) { handleServiceError(e, res); }
};

export const postBotanicalDiscussao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const result = await DiscussaoBotanicaService.post(
      userId,
      req.params.especieId,
      req.params.dimensao,
      req.body?.regiao ?? null,
      req.body?.corpo,
      req.body?.em_resposta_a ?? null,
    );
    res.status(201).json(result);
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Soft-delete a discussion message. Allowed for:
 *   - the message's own author (retract their own post)
 *   - any user holding the `moderacao / gerenciar` grant (moderation queue)
 *
 * The author check happens here rather than as middleware because the
 * grant check is async and the author identity comes from the DB row.
 */
export const removeBotanicalDiscussao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const status = await DiscussaoBotanicaService.getAuthorAndStatus(req.params.messageId);
    if (!status) {
      res.status(404).json({ error: 'Mensagem não encontrada' });
      return;
    }
    const isAuthor = status.criado_por === userId;
    let isModerator = false;
    if (!isAuthor) {
      // Mirror the requireGrant pattern from adminAuth.ts — we re-check here
      // so an author can remove their own post even without the grant.
      const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
        where: {
          usuario_id: userId,
          funcionalidade: { funcionalidade: 'moderacao' },
          acesso: { acesso: 'gerenciar' },
          deleted_at: null,
        },
        select: { id: true },
      });
      isModerator = grant !== null;
    }
    if (!isAuthor && !isModerator) {
      throw new ForbiddenError('Sem permissão para remover esta mensagem');
    }
    res.json(await DiscussaoBotanicaService.remove(req.params.messageId, userId));
  } catch (e) { handleServiceError(e, res); }
};

