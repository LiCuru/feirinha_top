import { Request, Response } from 'express';
import { TermsService, DOC_MIN_CHARS } from '../services/user/termsService';
import { ActivityLogService } from '../services/security/activityLogService';
import { getClientIP, getClientPort } from '../utils/getClientIP';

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

// ── Sign action ───────────────────────────────────────────────────────────────

/**
 * Um clique aceita Termos de Uso e Política de Privacidade (ou só o que estiver
 * pendente). A evidência (IP, navegador, hash do texto) vai para cada linha.
 */
export async function signDocumentos(req: Request, res: Response): Promise<void> {
  try {
    const { termosId, politicaId } = req.body as { termosId?: string; politicaId?: string };
    if (!termosId && !politicaId) {
      res.status(400).json({ error: 'Informe termosId e/ou politicaId' });
      return;
    }

    let result;
    try {
      result = await TermsService.signDocumentos(
        req.user!.id,
        { termosId, politicaId },
        { ip: getClientIP(req) ?? null, userAgent: req.get('user-agent') ?? null },
      );
    } catch (e: any) {
      if (/não encontrad/.test(String(e?.message))) {
        res.status(404).json({ error: e.message });
        return;
      }
      throw e;
    }

    const touchedTables = [];
    if (result.termos) touchedTables.push({ tableName: 'usuario_termos_de_uso', rowId: result.termos.id, operation: 'create' as const });
    if (result.politica) touchedTables.push({ tableName: 'usuario_politica_de_privacidade', rowId: result.politica.id, operation: 'create' as const });

    await ActivityLogService.logActivity({
      usuarioId: req.user!.id,
      sessaoId: req.sessionId ?? null,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      portaOrigem: getClientPort(req),
      httpMethod: req.method,
      endpoint: req.originalUrl,
      statusCode: 200,
      touchedTables,
    });

    res.json({ ok: true, termos: result.termos, politica: result.politica });
  } catch (error) {
    console.error('Erro ao aceitar documentos:', error);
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
      sessaoId: req.sessionId ?? null,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      portaOrigem: getClientPort(req),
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
      sessaoId: req.sessionId ?? null,
      deviceDetailId: req.deviceDetailId,
      ipAddress: getClientIP(req),
      portaOrigem: getClientPort(req),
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
