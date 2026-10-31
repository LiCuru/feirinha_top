"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CnpjConsultaService = void 0;
exports.normalizarNome = normalizarNome;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const documentos_1 = require("./documentos");
const FONTE = 'BrasilAPI (base da Receita Federal)';
/** A hospedagem da BrasilAPI (Vercel) responde 403 ao User-Agent padrão do
 *  Node; com um nome de aplicativo passa (conferido 2026-10-26). */
const USER_AGENT = 'feirinha-top/1.0 (+https://feirinhatop.com)';
const CACHE_TTL_MS = 24 * 3600000;
const TIMEOUT_MS = 8000;
const cache = new Map();
/** Nome para comparação: sem acento, maiúsculo, só letras/dígitos e espaços simples. */
function normalizarNome(s) {
    return (s ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
/** Razão social do MEI traz o CPF no fim ("MARIA DA SILVA 12345678901"). */
function cpfEmbutido(razaoSocial) {
    const m = (razaoSocial ?? '').match(/\d{11}/);
    return m ? m[0] : null;
}
function urlBase() {
    return process.env.CNPJ_CONSULTA_URL ?? 'https://brasilapi.com.br/api/cnpj/v1';
}
class CnpjConsultaService {
    /** Dados públicos do CNPJ (cacheados). Lança 400 (CNPJ inválido), 404 ou 503. */
    static async consultar(cnpjRaw) {
        const cnpj = (0, documentos_1.somenteDigitos)(cnpjRaw);
        if (cnpj.length !== 14)
            throw new errorHandler_1.ValidationError('CNPJ inválido para consulta');
        const hit = cache.get(cnpj);
        if (hit && hit.ate > Date.now())
            return hit.dados;
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
        let res;
        try {
            res = await fetch(`${urlBase()}/${cnpj}`, { signal: ctrl.signal, headers: { accept: 'application/json', 'user-agent': USER_AGENT } });
        }
        catch (e) {
            console.warn('[cnpjConsulta] falha de rede:', e?.message);
            throw new errorHandler_1.AppError(503, 'Consulta do CNPJ indisponível agora — tente de novo em instantes', 'CNPJ_CONSULTA_INDISPONIVEL');
        }
        finally {
            clearTimeout(timer);
        }
        if (res.status === 404)
            throw new errorHandler_1.NotFoundError('CNPJ na base da Receita');
        if (!res.ok) {
            // O status fica no log: foi assim que o 403 da Vercel apareceu.
            console.warn(`[cnpjConsulta] resposta ${res.status} da fonte para ${cnpj}`);
            throw new errorHandler_1.AppError(503, 'Consulta do CNPJ indisponível agora — tente de novo em instantes', 'CNPJ_CONSULTA_INDISPONIVEL');
        }
        const b = await res.json().catch(() => ({}));
        const dados = {
            cnpj: (0, documentos_1.formatarCnpj)(cnpj),
            razao_social: b.razao_social ?? null,
            nome_fantasia: b.nome_fantasia || null,
            situacao: b.descricao_situacao_cadastral ?? null,
            situacao_em: b.data_situacao_cadastral ?? null,
            natureza_juridica: b.natureza_juridica ?? null,
            mei: typeof b.opcao_pelo_mei === 'boolean' ? b.opcao_pelo_mei : null,
            porte: b.porte ?? null,
            municipio: b.municipio ?? null,
            uf: b.uf ?? null,
            atividade_principal: b.cnae_fiscal_descricao ?? null,
            qsa: Array.isArray(b.qsa)
                ? b.qsa.map((s) => ({ nome: String(s.nome_socio ?? ''), qualificacao: s.qualificacao_socio ?? null, cpf_mascarado: s.cnpj_cpf_do_socio ?? null })).filter((s) => s.nome)
                : [],
            consultado_em: new Date().toISOString(),
            fonte: FONTE,
        };
        cache.set(cnpj, { dados, ate: Date.now() + CACHE_TTL_MS });
        return dados;
    }
    /**
     * Conferências puras (testáveis sem rede): o que o grupo digitou e quem
     * pediu, contra o que a Receita tem. null = não dá para conferir.
     */
    static conferir(consulta, grupo, solicitante) {
        const oficial = normalizarNome(consulta.razao_social);
        const digitada = normalizarNome(grupo.razao_social);
        const razaoConfere = oficial && digitada ? (oficial === digitada || oficial.includes(digitada) || digitada.includes(oficial)) : null;
        const cpf = (0, documentos_1.somenteDigitos)(solicitante.cpf);
        const embutido = cpfEmbutido(consulta.razao_social);
        const meiCpfBate = consulta.mei && cpf.length === 11 && embutido ? embutido === cpf : null;
        const nome = normalizarNome(solicitante.nome);
        const tokens = nome.split(' ').filter((t) => t.length > 2);
        const meioCpf = cpf.length === 11 ? cpf.slice(3, 9) : null;
        const noQsa = consulta.qsa.length > 0 && (tokens.length > 0 || meioCpf)
            ? consulta.qsa.some((s) => {
                if (meioCpf && s.cpf_mascarado && (0, documentos_1.somenteDigitos)(s.cpf_mascarado) === meioCpf)
                    return true;
                const sn = normalizarNome(s.nome);
                return tokens.length > 0 && (sn === nome || tokens.every((t) => sn.split(' ').includes(t)));
            })
            : null;
        return {
            situacao_ativa: consulta.situacao ? consulta.situacao.toUpperCase() === 'ATIVA' : null,
            razao_social_confere: razaoConfere,
            mei_confere: consulta.mei == null || grupo.mei == null ? null : consulta.mei === grupo.mei,
            mei_cpf_bate: meiCpfBate,
            solicitante_no_qsa: noQsa,
        };
    }
    /** A consulta de uma solicitação da fila de grupos, com as conferências. */
    static async consultarParaAutorizacao(autorizacaoId) {
        const a = await prismaClient_1.prisma.grupoVendedorAutorizacao.findUnique({
            where: { id: autorizacaoId },
            select: {
                grupo: { select: { cnpj: true, razao_social: true, mei: true } },
                // O nome mora em usuario_nome (histórico; o mais recente vale).
                requester: { select: { cpf: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
        });
        if (!a)
            throw new errorHandler_1.NotFoundError('Solicitação');
        if (!a.grupo.cnpj)
            throw new errorHandler_1.ValidationError('O grupo não tem CNPJ no cadastro fiscal — nada a consultar');
        const consulta = await this.consultar(a.grupo.cnpj);
        const solicitante = { nome: a.requester.usuario_nomes[0]?.nome ?? null, cpf: a.requester.cpf };
        return {
            consulta,
            digitado: { razao_social: a.grupo.razao_social, mei: a.grupo.mei },
            conferencias: this.conferir(consulta, a.grupo, solicitante),
        };
    }
}
exports.CnpjConsultaService = CnpjConsultaService;
//# sourceMappingURL=cnpjConsultaService.js.map