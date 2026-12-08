import http from 'http';
import https from 'https';
import net from 'net';
import { promises as dns } from 'dns';

/**
 * Busca de um endereço EXTERNO escolhido por outra pessoa (D116): o catálogo
 * de uma feirinha da lista de confiança e as fotos que ele cita.
 *
 * É a única porta do servidor que vai buscar um endereço que não é de um
 * serviço fixo (Correios, ViaCEP…). Sem cuidado, vira SSRF: alguém cadastra
 * (ou um catálogo cita) `http://169.254.169.254/…` ou `https://database:5432`
 * e o servidor entrega a própria rede interna. Por isso:
 *
 *   · só https, sem usuário/senha na URL, só a porta padrão;
 *   · o nome é resolvido AQUI, todo endereço que ele devolver precisa ser
 *     público, e a conexão é feita no endereço conferido (o DNS não pode
 *     trocar de resposta entre a conferência e a conexão);
 *   · redirecionamento não é seguido (30x = erro);
 *   · tamanho e tempo têm teto; o corpo é cortado no teto, não lido inteiro.
 *
 * FEDERACAO_DEV_INSEGURO=true (nunca com NODE_ENV=production) libera http,
 * porta livre e endereço local — só para testar duas feirinhas na mesma
 * máquina.
 */
export class BuscaRecusada extends Error {
    constructor(message: string) { super(message); this.name = 'BuscaRecusada'; }
}

const BLOQUEADOS = new net.BlockList();
for (const [rede, bits] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
    ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as Array<[string, number]>) BLOQUEADOS.addSubnet(rede, bits, 'ipv4');
// IPv6: em vez de listar o que é proibido (e esquecer uma faixa), só passa o
// que está na faixa de internet pública (2000::/3) e, dentro dela, fora das
// faixas "de tradução", que embrulham um endereço IPv4 — por elas um
// endereço interno (10.x, 127.x…) passaria disfarçado:
//   2001::/23     protocolos especiais (inclui Teredo, 2001::/32)
//   2001:db8::/32 e 3fff::/20  documentação
//   2002::/16     6to4
// O que fica fora de 2000::/3 (::1, ::/96, 64:ff9b::/96 e 64:ff9b:1::/48 do
// NAT64, fc00::/7, fe80::/10, ff00::/8…) já cai por não ser público.
const PUBLICO_V6 = new net.BlockList();
PUBLICO_V6.addSubnet('2000::', 3, 'ipv6');
for (const [rede, bits] of [
    ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
] as Array<[string, number]>) BLOQUEADOS.addSubnet(rede, bits, 'ipv6');

/** O IP é de internet pública? (privado, loopback, link-local, reservado → false) */
export function enderecoPublico(ip: string): boolean {
    let v = ip.trim();
    const mapeado = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(v);
    if (mapeado) v = mapeado[1];
    const familia = net.isIP(v);
    if (familia === 4) return !BLOQUEADOS.check(v, 'ipv4');
    if (familia === 6) return PUBLICO_V6.check(v, 'ipv6') && !BLOQUEADOS.check(v, 'ipv6');
    return false;
}

export function modoInseguroDev(): boolean {
    // Nunca num ambiente exposto: production E staging (a mesma dupla da trava de boot, configGuard).
    const exposto = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    return process.env.FEDERACAO_DEV_INSEGURO === 'true' && !exposto;
}

/** Confere a FORMA da URL (protocolo, credenciais, porta, tamanho). Não resolve nome. */
export function validarUrlExterna(bruta: unknown): URL {
    if (typeof bruta !== 'string' || bruta.length > 300) throw new BuscaRecusada('Endereço inválido');
    let u: URL;
    try { u = new URL(bruta.trim()); } catch { throw new BuscaRecusada('Endereço inválido'); }
    const inseguro = modoInseguroDev();
    if (u.protocol !== 'https:' && !(inseguro && u.protocol === 'http:')) throw new BuscaRecusada('O endereço precisa começar com https://');
    if (u.username || u.password) throw new BuscaRecusada('O endereço não pode ter usuário ou senha');
    if (u.port && !inseguro) throw new BuscaRecusada('O endereço não pode indicar porta');
    if (!u.hostname) throw new BuscaRecusada('Endereço inválido');
    return u;
}

