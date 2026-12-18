/**
 * DIMP — Declaração de Informações de Meios de Pagamentos (2026-12-18).
 *
 * Monta o arquivo de texto no leiaute VERSÃO 10 do Manual de Orientação
 * (Ato COTEPE/ICMS 65/18, versão 10 instituída pelo Ato COTEPE 124/25, com
 * efeitos a partir de 01/06/2026), no papel de "intermediador de serviços e de
 * negócios" (registro 1120).
 *
 * ATENÇÃO — o que NÃO está provado:
 *  - O arquivo nunca passou pelo validador oficial (programa TED-TEF). Está
 *    "conforme a leitura do manual", não "aceito pela Fazenda".
 *  - Não está decidido se a plataforma é obrigada a entregar a DIMP (pessoa
 *    física, sem CNPJ, que não recebe o dinheiro das vendas). O CNPJ de quem
 *    declara é campo obrigatório do registro 0000; sem ele o arquivo é inválido.
 *
 * Escolhas de preenchimento (todas tiradas do texto do manual):
 *  - O dinheiro não passa pela plataforma (o Pix vai direto a quem vende).
 *    Por isso o meio de captura é o tipo 7 ("pagamento efetuado em dinheiro ou
 *    por outra estrutura") e a natureza da operação é 5 — o manual manda usar
 *    a natureza 5 quando a liquidação com o vendedor é feita por instituição
 *    que não é a autora do arquivo. Com o tipo 7, o CNPJ do liquidante (campo
 *    06 do 1110) é VEDADO.
 *  - TERM_PROP (campo 05 do 0200): o manual se contradiz para o tipo 7 (um
 *    trecho pede "1", outro obriga "0"). Usamos "0 - terminal próprio", que
 *    não exige CNPJ de terceiro. A conferir no validador.
 *  - Pessoa física que vende: com o tipo 7 vale o piso do registro 1100 — só
 *    entra quem recebeu no mês R$ 3.375,00 ou mais E teve 30 transações ou
 *    mais (os dois juntos). Pessoa jurídica entra sempre.
 *  - Cancelamentos de meses anteriores (registros 1200/1220) NÃO são gerados.
 *
 * Este arquivo é puro (não toca o banco): recebe as vendas já lidas e devolve
 * o texto. Quem busca as vendas é dimpService.ts.
 */

export const DIMP_VERSAO = '10';
/** Piso do registro 1100 para pessoa física (os dois critérios juntos). */
export const DIMP_PISO_PF_VALOR = 3375;
export const DIMP_PISO_PF_QTD = 30;
/** Código do único meio de captura do arquivo (livre atribuição). */
const COD_MCAPT = 'SITE';

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] as const;

/** Quem declara (registros 0000 e 0005). Vem do arquivo env, nunca do banco. */
export interface DimpDeclarante {
    cnpj: string; nome: string; fantasia: string; endereco: string; cep: string;
    codMunicipio: string; uf: string; responsavel: string; fone: string; email: string;
    /** 1 = produção; 2 = homologação. */
    ambiente: '1' | '2';
}

/** Quem vendeu (registro 0100). */
export interface DimpVendedor {
    /** Código interno (id da pessoa ou do grupo). */
    codigo: string;
    /** Só dígitos: 11 = CPF, 14 = CNPJ. */
    documento: string;
    nome: string; endereco: string; cep: string; codMunicipio: string; uf: string;
    responsavel: string; fone: string; email: string;
    /** Data da aprovação para vender (ou do pedido, se não houver). */
    credenciadoEm: Date | null;
}

/** Uma venda (registros 1115 + 1120). */
export interface DimpVenda {
    pedidoId: string;
    vendedorCodigo: string;
    /** Momento do pagamento (UTC). */
    pagoEm: Date;
    valor: number;
    /** Código que autoriza a transação: o e2e do Pix, quando existe; senão o número do pedido. */
    codAutorizacao: string;
    /** Só dígitos; vazio quando o comprador não tem CPF/CNPJ no pedido. */
    compradorDocumento: string;
    /** Usado só quando não há documento (campo ID_DEST). */
    compradorId: string;
    ufDestino: string;
    codMunicipioDestino: string;
    chaveNota: string;
}

export interface DimpEntrada {
    uf: string; ano: number; mes: number;
    declarante: DimpDeclarante;
    /** Só os vendedores e as vendas que pertencem a ESTE arquivo (esta UF, este mês). */
    vendedores: DimpVendedor[];
    vendas: DimpVenda[];
    /** Mês em que o arquivo está sendo gerado (campo MES_VAL). */
    agora?: Date;
}

