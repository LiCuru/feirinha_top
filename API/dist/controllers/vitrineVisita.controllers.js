"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getResumoVisitasVitrine = exports.getSerieVisitasDaMinhaVitrine = exports.getVisitasDaMinhaVitrine = exports.registrarVisitaVitrine = void 0;
const vitrineVisitaService_1 = require("../services/marketplace/vitrineVisitaService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
// POST /vitrines/visita — público, sem login: a vitrine é pública e o
// visitante que importa medir é justamente o que chegou pelo link. Responde
// 204 sempre que o corpo é válido; a classificação acontece no serviço. Falha
// de banco vira 500 silencioso para o app (ele não espera a resposta).
const registrarVisitaVitrine = async (req, res) => {
    try {
        const b = req.body;
        await vitrineVisitaService_1.VitrineVisitaService.registrar({
            vitrine_tipo: b.vitrine_tipo,
            vitrine_slug: b.vitrine_slug,
            produto_id: b.produto_id ?? null,
            referrer: b.referrer ?? null,
            host: b.host ?? null,
            utm_source: b.utm_source ?? null,
            utm_medium: b.utm_medium ?? null,
            utm_campaign: b.utm_campaign ?? null,
            visitante_logado: b.visitante_logado === true,
        }, typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.registrarVisitaVitrine = registrarVisitaVitrine;
// GET /auth/vitrines/:tipo/:slug/visitas?dias=30 — a linha "N visitas em 30
// dias · WhatsApp 28 · Instagram 11" que a dona vê na própria vitrine, ao
// lado do Compartilhar. 403 para quem não é dona/gestora; 404 se o slug não
// existe. O app esconde a linha em qualquer resposta que não seja 200.
const getVisitasDaMinhaVitrine = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const tipo = req.params.tipo;
        if (tipo !== 'usuario' && tipo !== 'grupo') {
            res.status(400).json({ error: 'tipo inválido', code: 'VALIDATION_ERROR' });
            return;
        }
        const slug = String(req.params.slug ?? '').trim();
        if (!slug) {
            res.status(400).json({ error: 'slug obrigatório', code: 'VALIDATION_ERROR' });
            return;
        }
        const ok = await vitrineVisitaService_1.VitrineVisitaService.podeVerResumo(tipo, slug, String(req.user.id));
        if (ok === 'nao_encontrado') {
            res.status(404).json({ error: 'Vitrine não encontrada', code: 'NOT_FOUND' });
            return;
        }
        if (ok === 'sem_permissao') {
            res.status(403).json({ error: 'Só quem é dona ou gere a vitrine vê as visitas', code: 'FORBIDDEN' });
            return;
        }
        const dias = typeof req.query.dias === 'string' ? Number(req.query.dias) : 30;
        res.json(await vitrineVisitaService_1.VitrineVisitaService.resumoDaVitrine(tipo, slug, Number.isFinite(dias) ? dias : 30));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getVisitasDaMinhaVitrine = getVisitasDaMinhaVitrine;
// GET /auth/vitrines/:tipo/:slug/visitas/serie?desde=<ms>&ate=<ms> — a série
// por dia e por origem que a dona abre ao tocar na linha de visitas (gráfico,
// tabela por dia e tabela por origem). `desde`/`ate` são epoch em
// milissegundos, os limites exatos dos seletores de data da tela (mesma
// convenção dos repasses); sem `desde` é "Tudo". Mesma permissão da linha.
const instante = (v) => {
    if (typeof v !== 'string' || !v)
        return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? new Date(n) : null;
};
const getSerieVisitasDaMinhaVitrine = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const tipo = req.params.tipo;
        if (tipo !== 'usuario' && tipo !== 'grupo') {
            res.status(400).json({ error: 'tipo inválido', code: 'VALIDATION_ERROR' });
            return;
        }
        const slug = String(req.params.slug ?? '').trim();
        if (!slug) {
            res.status(400).json({ error: 'slug obrigatório', code: 'VALIDATION_ERROR' });
            return;
        }
        const ok = await vitrineVisitaService_1.VitrineVisitaService.podeVerResumo(tipo, slug, String(req.user.id));
        if (ok === 'nao_encontrado') {
            res.status(404).json({ error: 'Vitrine não encontrada', code: 'NOT_FOUND' });
            return;
        }
        if (ok === 'sem_permissao') {
            res.status(403).json({ error: 'Só quem é dona ou gere a vitrine vê as visitas', code: 'FORBIDDEN' });
            return;
        }
        res.json(await vitrineVisitaService_1.VitrineVisitaService.serieDaVitrine(tipo, slug, { desde: instante(req.query.desde), ate: instante(req.query.ate) }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getSerieVisitasDaMinhaVitrine = getSerieVisitasDaMinhaVitrine;
// GET /admin/vitrines/visitas?dias=30 — resumo para o operador (admin).
const getResumoVisitasVitrine = async (req, res) => {
    try {
        const dias = typeof req.query.dias === 'string' ? Number(req.query.dias) : 30;
        res.json(await vitrineVisitaService_1.VitrineVisitaService.resumo(Number.isFinite(dias) ? dias : 30));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getResumoVisitasVitrine = getResumoVisitasVitrine;
//# sourceMappingURL=vitrineVisita.controllers.js.map