import { Request, Response } from 'express';
import { FiscalService } from '../services/fiscal/fiscalService';
import { CompraService } from '../services/marketplace/compraService';
import { ImageService } from '../services/content/imageService';
import { AdminActionLogService } from '../services/security/adminActionLogService';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { handleServiceError } from '../middleware/errorHandler';
import { getClientIP } from '../utils/getClientIP';
import '../middleware/sessionAuth';

// Cadastro fiscal ("qual destes você tem?") — do próprio usuário e do grupo.
// O PUT grava + registra no histórico append-only; o GET devolve os
// documentos crus para o dono/gestor e mascarados para os demais.

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) { res.status(401).json({ error: 'Usuário não autenticado' }); return null; }
    return String(req.user.id);
};

function docsDoBody(b: any) {
    return {
        cnpj: typeof b.cnpj === 'string' ? b.cnpj : null,
        razaoSocial: typeof b.razao_social === 'string' ? b.razao_social : null,
        mei: typeof b.mei === 'boolean' ? b.mei : null,
        inscricaoEstadual: typeof b.inscricao_estadual === 'string' ? b.inscricao_estadual : null,
        inscricaoEstadualUf: typeof b.inscricao_estadual_uf === 'string' ? b.inscricao_estadual_uf : null,
    };
}

export const getMeuCadastroFiscal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await FiscalService.getCadastro({ usuarioId: userId }, { cru: true }));
    } catch (e) { handleServiceError(e, res); }
};

export const putMeuCadastroFiscal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const out = await FiscalService.atualizarCadastro({ usuarioId: userId }, docsDoBody(req.body ?? {}), userId, getClientIP(req) ?? null);
        res.json({ message: 'Cadastro fiscal atualizado', ...out });
    } catch (e) { handleServiceError(e, res); }
};

export const getCadastroFiscalGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = req.params.grupoId;
        await GrupoAuthService.assertCanView(userId, grupoId);
        const cru = await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'perfil', 'gerenciar');
        res.json(await FiscalService.getCadastro({ grupoId }, { cru }));
    } catch (e) { handleServiceError(e, res); }
};

export const putCadastroFiscalGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = req.params.grupoId;
        // perfil/gerenciar (o super-grant) — quem cuida do grupo em si.
        await GrupoAuthService.assertCanManage(userId, grupoId);
        const out = await FiscalService.atualizarCadastro({ grupoId }, docsDoBody(req.body ?? {}), userId, getClientIP(req) ?? null);
        res.json({ message: 'Cadastro fiscal do grupo atualizado', ...out });
    } catch (e) { handleServiceError(e, res); }
};

// ── Nota fiscal no pedido ────────────────────────────────────────────────────

/** POST /auth/compras/:compraId/nota-fiscal — body { chave? } + multipart `file?`. */
export const anexarNotaFiscalCompra = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        let imagemId: string | null = null;
        if (req.file) {
            const imagem = await ImageService.createComprovante({ file: req.file, userId });
            imagemId = imagem.id;
        }
        const chave = typeof req.body?.chave === 'string' ? req.body.chave : null;
        res.json(await ImageService.descartarSeFalhar(imagemId, () => CompraService.anexarNotaFiscal(req.params.compraId, userId, { chave, imagemId })));
    } catch (e) { handleServiceError(e, res); }
};

/** GET /auth/compras/:compraId/nota-fiscal/arquivo — proxy privado. */
export const baixarNotaFiscalCompra = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const arquivo = await CompraService.getNotaFiscalArquivo(req.params.compraId, userId);
        res.setHeader('Content-Type', arquivo.contentType);
        if (arquivo.contentLength) res.setHeader('Content-Length', String(arquivo.contentLength));
        res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="nota-fiscal${arquivo.isPdf ? '.pdf' : ''}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        if (arquivo.buffer) { res.end(arquivo.buffer); return; }
        arquivo.body!.on('error', (err: Error) => {
            console.error('[baixarNotaFiscalCompra] stream error:', err.message);
            if (!res.headersSent) res.status(502).json({ error: 'Falha ao ler a nota do armazenamento' });
            else res.destroy(err);
        });
        arquivo.body!.pipe(res);
    } catch (e) { handleServiceError(e, res); }
};

/** POST /auth/compras/:compraId/solicitar-nota — comprador pede nota (MEI/produtor dispensado). */
export const solicitarNotaFiscalCompra = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await CompraService.solicitarNotaFiscal(req.params.compraId, userId));
    } catch (e) { handleServiceError(e, res); }
};

/**
 * GET /auth/admin/fiscal/operacoes.csv?de=YYYY-MM-DD&ate=YYYY-MM-DD — exportação
 * por período (plano B.5) para o operador; grava admin_action_log.
 */
export const baixarCsvFiscal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const deRaw = String(req.query.de ?? '');
        const ateRaw = String(req.query.ate ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(deRaw) || !/^\d{4}-\d{2}-\d{2}$/.test(ateRaw)) {
            res.status(400).json({ error: 'Informe o período: de=YYYY-MM-DD&ate=YYYY-MM-DD' }); return;
        }
        const de = new Date(`${deRaw}T00:00:00.000-03:00`);
        const ate = new Date(`${ateRaw}T23:59:59.999-03:00`);
        if (Number.isNaN(de.getTime()) || Number.isNaN(ate.getTime()) || de > ate) {
            res.status(400).json({ error: 'Período inválido' }); return;
        }
        const linhas = await CompraService.linhasCsvFiscal(de, ate);
        await AdminActionLogService.record({
            adminId: userId, action: 'fiscal_csv_export', targetType: 'periodo', targetId: `${deRaw}..${ateRaw}`,
            metadata: { linhas: linhas.length }, ipAddress: getClientIP(req) ?? null,
        });
        const cols = linhas.length ? Object.keys(linhas[0]) : ['pedido_id'];
        // Injeção de fórmula: o Excel/LibreOffice executa como fórmula a célula
        // que começa por = + - @ (ou tab/CR). Nome, razão social e nome de
        // grupo são texto de usuário — um "+WEBSERVICE(...)" no nome mandaria
        // CPF/CNPJ das outras linhas para fora quando a moderadora abrisse o
        // arquivo. Texto que começa assim ganha um apóstrofo na frente (vira
        // texto literal); números de verdade (ex.: -12,50) passam intactos.
        const esc = (v: unknown) => {
            let s = String(v ?? '');
            if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
            return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const csv = [cols.join(';'), ...linhas.map((l) => cols.map((c) => esc((l as any)[c])).join(';'))].join('\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="fiscal-operacoes-${deRaw}-${ateRaw}.csv"`);
        res.send('\ufeff' + csv);
    } catch (e) { handleServiceError(e, res); }
};
