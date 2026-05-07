import { Request, Response, NextFunction } from 'express';
import { TermsService } from '../services/user/termsService';

export const requireConsent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }

  try {
    const status = await TermsService.getUserConsentStatus(user.id);

    if (!status.consentRequired) {
      next();
      return;
    }

    if (status.gracePeriodExpired) {
      res.status(403).json({
        error: 'Consentimento obrigatório',
        code: 'CONSENT_REQUIRED',
        details: status,
      });
      return;
    }

    // Within grace period: attach warning but allow the request through.
    res.setHeader('X-Consent-Warning', 'true');
    res.setHeader('X-Consent-Days-Remaining',
      Math.min(
        status.termos.daysRemaining ?? Infinity,
        status.politica.daysRemaining ?? Infinity,
      ).toString(),
    );
    next();
  } catch (error) {
    console.error('Erro ao verificar consentimento:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};