async function resolverPublico(hostname: string): Promise<{ address: string; family: number }> {
    const host = hostname.replace(/^\[|\]$/g, '');
    const literais = net.isIP(host) ? [{ address: host, family: net.isIP(host) }] : null;
    let enderecos: Array<{ address: string; family: number }>;
    try {
        enderecos = literais ?? await dns.lookup(host, { all: true });
    } catch {
        throw new BuscaRecusada('Não foi possível encontrar o endereço');
    }
    if (enderecos.length === 0) throw new BuscaRecusada('Não foi possível encontrar o endereço');
    if (!modoInseguroDev() && enderecos.some((e) => !enderecoPublico(e.address))) {
        throw new BuscaRecusada('O endereço aponta para uma rede interna');
    }
    return enderecos[0];
}

export interface BuscaSeguraOpcoes {
    maxBytes: number;
    timeoutMs: number;
    /** Cabeçalho Accept; a resposta precisa ter um Content-Type que comece com um destes. */
    tipos: string[];
}

export async function buscarSeguro(bruta: string, opcoes: BuscaSeguraOpcoes): Promise<{ buffer: Buffer; contentType: string }> {
    const u = validarUrlExterna(bruta);
    const alvo = await resolverPublico(u.hostname);
    const modulo = u.protocol === 'https:' ? https : http;

    return new Promise((resolve, reject) => {
        let terminou = false;
        const fim = (erro: Error | null, valor?: { buffer: Buffer; contentType: string }) => {
            if (terminou) return;
            terminou = true;
            clearTimeout(relogio);
            req.destroy();
            if (erro) reject(erro); else resolve(valor!);
        };
        const req = modulo.request(u, {
            method: 'GET',
            headers: { 'User-Agent': 'FeirinhaFederacao/1', Accept: opcoes.tipos.join(', ') },
            // Conecta no endereço JÁ conferido, qualquer que seja a resposta do DNS agora.
            lookup: (_h: string, o: any, cb: any) => {
                if (o && o.all) cb(null, [{ address: alvo.address, family: alvo.family }]);
                else cb(null, alvo.address, alvo.family);
            },
        } as https.RequestOptions, (res) => {
            const status = res.statusCode ?? 0;
            if (status >= 300 && status < 400) return fim(new BuscaRecusada('O endereço redireciona para outro lugar'));
            if (status !== 200) return fim(new BuscaRecusada(`O endereço respondeu ${status}`));
            const contentType = String(res.headers['content-type'] ?? '').toLowerCase();
            if (!opcoes.tipos.some((t) => contentType.startsWith(t.replace(/\*$/, '')))) {
                return fim(new BuscaRecusada('O endereço respondeu um tipo de conteúdo inesperado'));
            }
            const declarado = Number(res.headers['content-length']);
            if (Number.isFinite(declarado) && declarado > opcoes.maxBytes) return fim(new BuscaRecusada('A resposta é grande demais'));
            const partes: Buffer[] = [];
            let total = 0;
            res.on('data', (parte: Buffer) => {
                total += parte.length;
                if (total > opcoes.maxBytes) return fim(new BuscaRecusada('A resposta é grande demais'));
                partes.push(parte);
            });
            res.on('end', () => fim(null, { buffer: Buffer.concat(partes), contentType }));
            res.on('error', () => fim(new BuscaRecusada('A leitura da resposta falhou')));
        });
        const relogio = setTimeout(() => fim(new BuscaRecusada('O endereço demorou demais para responder')), opcoes.timeoutMs);
        req.on('error', () => fim(new BuscaRecusada('Não foi possível conectar ao endereço')));
        req.end();
    });
}
