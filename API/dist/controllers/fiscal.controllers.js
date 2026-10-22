"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.baixarCsvVendas = exports.baixarCsvFiscal = exports.solicitarNotaFiscalCompra = exports.baixarNotaFiscalCompra = exports.anexarNotaFiscalCompra = exports.putCadastroFiscalGrupo = exports.getCadastroFiscalGrupo = exports.putMeuCadastroFiscal = exports.getMeuCadastroFiscal = void 0;
const fiscalService_1 = require("../services/fiscal/fiscalService");
const compraService_1 = require("../services/marketplace/compraService");
const imageService_1 = require("../services/content/imageService");
const adminActionLogService_1 = require("../services/security/adminActionLogService");
const activityLogService_1 = require("../services/security/activityLogService");
const grupoContexto_1 = require("../middleware/grupoContexto");
const grupoAuthService_1 = require("../services/grupo/grupoAuthService");
const errorHandler_1 = require("../middleware/errorHandler");
const getClientIP_1 = require("../utils/getClientIP");
require("../middleware/sessionAuth");
// Cadastro fiscal ("qual destes você tem?") — do próprio usuário e do grupo.
// O PUT grava + registra no histórico append-only; o GET devolve os
// documentos crus para o dono/gestor e mascarados para os demais.
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
function docsDoBody(b) {
    return {
        cnpj: typeof b.cnpj === 'string' ? b.cnpj : null,
        razaoSocial: typeof b.razao_social === 'string' ? b.razao_social : null,
        mei: typeof b.mei === 'boolean' ? b.mei : null,
        inscricaoEstadual: typeof b.inscricao_estadual === 'string' ? b.inscricao_estadual : null,
        inscricaoEstadualUf: typeof b.inscricao_estadual_uf === 'string' ? b.inscricao_estadual_uf : null,
    };
}
const getMeuCadastroFiscal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await fiscalService_1.FiscalService.getCadastro({ usuarioId: userId }, { cru: true }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getMeuCadastroFiscal = getMeuCadastroFiscal;
const putMeuCadastroFiscal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const out = await fiscalService_1.FiscalService.atualizarCadastro({ usuarioId: userId }, docsDoBody(req.body ?? {}), userId, (0, getClientIP_1.getClientIP)(req) ?? null);
        res.json({ message: 'Cadastro fiscal atualizado', ...out });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.putMeuCadastroFiscal = putMeuCadastroFiscal;
const getCadastroFiscalGrupo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = req.params.grupoId;
        await grupoAuthService_1.GrupoAuthService.assertCanView(userId, grupoId);
        const cru = await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, grupoId, 'perfil', 'gerenciar');
        res.json(await fiscalService_1.FiscalService.getCadastro({ grupoId }, { cru }));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getCadastroFiscalGrupo = getCadastroFiscalGrupo;
const putCadastroFiscalGrupo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = req.params.grupoId;
        // perfil/gerenciar (o super-grant) — quem cuida do grupo em si.
        await grupoAuthService_1.GrupoAuthService.assertCanManage(userId, grupoId);
        const out = await fiscalService_1.FiscalService.atualizarCadastro({ grupoId }, docsDoBody(req.body ?? {}), userId, (0, getClientIP_1.getClientIP)(req) ?? null);
        res.json({ message: 'Cadastro fiscal do grupo atualizado', ...out });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.putCadastroFiscalGrupo = putCadastroFiscalGrupo;
// ── Nota fiscal no pedido ────────────────────────────────────────────────────
/** POST /auth/compras/:compraId/nota-fiscal — body { chave? } + multipart `file?`. */
const anexarNotaFiscalCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        let imagemId = null;
        if (req.file) {
            const imagem = await imageService_1.ImageService.createComprovante({ file: req.file, userId });
            imagemId = imagem.id;
        }
        const chave = typeof req.body?.chave === 'string' ? req.body.chave : null;
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagemId, () => compraService_1.CompraService.anexarNotaFiscal(req.params.compraId, userId, { chave, imagemId })));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.anexarNotaFiscalCompra = anexarNotaFiscalCompra;
/** GET /auth/compras/:compraId/nota-fiscal/arquivo — proxy privado. */
const baixarNotaFiscalCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const arquivo = await compraService_1.CompraService.getNotaFiscalArquivo(req.params.compraId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength)
            res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="nota-fiscal${arquivo.isPdf ? '.pdf' : ''}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        if (arquivo.buffer) {
            res.end(arquivo.buffer);
            return;
        }
        arquivo.body.on('error', (err) => {
            console.error('[baixarNotaFiscalCompra] stream error:', err.message);
            if (!res.headersSent)
                res.status(502).json({ error: 'Falha ao ler a nota do armazenamento' });
            else
                res.destroy(err);
        });
        arquivo.body.pipe(res);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarNotaFiscalCompra = baixarNotaFiscalCompra;
