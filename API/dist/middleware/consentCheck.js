"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireConsent = void 0;
const termsService_1 = require("../services/user/termsService");
const requireConsent = async (req, res, next) => {
    const user = req.user;
    if (!user) {
        res.status(401).json({ error: 'Não autenticado' });
        return;
    }
    try {
        const status = await termsService_1.TermsService.getUserConsentStatus(user.id);
        if (status.consentRequired) {
            res.status(403).json({
                error: 'Consentimento obrigatório',
                code: 'CONSENT_REQUIRED',
                details: status,
            });
            return;
        }
        next();
    }
    catch (error) {
        console.error('Erro ao verificar consentimento:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.requireConsent = requireConsent;
//# sourceMappingURL=consentCheck.js.map