const soDigitos = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');
/** Campo de texto: sem o delimitador, sem quebras de linha, no máximo 255 caracteres, só Latin-1. */
export function campoTexto(s: string | null | undefined): string {
    return (s ?? '').replace(/[|\r\n\t]/g, ' ').replace(/[^\x20-\x7E\xA0-\xFF]/g, '').replace(/\s+/g, ' ').trim().slice(0, 255);
}
/** Valor com duas casas e vírgula, sem separador de milhar. */
export const campoValor = (v: number) => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');

// O Brasil não tem horário de verão desde 2019: Brasília é UTC-3 o ano todo.
const FUSO_MS = 3 * 3600 * 1000;
const local = (d: Date) => new Date(d.getTime() - FUSO_MS);
const p2 = (n: number) => String(n).padStart(2, '0');
export const campoData = (d: Date) => { const l = local(d); return `${l.getUTCFullYear()}${p2(l.getUTCMonth() + 1)}${p2(l.getUTCDate())}`; };
export const campoHora = (d: Date) => { const l = local(d); return `${p2(l.getUTCHours())}${p2(l.getUTCMinutes())}${p2(l.getUTCSeconds())}`; };

/** Início e fim do mês no horário de Brasília, em UTC (para a consulta ao banco). */
export function limitesDoMes(ano: number, mes: number): { de: Date; ate: Date } {
    return { de: new Date(Date.UTC(ano, mes - 1, 1) + FUSO_MS), ate: new Date(Date.UTC(ano, mes, 1) + FUSO_MS - 1) };
}

const linha = (...campos: Array<string | number>) => `|${campos.join('|')}|`;

/**
 * Aplica o piso da pessoa física: devolve os códigos de vendedor que ENTRAM.
 * CPF conta junto mesmo que apareça em mais de um cadastro (regra do manual).
 */
export function vendedoresQueEntram(vendedores: DimpVendedor[], vendas: DimpVenda[]): Set<string> {
    const porCodigo = new Map(vendedores.map((v) => [v.codigo, v]));
    const porCpf = new Map<string, { valor: number; qtd: number }>();
    for (const v of vendas) {
        const doc = soDigitos(porCodigo.get(v.vendedorCodigo)?.documento);
        if (doc.length !== 11) continue;
        const t = porCpf.get(doc) ?? { valor: 0, qtd: 0 };
        t.valor += v.valor; t.qtd += 1;
        porCpf.set(doc, t);
    }
    const entram = new Set<string>();
    for (const vend of vendedores) {
        const doc = soDigitos(vend.documento);
        if (doc.length === 14) { entram.add(vend.codigo); continue; }
        const t = porCpf.get(doc);
        if (t && t.valor >= DIMP_PISO_PF_VALOR && t.qtd >= DIMP_PISO_PF_QTD) entram.add(vend.codigo);
    }
    return entram;
}

