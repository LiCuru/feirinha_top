import { Request, Response } from 'express';
import { TermsService, DOC_MIN_CHARS } from '../services/user/termsService';
import { ActivityLogService } from '../services/security/activityLogService';
import { getClientIP } from '../utils/getClientIP';
import { SecureSessionService } from '../services/auth/sessionServiceSecure';

// ── Public / authenticated reads ──────────────────────────────────────────────

export async function getCurrentTermos(req: Request, res: Response): Promise<void> {
  try {
    const termos = await TermsService.getLatestTermos();
    if (!termos) {
      res.status(404).json({ error: 'Nenhum Termos de Uso publicado' });
      return;
    }
    res.json(termos);
  } catch (error) {
    console.error('Erro ao buscar Termos de Uso:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function getCurrentPolitica(req: Request, res: Response): Promise<void> {
  try {
    const politica = await TermsService.getLatestPolitica();
    if (!politica) {
      res.status(404).json({ error: 'Nenhuma Política de Privacidade publicada' });
      return;
    }
    res.json(politica);
  } catch (error) {
    console.error('Erro ao buscar Política de Privacidade:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function getConsentStatus(req: Request, res: Response): Promise<void> {
  try {
    const status = await TermsService.getUserConsentStatus(req.user!.id);
    res.json(status);
  } catch (error) {
    console.error('Erro ao verificar status de consentimento:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function getUserSignedDocs(req: Request, res: Response): Promise<void> {
  try {
    const docs = await TermsService.getUserSignedDocs(req.user!.id);
    res.json(docs);
  } catch (error) {
    console.error('Erro ao buscar documentos assinados:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

// ── Sign actions ──────────────────────────────────────────────────────────────

export async function signTermos(req: Request, res: Response): Promise<void> {
  try {
    const { termosId } = req.body as { termosId?: string };
    if (!termosId) {
      res.status(400).json({ error: 'termosId é obrigatório' });
      return;
    }

    const record = await TermsService.signTermos(req.user!.id, termosId, { ip: getClientIP(req) ?? null, userAgent: req.get('user-agent') ?? null });

    await ActivityLogService.logActivity({
      usuarioId: req.user!.id,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      httpMethod: req.method,
      endpoint: req.originalUrl,
      statusCode: 200,
      touchedTables: [{ tableName: 'usuario_termos_de_uso', rowId: record.id, operation: 'create' }],
    });

    res.json({ ok: true, record });
  } catch (error) {
    console.error('Erro ao assinar Termos de Uso:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function signPolitica(req: Request, res: Response): Promise<void> {
  try {
    const { politicaId } = req.body as { politicaId?: string };
    if (!politicaId) {
      res.status(400).json({ error: 'politicaId é obrigatório' });
      return;
    }

    const record = await TermsService.signPolitica(req.user!.id, politicaId, { ip: getClientIP(req) ?? null, userAgent: req.get('user-agent') ?? null });

    await ActivityLogService.logActivity({
      usuarioId: req.user!.id,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      httpMethod: req.method,
      endpoint: req.originalUrl,
      statusCode: 200,
      touchedTables: [{ tableName: 'usuario_politica_de_privacidade', rowId: record.id, operation: 'create' }],
    });

    res.json({ ok: true, record });
  } catch (error) {
    console.error('Erro ao assinar Política de Privacidade:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

// ── Revoke actions ────────────────────────────────────────────────────────────

export async function revokeTermos(req: Request, res: Response): Promise<void> {
  try {
    const { termosId } = req.body as { termosId?: string };
    if (!termosId) {
      res.status(400).json({ error: 'termosId é obrigatório' });
      return;
    }

    const record = await TermsService.revokeTermos(req.user!.id, termosId);

    await ActivityLogService.logActivity({
      usuarioId: req.user!.id,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      httpMethod: req.method,
      endpoint: req.originalUrl,
      statusCode: 200,
      touchedTables: [{ tableName: 'usuario_termos_de_uso', rowId: record.id, operation: 'create' }],
    });

    await SecureSessionService.revokeAllUserSessions(req.user!.id, req.user!.id);

    res.json({ ok: true, message: 'Consentimento revogado. Todas as sessões foram encerradas.' });
  } catch (error) {
    console.error('Erro ao revogar Termos de Uso:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function revokePolitica(req: Request, res: Response): Promise<void> {
  try {
    const { politicaId } = req.body as { politicaId?: string };
    if (!politicaId) {
      res.status(400).json({ error: 'politicaId é obrigatório' });
      return;
    }

    const record = await TermsService.revokePolitica(req.user!.id, politicaId);

    await ActivityLogService.logActivity({
      usuarioId: req.user!.id,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      httpMethod: req.method,
      endpoint: req.originalUrl,
      statusCode: 200,
      touchedTables: [{ tableName: 'usuario_politica_de_privacidade', rowId: record.id, operation: 'create' }],
    });

    await SecureSessionService.revokeAllUserSessions(req.user!.id, req.user!.id);

    res.json({ ok: true, message: 'Consentimento revogado. Todas as sessões foram encerradas.' });
  } catch (error) {
    console.error('Erro ao revogar Política de Privacidade:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

// ── Admin / Legal: publication history ────────────────────────────────────────

export async function getTermosHistory(req: Request, res: Response): Promise<void> {
  try {
    const history = await TermsService.getTermosHistory();
    res.json(history);
  } catch (error) {
    console.error('Erro ao buscar histórico de Termos de Uso:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function getPoliticaHistory(req: Request, res: Response): Promise<void> {
  try {
    const history = await TermsService.getPoliticaHistory();
    res.json(history);
  } catch (error) {
    console.error('Erro ao buscar histórico de Política de Privacidade:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

// ── Admin: publish new versions ───────────────────────────────────────────────

export async function publishTermos(req: Request, res: Response): Promise<void> {
  try {
    const { text } = req.body as { text?: string };
    if (!text || text.trim().length === 0) {
      res.status(400).json({ error: 'text é obrigatório' });
      return;
    }
    if (text.trim().length < DOC_MIN_CHARS) {
      res.status(400).json({ error: `Texto muito curto (mínimo ${DOC_MIN_CHARS} caracteres)` });
      return;
    }

    const termos = await TermsService.publishTermos(text.trim(), req.user!.id);

    await ActivityLogService.logActivity({
      usuarioId: req.user!.id,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      httpMethod: req.method,
      endpoint: req.originalUrl,
      statusCode: 201,
      touchedTables: [{ tableName: 'termos_de_uso', rowId: termos.id, operation: 'create' }],
    });

    res.status(201).json(termos);
  } catch (error) {
    console.error('Erro ao publicar Termos de Uso:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export async function publishPolitica(req: Request, res: Response): Promise<void> {
  try {
    const { text } = req.body as { text?: string };
    if (!text || text.trim().length === 0) {
      res.status(400).json({ error: 'text é obrigatório' });
      return;
    }
    if (text.trim().length < DOC_MIN_CHARS) {
      res.status(400).json({ error: `Texto muito curto (mínimo ${DOC_MIN_CHARS} caracteres)` });
      return;
    }

    const politica = await TermsService.publishPolitica(text.trim(), req.user!.id);

    await ActivityLogService.logActivity({
      usuarioId: req.user!.id,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      httpMethod: req.method,
      endpoint: req.originalUrl,
      statusCode: 201,
      touchedTables: [{ tableName: 'politica_de_privacidade', rowId: politica.id, operation: 'create' }],
    });

    res.status(201).json(politica);
  } catch (error) {
    console.error('Erro ao publicar Política de Privacidade:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}
