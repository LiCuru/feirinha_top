import { prisma } from '../../prismaClient';
import { AppError, NotFoundError, ValidationError } from '../../middleware/errorHandler';
import { somenteDigitos, formatarCnpj, isValidCnpj } from './documentos';
import { origemDoSite } from '../../utils/enderecoDoSite';

/**
 * Consulta PÚBLICA do CNPJ para a moderação (2026-10-26). O cadastro fiscal
 * do grupo só confere os dígitos verificadores — alguém pode digitar o CNPJ
 * de uma empresa de verdade e ele aparece inteiro no card do produto. Os
 * dados do CNPJ são públicos (razão social, situação, quadro de sócios), e a
 * BrasilAPI (https://brasilapi.com.br, lê a base da Receita Federal) serve
 * isso sem chave. Aqui a moderação vê, ao lado do que o grupo digitou, o que
 * a Receita tem, e três conferências automáticas:
 *
 *   - razão social digitada × oficial;
 *   - MEI: a razão social oficial do MEI é "NOME + CPF" — o CPF embutido
 *     bate com o de quem solicitou?
 *   - empresa/cooperativa: quem solicitou aparece no quadro de sócios? Pelo
 *     nome ou — mais forte — pelos seis dígitos do meio do CPF, que a
 *     Receita publica mascarados ("***550179**") para cada sócio.
 *
 * Nada disso bloqueia sozinho: é informação para quem decide. Cache em
 * memória por 24 h (dados cadastrais mudam devagar; evita bater na API a
 * cada abertura da fila). Falha do serviço externo vira 503, não 500.
 */
export interface SocioCnpj {
    nome: string;
    qualificacao: string | null;
    /** Como a Receita publica: só os seis dígitos do meio ("***550179**"). */
    cpf_mascarado: string | null;
}

export interface ConsultaCnpj {
    cnpj: string;
    razao_social: string | null;
    nome_fantasia: string | null;
    situacao: string | null;
    situacao_em: string | null;
    natureza_juridica: string | null;
    mei: boolean | null;
    porte: string | null;
    municipio: string | null;
    uf: string | null;
    atividade_principal: string | null;
    qsa: SocioCnpj[];
    consultado_em: string;
    fonte: string;
}

export interface ConferenciasCnpj {
    situacao_ativa: boolean | null;
    razao_social_confere: boolean | null;
    mei_confere: boolean | null;
    mei_cpf_bate: boolean | null;
    solicitante_no_qsa: boolean | null;
}

const FONTE = 'BrasilAPI (base da Receita Federal)';
/** A hospedagem da BrasilAPI (Vercel) responde 403 ao User-Agent padrão do
 *  Node; com um nome de aplicativo passa (conferido 2026-10-26). */
const USER_AGENT = origemDoSite() ? `feirinha-top/1.0 (+${origemDoSite()})` : 'feirinha-top/1.0';
const CACHE_TTL_MS = 24 * 3600_000;
const TIMEOUT_MS = 8000;
const cache = new Map<string, { dados: ConsultaCnpj; ate: number }>();

