import { Request, Response } from 'express';
import { FiscalService } from '../services/fiscal/fiscalService';
import { CnpjConsultaService } from '../services/fiscal/cnpjConsultaService';
import { CompraService } from '../services/marketplace/compraService';
import { DimpService, mesDaQuery } from '../services/fiscal/dimpService';
import { ImageService } from '../services/content/imageService';
import { AdminActionLogService } from '../services/security/adminActionLogService';
import { ActivityLogService } from '../services/security/activityLogService';
import { resolveGrupoContexto } from '../middleware/grupoContexto';
import { GrupoAuthService } from '../services/grupo/grupoAuthService';
import { handleServiceError } from '../middleware/errorHandler';
import { getClientIP, getClientPort } from '../utils/getClientIP';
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

// Consulta do CNPJ na Receita para PREENCHER o cadastro fiscal (2026-11-27):
// devolve só nome (sem CPF), MEI e situação. Limite por conta na rota.
export const consultarCnpjParaCadastroFiscal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        res.json(await CnpjConsultaService.paraPreenchimento(req.params.cnpj));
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

/** `?de=YYYY-MM-DD&ate=YYYY-MM-DD` → janela [de 00:00, ate 23:59:59] em Brasília, ou null com o erro já respondido. */
function periodoDaQuery(req: Request, res: Response): { de: Date; ate: Date; deRaw: string; ateRaw: string } | null {
    const deRaw = String(req.query.de ?? '');
    const ateRaw = String(req.query.ate ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deRaw) || !/^\d{4}-\d{2}-\d{2}$/.test(ateRaw)) {
        res.status(400).json({ error: 'Informe o período: de=YYYY-MM-DD&ate=YYYY-MM-DD' }); return null;
    }
    const de = new Date(`${deRaw}T00:00:00.000-03:00`);
    const ate = new Date(`${ateRaw}T23:59:59.999-03:00`);
    if (Number.isNaN(de.getTime()) || Number.isNaN(ate.getTime()) || de > ate) {
        res.status(400).json({ error: 'Período inválido' }); return null;
    }
    return { de, ate, deRaw, ateRaw };
}

/**
 * GET /auth/compras/vendas/resumo-fiscal?ano=YYYY[&formato=csv] — o que entrou
 * mês a mês e no ano (data do pagamento), para a declaração de quem vende.
 * Mesma permissão do CSV das vendas. Só somas: nenhum dado de comprador.
 */
export const resumoFiscalVendas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
        const ano = Number(String(req.query.ano ?? ''));
        if (!Number.isInteger(ano) || ano < 2020 || ano > new Date().getFullYear() + 1) {
            res.status(400).json({ error: 'Ano inválido' }); return;
        }
        const resumo = await CompraService.resumoFiscalVendas(userId, grupoId, ano);
        if (String(req.query.formato ?? '') !== 'csv') { res.json(resumo); return; }
        const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
        const br = (n: number) => n.toFixed(2).replace('.', ',');
        const linha = (rotulo: string, m: typeof resumo.total) => ({
            mes: rotulo, vendas_pagas: m.vendas, produtos: br(m.produtos), frete: br(m.frete), recebido: br(m.recebido),
            vendas_devolvidas: m.devolvidas, devolvido: br(m.devolvido), liquido: br(m.liquido),
        });
        responderCsv(res, [...resumo.meses.map((m) => linha(MESES[m.mes - 1], m)), linha(`total de ${ano}`, resumo.total)],
            `resumo-vendas-${grupoId ? 'grupo' : 'minhas'}-${ano}.csv`);
    } catch (e) { handleServiceError(e, res); }
};

