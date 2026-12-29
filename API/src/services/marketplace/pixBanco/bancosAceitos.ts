import { crc16 } from '../pixManualService';

/**
 * Bancos aceitos pelo Pix pelo banco — lista FIXA no código (2026-12-26).
 *
 * Por que existe: os endereços do banco de cada conta vêm do arquivo de
 * ambiente (`PIX_BANCO_<n>_URL_API` e `_URL_TOKEN`). Quem conseguisse editar
 * esse arquivo apontava a conta para um servidor dele, que fingiria ser o
 * banco: devolveria o "copia e cola" que quisesse (desvio) e diria que a
 * cobrança foi paga (baixa falsa). É o caminho S5 do mapa de riscos do Pix.
 *
 * Com a lista aqui, trocar o endereço no arquivo de ambiente não basta: seria
 * preciso trocar o programa. Nenhuma variável de ambiente amplia a lista.
 *
 * Para ligar um banco novo: acrescente uma linha com o domínio da API dele e
 * o domínio que aparece dentro do "copia e cola" das cobranças dele (campo 26,
 * subcampo 25 do código Pix). Confira os dois num código real antes.
 *
 * Efí: API em `pix.api.efipay.com.br` (Produção) e `pix-h.api.efipay.com.br`
 * (Homologação). Cobrança de Homologação vista em 25/12/2026 em
 * `qrcodespix-h.sejaefi.com.br`. O domínio da cobrança de PRODUÇÃO não foi
 * visto: `sejaefi.com.br`, `efipay.com.br` e `gerencianet.com.br` são os
 * domínios do próprio Efí. Se em Produção o código vier de outro domínio, a
 * cobrança é recusada, o log diz qual domínio veio e o pedido cai no Pix com
 * comprovante — acrescente o domínio aqui depois de conferir que é do banco.
 */
export interface BancoAceito {
    nome: string;
    /** Domínios (e subdomínios) aceitos em URL_API e URL_TOKEN. */
    api: readonly string[];
    /** Domínios (e subdomínios) aceitos no endereço da cobrança dentro do "copia e cola". */
    cobranca: readonly string[];
}

const BANCOS_ACEITOS: readonly BancoAceito[] = [
    { nome: 'Efí', api: ['efipay.com.br'], cobranca: ['sejaefi.com.br', 'efipay.com.br', 'gerencianet.com.br'] },
];

/**
 * Só nos testes automáticos (NODE_ENV=test): o banco de mentira dos testes,
 * num domínio reservado que não existe na internet. No servidor o NODE_ENV
 * vem do compose, não do arquivo de ambiente.
 */
const BANCO_DOS_TESTES: BancoAceito = { nome: 'banco dos testes', api: ['banco.example'], cobranca: ['banco.example'] };

function bancos(): readonly BancoAceito[] {
    return process.env.NODE_ENV === 'test' ? [...BANCOS_ACEITOS, BANCO_DOS_TESTES] : BANCOS_ACEITOS;
}

function dominioCasa(host: string, dominios: readonly string[]): boolean {
    const h = host.toLowerCase().replace(/\.$/, '');
    return dominios.some((d) => h === d || h.endsWith(`.${d}`));
}

/** O banco aceito a que este endereço https pertence, ou null. Recusa usuário, senha e porta no endereço. */
export function bancoDoEndereco(url: string): BancoAceito | null {
    let u: URL;
    try { u = new URL(url); } catch { return null; }
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    return bancos().find((b) => dominioCasa(u.hostname, b.api)) ?? null;
}

export function nomesDosBancosAceitos(): string {
    return BANCOS_ACEITOS.map((b) => b.nome).join(', ');
}

/** Lê uma sequência de campos "id (2) + tamanho (2) + valor" do código Pix. null = malformado. */
function campos(texto: string): Map<string, string> | null {
    const m = new Map<string, string>();
    let i = 0;
    while (i < texto.length) {
        const id = texto.slice(i, i + 2);
        const tam = Number(texto.slice(i + 2, i + 4));
        if (!/^\d{2}$/.test(id) || !Number.isInteger(tam) || !/^\d{2}$/.test(texto.slice(i + 2, i + 4))) return null;
        const valor = texto.slice(i + 4, i + 4 + tam);
        if (valor.length !== tam) return null;
        m.set(id, valor);
        i += 4 + tam;
    }
    return m;
}

export class CopiaEColaRecusado extends Error {}

/**
 * Confere o "copia e cola" que o banco devolveu ANTES de gravar e mostrar a
 * quem compra. Tem de ser um código Pix bem formado, de COBRANÇA (aponta para
 * um endereço do banco, não para uma chave solta), e esse endereço tem de
 * ser de um domínio do banco da conta. Lança `CopiaEColaRecusado` com o
 * motivo; nunca devolve o código "consertado".
 */
export function conferirCopiaECola(texto: string, banco: BancoAceito): void {
    if (typeof texto !== 'string' || texto.length < 50 || texto.length > 512 || !/^[\x20-\x7E]+$/.test(texto)) {
        throw new CopiaEColaRecusado('o código Pix devolvido não tem o tamanho ou os caracteres de um código Pix');
    }
    const topo = campos(texto);
    if (!topo || topo.get('00') !== '01') throw new CopiaEColaRecusado('o código Pix devolvido está malformado');
    // O campo 63 (4 caracteres) fecha o código: é a conferência dos demais.
    const semCrc = texto.slice(0, -4);
    if (!semCrc.endsWith('6304') || crc16(semCrc) !== texto.slice(-4).toUpperCase()) {
        throw new CopiaEColaRecusado('o código Pix devolvido não fecha a própria conferência (CRC)');
    }
    const conta = campos(topo.get('26') ?? '');
    if (!conta || (conta.get('00') ?? '').toLowerCase() !== 'br.gov.bcb.pix') {
        throw new CopiaEColaRecusado('o código devolvido não é um código Pix');
    }
    const endereco = conta.get('25');
    if (!endereco || conta.has('01')) {
        throw new CopiaEColaRecusado('o código Pix devolvido não é de cobrança: aponta para uma chave, não para a cobrança criada no banco');
    }
    const host = endereco.split('/')[0].toLowerCase();
    if (!/^[a-z0-9.-]+$/.test(host) || !dominioCasa(host, banco.cobranca)) {
        throw new CopiaEColaRecusado(`o código Pix devolvido aponta para "${host}", que não é um domínio do ${banco.nome} na lista aceita (bancosAceitos.ts)`);
    }
}