/** POST /auth/compras/:compraId/solicitar-nota — comprador pede nota (MEI/produtor dispensado). */
const solicitarNotaFiscalCompra = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await compraService_1.CompraService.solicitarNotaFiscal(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.solicitarNotaFiscalCompra = solicitarNotaFiscalCompra;
/** `?de=YYYY-MM-DD&ate=YYYY-MM-DD` → janela [de 00:00, ate 23:59:59] em Brasília, ou null com o erro já respondido. */
function periodoDaQuery(req, res) {
    const deRaw = String(req.query.de ?? '');
    const ateRaw = String(req.query.ate ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deRaw) || !/^\d{4}-\d{2}-\d{2}$/.test(ateRaw)) {
        res.status(400).json({ error: 'Informe o período: de=YYYY-MM-DD&ate=YYYY-MM-DD' });
        return null;
    }
    const de = new Date(`${deRaw}T00:00:00.000-03:00`);
    const ate = new Date(`${ateRaw}T23:59:59.999-03:00`);
    if (Number.isNaN(de.getTime()) || Number.isNaN(ate.getTime()) || de > ate) {
        res.status(400).json({ error: 'Período inválido' });
        return null;
    }
    return { de, ate, deRaw, ateRaw };
}
/** Serializa as linhas em CSV (;-separado, UTF-8 com BOM) e responde como download. */
function responderCsv(res, linhas, nomeArquivo) {
    const cols = linhas.length ? Object.keys(linhas[0]) : ['pedido_id'];
    // Injeção de fórmula: o Excel/LibreOffice executa como fórmula a célula
    // que começa por = + - @ (ou tab/CR). Nome, razão social e nome de
    // grupo são texto de usuário — um "+WEBSERVICE(...)" no nome mandaria
    // CPF/CNPJ das outras linhas para fora quando a moderadora abrisse o
    // arquivo. Texto que começa assim ganha um apóstrofo na frente (vira
    // texto literal); números de verdade (ex.: -12,50) passam intactos.
    const esc = (v) => {
        let s = String(v ?? '');
        if (typeof v !== 'number' && /^[=+\-@|\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s))
            s = `'${s}`;
        return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [cols.join(';'), ...linhas.map((l) => cols.map((c) => esc(l[c])).join(';'))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${nomeArquivo}"`);
    res.send('\ufeff' + csv);
}
/**
 * GET /auth/admin/fiscal/operacoes.csv?de=YYYY-MM-DD&ate=YYYY-MM-DD — exportação
 * por período (plano B.5) para o operador; grava admin_action_log.
 */
const baixarCsvFiscal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const periodo = periodoDaQuery(req, res);
        if (!periodo)
            return;
        const { de, ate, deRaw, ateRaw } = periodo;
        const linhas = await compraService_1.CompraService.linhasCsvFiscal(de, ate);
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: userId, action: 'fiscal_csv_export', targetType: 'periodo', targetId: `${deRaw}..${ateRaw}`,
            metadata: { linhas: linhas.length }, ipAddress: (0, getClientIP_1.getClientIP)(req) ?? null,
        });
        responderCsv(res, linhas, `fiscal-operacoes-${deRaw}-${ateRaw}.csv`);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarCsvFiscal = baixarCsvFiscal;
/**
 * GET /auth/compras/vendas.csv?de=&ate= — a versão do vendedor: só as vendas
 * dele (ou do grupo, sob a lente com produtos/visualizar — a mesma permissão
 * que já mostra "Vendas feitas" na tela, com CNPJ do comprador e totais).
 * Fica no log de atividade do usuário, como todo acesso a dado pessoal.
 */
const baixarCsvVendas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'produtos', 'visualizar');
        const periodo = periodoDaQuery(req, res);
        if (!periodo)
            return;
        const { de, ate, deRaw, ateRaw } = periodo;
        const linhas = await compraService_1.CompraService.linhasCsvVendas(userId, grupoId, de, ate);
        await activityLogService_1.ActivityLogService.logActivity({
            usuarioId: userId,
            deviceDetailId: req.deviceDetailId,
            ipAddress: (0, getClientIP_1.getClientIP)(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 200,
            touchedTables: linhas.map((l) => ({ tableName: 'compra', rowId: l.pedido_id, operation: 'findMany' })),
        });
        responderCsv(res, linhas, `vendas-${grupoId ? 'grupo' : 'minhas'}-${deRaw}-${ateRaw}.csv`);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarCsvVendas = baixarCsvVendas;
//# sourceMappingURL=fiscal.controllers.js.map