/** Monta o arquivo. Sem venda que entre, sai o "arquivo zerado" (finalidade 4). */
export function montarDimp(e: DimpEntrada): { texto: string; finalidade: '1' | '4'; vendas: number } {
    const d = e.declarante;
    const ultimoDia = new Date(Date.UTC(e.ano, e.mes, 0)).getUTCDate();
    const dtIni = `${e.ano}${p2(e.mes)}01`;
    const dtFin = `${e.ano}${p2(e.mes)}${p2(ultimoDia)}`;
    const agora = local(e.agora ?? new Date());
    const mesVal = `${agora.getUTCFullYear()}${p2(agora.getUTCMonth() + 1)}`;

    const vendas = e.vendas;
    const comVenda = new Set(vendas.map((v) => v.vendedorCodigo));
    const vendedores = e.vendedores.filter((v) => comVenda.has(v.codigo));
    const finalidade: '1' | '4' = vendas.length ? '1' : '4';

    const linhas: string[] = [];
    linhas.push(linha('0000', DIMP_VERSAO, finalidade, e.uf, soDigitos(d.cnpj), campoTexto(d.nome), dtIni, dtFin, d.ambiente, mesVal));
    const bloco0: string[] = [];
    bloco0.push(linha('0001', '1'));
    bloco0.push(linha('0005', campoTexto(d.fantasia), campoTexto(d.endereco), soDigitos(d.cep), soDigitos(d.codMunicipio), d.uf, campoTexto(d.responsavel), soDigitos(d.fone), campoTexto(d.email)));
    for (const v of vendedores) {
        const doc = soDigitos(v.documento);
        const pj = doc.length === 14;
        bloco0.push(linha('0100', campoTexto(v.codigo), pj ? doc : '', pj ? '' : doc, campoTexto(v.nome), campoTexto(v.endereco), soDigitos(v.cep), soDigitos(v.codMunicipio), v.uf,
            // NOME_RESP fica em branco para pessoa física (regra do campo 10).
            pj ? campoTexto(v.responsavel) : '', soDigitos(v.fone), campoTexto(v.email), v.credenciadoEm ? campoData(v.credenciadoEm) : '', '0'));
    }
    if (vendas.length) bloco0.push(linha('0200', COD_MCAPT, COD_MCAPT, '7', '0', campoTexto(d.fantasia), '', ''));
    // QTD_LIN_0 conta o 0000, a abertura e o próprio 0990.
    bloco0.push(linha('0990', bloco0.length + 2));
    linhas.push(...bloco0);

    const bloco1: string[] = [];
    bloco1.push(linha('1001', vendas.length ? '1' : '0'));
    for (const vend of vendedores) {
        const dele = vendas.filter((v) => v.vendedorCodigo === vend.codigo).sort((a, b) => a.pagoEm.getTime() - b.pagoEm.getTime());
        const total = dele.reduce((s, v) => s + v.valor, 0);
        bloco1.push(linha('1100', '', campoTexto(vend.codigo), '0', '0', dtIni, dtFin, campoValor(total), dele.length));
        const porDia = new Map<string, DimpVenda[]>();
        for (const v of dele) { const k = campoData(v.pagoEm); porDia.set(k, [...(porDia.get(k) ?? []), v]); }
        for (const [dia, doDia] of porDia) {
            // CNPJ_LIQ vazio: vedado para o meio de captura tipo 7.
            bloco1.push(linha('1110', COD_MCAPT, dia, campoValor(doDia.reduce((s, v) => s + v.valor, 0)), doDia.length, ''));
            for (const v of doDia) {
                const cdoc = soDigitos(v.compradorDocumento);
                const cpj = cdoc.length === 14;
                const cpf = cdoc.length === 11;
                // 1115: NSU vazio; split 0; sem bandeira; natureza 5; sem GEO; pessoa do comprador; sem tipo de Pix (só vale para natureza 6).
                bloco1.push(linha('1115', '', campoTexto(v.codAutorizacao), campoTexto(v.pedidoId), '0', '', campoHora(v.pagoEm), campoValor(v.valor), '5', '', cpj ? '1' : '0', ''));
                bloco1.push(linha('1120', v.ufDestino, soDigitos(v.chaveNota).length === 44 ? soDigitos(v.chaveNota) : '',
                    cpj ? cdoc : '', cpf ? cdoc : '', !cpj && !cpf ? campoTexto(v.compradorId) : '',
                    '', '', vend.uf,
                    soDigitos(vend.documento).length === 14 ? soDigitos(vend.documento) : '',
                    campoTexto(v.pedidoId),
                    soDigitos(vend.documento).length === 11 ? soDigitos(vend.documento) : '',
                    campoTexto(vend.codigo), soDigitos(v.codMunicipioDestino)));
            }
        }
    }
    bloco1.push(linha('1990', bloco1.length + 1));
    linhas.push(...bloco1);

    // Bloco 9: uma linha 9900 por tipo de registro do arquivo, incluindo os do próprio bloco 9 e o 9999.
    const contagem = new Map<string, number>();
    for (const l of linhas) { const reg = l.slice(1, 5); contagem.set(reg, (contagem.get(reg) ?? 0) + 1); }
    const tipos = [...contagem.keys(), '9001', '9900', '9990', '9999'];
    contagem.set('9001', 1); contagem.set('9990', 1); contagem.set('9999', 1); contagem.set('9900', tipos.length);
    const bloco9 = [linha('9001', '1'), ...tipos.map((t) => linha('9900', t, contagem.get(t)!))];
    // QTD_LIN_9 conta o próprio 9990 e também o 9999.
    bloco9.push(linha('9990', bloco9.length + 2));
    linhas.push(...bloco9);
    linhas.push(linha('9999', linhas.length + 1));

    return { texto: linhas.map((l) => `${l}\r\n`).join(''), finalidade, vendas: vendas.length };
}