/** Nome para comparação: sem acento, maiúsculo, só letras/dígitos e espaços simples. */
export function normalizarNome(s: string | null | undefined): string {
    return (s ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Razão social do MEI traz o CPF no fim ("MARIA DA SILVA 12345678901"). */
function cpfEmbutido(razaoSocial: string | null): string | null {
    const m = (razaoSocial ?? '').match(/\d{11}/);
    return m ? m[0] : null;
}

/**
 * Razão social SEM o CPF embutido: a do MEI costuma ser "NOME + CPF"
 * ("MARIA DA SILVA 12345678901"). Quem preenche o cadastro fiscal recebe só
 * o nome — a razão social aparece em telas públicas e o CPF cru não pode ir
 * junto.
 */
export function razaoSocialSemCpf(razaoSocial: string | null | undefined): string | null {
    const limpo = (razaoSocial ?? '').replace(/(^|\D)\d{11}(?!\d)/g, '$1').replace(/\s+/g, ' ').trim();
    return limpo || null;
}

/** O que o formulário do cadastro fiscal recebe: o mínimo para preencher e avisar. */
export interface PreenchimentoCnpj {
    razao_social: string | null;
    mei: boolean | null;
    situacao: string | null;
    situacao_ativa: boolean | null;
    fonte: string;
}

function urlBase(): string {
    return process.env.CNPJ_CONSULTA_URL ?? 'https://brasilapi.com.br/api/cnpj/v1';
}

export class CnpjConsultaService {
    /** Dados públicos do CNPJ (cacheados). Lança 400 (CNPJ inválido), 404 ou 503. */
    static async consultar(cnpjRaw: string | null | undefined): Promise<ConsultaCnpj> {
        const cnpj = somenteDigitos(cnpjRaw);
        if (cnpj.length !== 14) throw new ValidationError('CNPJ inválido para consulta');
        const hit = cache.get(cnpj);
        if (hit && hit.ate > Date.now()) return hit.dados;

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
        let res: Response;
        try {
            res = await fetch(`${urlBase()}/${cnpj}`, { signal: ctrl.signal, headers: { accept: 'application/json', 'user-agent': USER_AGENT } });
        } catch (e) {
            console.warn('[cnpjConsulta] falha de rede:', (e as Error)?.message);
            throw new AppError(503, 'Consulta do CNPJ indisponível agora — tente de novo em instantes', 'CNPJ_CONSULTA_INDISPONIVEL');
        } finally {
            clearTimeout(timer);
        }
        if (res.status === 404) throw new NotFoundError('CNPJ na base da Receita');
        if (!res.ok) {
            // O status fica no log: foi assim que o 403 da Vercel apareceu.
            console.warn(`[cnpjConsulta] resposta ${res.status} da fonte para ${cnpj}`);
            throw new AppError(503, 'Consulta do CNPJ indisponível agora — tente de novo em instantes', 'CNPJ_CONSULTA_INDISPONIVEL');
        }
        const b: any = await res.json().catch(() => ({}));
        const dados: ConsultaCnpj = {
            cnpj: formatarCnpj(cnpj),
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
                ? b.qsa.map((s: any) => ({ nome: String(s.nome_socio ?? ''), qualificacao: s.qualificacao_socio ?? null, cpf_mascarado: s.cnpj_cpf_do_socio ?? null })).filter((s: SocioCnpj) => s.nome)
                : [],
            consultado_em: new Date().toISOString(),
            fonte: FONTE,
        };
        cache.set(cnpj, { dados, ate: Date.now() + CACHE_TTL_MS });
        return dados;
    }

    /**
     * Para quem está preenchendo o próprio cadastro fiscal (2026-11-27): o
     * nome que a Receita tem (sem CPF), se é MEI e a situação. Nada de quadro
     * de sócios, endereço ou atividade — isso fica só com a moderação. Exige
     * dígitos verificadores certos, para não gastar consulta com erro de
     * digitação.
     */
    static async paraPreenchimento(cnpjRaw: string | null | undefined): Promise<PreenchimentoCnpj> {
        if (!isValidCnpj(cnpjRaw)) throw new ValidationError('CNPJ inválido para consulta');
        const c = await this.consultar(cnpjRaw);
        return {
            razao_social: razaoSocialSemCpf(c.razao_social),
            mei: c.mei,
            situacao: c.situacao,
            situacao_ativa: c.situacao ? c.situacao.toUpperCase() === 'ATIVA' : null,
            fonte: c.fonte,
        };
    }

    /**
     * Conferências puras (testáveis sem rede): o que o grupo digitou e quem
     * pediu, contra o que a Receita tem. null = não dá para conferir.
     */
    static conferir(
        consulta: ConsultaCnpj,
        grupo: { razao_social: string | null; mei: boolean | null },
        solicitante: { nome: string | null; cpf: string | null },
    ): ConferenciasCnpj {
        const oficial = normalizarNome(consulta.razao_social);
        const digitada = normalizarNome(grupo.razao_social);
        const razaoConfere = oficial && digitada ? (oficial === digitada || oficial.includes(digitada) || digitada.includes(oficial)) : null;

        const cpf = somenteDigitos(solicitante.cpf);
        const embutido = cpfEmbutido(consulta.razao_social);
        const meiCpfBate = consulta.mei && cpf.length === 11 && embutido ? embutido === cpf : null;

        const nome = normalizarNome(solicitante.nome);
        const tokens = nome.split(' ').filter((t) => t.length > 2);
        const meioCpf = cpf.length === 11 ? cpf.slice(3, 9) : null;
        const noQsa = consulta.qsa.length > 0 && (tokens.length > 0 || meioCpf)
            ? consulta.qsa.some((s) => {
                if (meioCpf && s.cpf_mascarado && somenteDigitos(s.cpf_mascarado) === meioCpf) return true;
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
    static async consultarParaAutorizacao(autorizacaoId: string) {
        const a = await prisma.grupoVendedorAutorizacao.findUnique({
            where: { id: autorizacaoId },
            select: {
                grupo: { select: { cnpj: true, razao_social: true, mei: true } },
                // O nome mora em usuario_nome (histórico; o mais recente vale).
                requester: { select: { cpf: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
        });
        if (!a) throw new NotFoundError('Solicitação');
        if (!a.grupo.cnpj) throw new ValidationError('O grupo não tem CNPJ no cadastro fiscal — nada a consultar');
        const consulta = await this.consultar(a.grupo.cnpj);
        const solicitante = { nome: a.requester.usuario_nomes[0]?.nome ?? null, cpf: a.requester.cpf };
        return {
            consulta,
            digitado: { razao_social: a.grupo.razao_social, mei: a.grupo.mei },
            conferencias: this.conferir(consulta, a.grupo, solicitante),
        };
    }
}