/** Serializa as linhas em CSV (;-separado, UTF-8 com BOM) e responde como download. */
function responderCsv(res: Response, linhas: Array<Record<string, unknown>>, nomeArquivo: string): void {
    const cols = linhas.length ? Object.keys(linhas[0]) : ['pedido_id'];
    // Injeção de fórmula: o Excel/LibreOffice executa como fórmula a célula
    // que começa por = + - @ (ou tab/CR). Nome, razão social e nome de
    // grupo são texto de usuário — um "+WEBSERVICE(...)" no nome mandaria
    // CPF/CNPJ das outras linhas para fora quando a moderadora abrisse o
    // arquivo. Texto que começa assim ganha um apóstrofo na frente (vira
    // texto literal); números de verdade (ex.: -12,50) passam intactos.
    const esc = (v: unknown) => {
        let s = String(v ?? '');
        if (typeof v !== 'number' && /^[=+\-@|\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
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
export const baixarCsvFiscal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const periodo = periodoDaQuery(req, res); if (!periodo) return;
        const { de, ate, deRaw, ateRaw } = periodo;
        const linhas = await CompraService.linhasCsvFiscal(de, ate);
        await AdminActionLogService.record({
            adminId: userId, action: 'fiscal_csv_export', targetType: 'periodo', targetId: `${deRaw}..${ateRaw}`,
            metadata: { linhas: linhas.length }, ipAddress: getClientIP(req) ?? null,
        });
        responderCsv(res, linhas, `fiscal-operacoes-${deRaw}-${ateRaw}.csv`);
    } catch (e) { handleServiceError(e, res); }
};

/**
 * GET /auth/plataforma/dimp/previa?mes=AAAA-MM — o que entraria na DIMP do mês
 * (totais, estados com venda, o que falta). Não devolve CPF nem CNPJ de ninguém.
 */
export const previaDimp = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const { ano, mes } = mesDaQuery(req.query.mes);
        res.json(await DimpService.previa(ano, mes));
    } catch (e) { handleServiceError(e, res); }
};

/**
 * GET /auth/plataforma/dimp/arquivo?mes=AAAA-MM&uf=PR — o arquivo da DIMP de um
 * estado (texto no leiaute versão 10, Latin-1). Traz CPF/CNPJ de quem vendeu e
 * de quem comprou: cada download grava admin_action_log, como o CSV fiscal.
 */
export const baixarDimp = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const { ano, mes } = mesDaQuery(req.query.mes);
        const uf = String(req.query.uf ?? '').toUpperCase();
        const arq = await DimpService.arquivo(uf, ano, mes);
        await AdminActionLogService.record({
            adminId: userId, action: 'dimp_export', targetType: 'periodo', targetId: `${ano}-${String(mes).padStart(2, '0')}/${uf}`,
            metadata: { vendas: arq.vendas, finalidade: arq.finalidade }, ipAddress: getClientIP(req) ?? null,
        });
        res.setHeader('Content-Type', 'text/plain; charset=iso-8859-1');
        res.setHeader('Content-Disposition', `attachment; filename="${arq.nome}"`);
        res.send(arq.conteudo);
    } catch (e) { handleServiceError(e, res); }
};

/**
 * GET /auth/compras/vendas.csv?de=&ate= — a versão do vendedor: só as vendas
 * dele (ou do grupo, sob a lente com produtos/visualizar — a mesma permissão
 * que já mostra "Vendas feitas" na tela, com CNPJ do comprador e totais).
 * Fica no log de atividade do usuário, como todo acesso a dado pessoal.
 */
export const baixarCsvVendas = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res); if (!userId) return;
        const grupoId = await resolveGrupoContexto(req, userId, 'produtos', 'visualizar');
        const periodo = periodoDaQuery(req, res); if (!periodo) return;
        const { de, ate, deRaw, ateRaw } = periodo;
        const linhas = await CompraService.linhasCsvVendas(userId, grupoId, de, ate);
        await ActivityLogService.logActivity({
            usuarioId: userId,
            sessaoId: req.sessionId ?? null,
            deviceDetailId: req.deviceDetailId,
            ipAddress: getClientIP(req),
            portaOrigem: getClientPort(req),
            httpMethod: req.method,
            endpoint: req.originalUrl,
            statusCode: 200,
            touchedTables: linhas.map((l) => ({ tableName: 'compra', rowId: l.pedido_id, operation: 'findMany' })),
        });
        responderCsv(res, linhas, `vendas-${grupoId ? 'grupo' : 'minhas'}-${deRaw}-${ateRaw}.csv`);
    } catch (e) { handleServiceError(e, res); }
};
