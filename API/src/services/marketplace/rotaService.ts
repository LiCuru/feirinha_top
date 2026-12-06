import axios from 'axios';

/**
 * Distância de rota entre dois endereços (2026-11-30, D114) — alimenta o
 * Delivery cobrado por km (FreteService) e a mensagem ao grupo de motoboys.
 *
 * Dois provedores, escolhidos pelo ambiente:
 *
 *   GOOGLE_MAPS_API_KEY
 *       Google Routes API (`computeRoutes`, a sucessora da Distance Matrix).
 *       Recebe os dois endereços em texto e devolve os metros da rota. Exige
 *       conta no Google Cloud com cartão; tem cota grátis mensal.
 *   LOCATIONIQ_API_KEY (a mesma chave do ZARC)
 *       Plano grátis, sem cartão. Duas etapas: endereço → coordenada
 *       (`/v1/search`) e coordenada → rota (`/v1/directions/driving`).
 *
 * Com as duas chaves, o Google vence (localiza melhor endereço brasileiro).
 * Sem nenhuma, `isConfigured()` é false e o Delivery por km não é oferecido
 * nas Configurações.
 *
 * Nunca lança: falha de rede, endereço não encontrado ou resposta estranha
 * devolvem null, e quem chama decide o que cobrar (o checkout não cai).
 *
 * O que sai do servidor: rua, bairro, cidade, UF e CEP dos dois endereços.
 * Nome, telefone e complemento (onde a pessoa escreve número e apartamento)
 * NÃO são enviados.
 */

export interface EnderecoRota {
    cep: string | null;
    logradouro?: string | null;
    bairro?: string | null;
    localidade: string | null;
    uf: string | null;
}

const GOOGLE_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const LOCATIONIQ_BASE = 'https://us1.locationiq.com/v1';
const TIMEOUT_MS = 8000;
/** Rota já medida vale um dia: o endereço não muda de lugar. */
const CACHE_TTL_MS = 24 * 3600_000;
const CACHE_MAX = 2000;
/** Delivery é na cidade e vizinhas: acima disto a resposta é tratada como erro. */
const KM_MAX = 300;

const cache = new Map<string, { km: number; ate: number }>();
const pontos = new Map<string, { ponto: { lat: number; lon: number }; ate: number }>();
/** Espera antes de repetir uma chamada recusada por excesso (429). */
const LOCATIONIQ_ESPERA_MS = 1100;

function limpo(v: string | null | undefined): string {
    return (v ?? '').replace(/\s+/g, ' ').trim();
}

/** Endereço em uma linha. `comRua: false` = só bairro, cidade e CEP. */
export function enderecoEmTexto(e: EnderecoRota, comRua = true): string | null {
    const cidade = limpo(e.localidade);
    const uf = limpo(e.uf);
    if (!cidade || !uf) return null;
    const cep = limpo(e.cep).replace(/\D/g, '');
    const partes = [
        comRua ? limpo(e.logradouro) : '',
        limpo(e.bairro),
        `${cidade} - ${uf}`,
        cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : '',
        'Brasil',
    ].filter(Boolean);
    return partes.join(', ');
}

function kmValido(metros: unknown): number | null {
    const m = Number(metros);
    if (!Number.isFinite(m) || m < 0) return null;
    const km = Math.round(m / 10) / 100;
    return km <= KM_MAX ? km : null;
}

async function google(origem: string, destino: string): Promise<number | null> {
    const { data } = await axios.post(
        GOOGLE_URL,
        {
            origin: { address: origem },
            destination: { address: destino },
            travelMode: 'DRIVE',
            regionCode: 'br',
            languageCode: 'pt-BR',
        },
        {
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': process.env.GOOGLE_MAPS_API_KEY as string,
                'X-Goog-FieldMask': 'routes.distanceMeters',
            },
            timeout: TIMEOUT_MS,
        },
    );
    const rota = data?.routes?.[0];
    // Origem e destino no mesmo ponto: a API omite distanceMeters (= 0).
    return rota ? kmValido(rota.distanceMeters ?? 0) : null;
}

/**
 * GET no LocationIQ. O plano grátis aceita poucas chamadas por segundo e uma
 * rota são três (dois endereços + o caminho): no 429 espera um pouco e
 * repete, até três tentativas.
 */
async function locationiqGet(caminho: string, params: Record<string, unknown>): Promise<any> {
    for (let tentativa = 1; ; tentativa++) {
        try {
            return (await axios.get(`${LOCATIONIQ_BASE}${caminho}`, { params: { key: process.env.LOCATIONIQ_API_KEY, ...params }, timeout: TIMEOUT_MS })).data;
        } catch (err) {
            if (tentativa < 3 && axios.isAxiosError(err) && err.response?.status === 429) {
                await new Promise((r) => setTimeout(r, LOCATIONIQ_ESPERA_MS));
                continue;
            }
            throw err;
        }
    }
}

async function locationiqPonto(e: EnderecoRota): Promise<{ lat: number; lon: number } | null> {
    // Primeiro com a rua; se o mapa não a conhece, bairro + cidade + CEP.
    for (const comRua of [true, false]) {
        const q = enderecoEmTexto(e, comRua);
        if (!q || (comRua && !limpo(e.logradouro))) continue;
        // O endereço de quem vende se repete a cada comprador: guarda o ponto.
        const guardado = pontos.get(q.toLowerCase());
        if (guardado && guardado.ate > Date.now()) return guardado.ponto;
        try {
            const data = await locationiqGet('/search', { q, format: 'json', limit: 1, countrycodes: 'br' });
            const lat = Number(data?.[0]?.lat);
            const lon = Number(data?.[0]?.lon);
            if (Number.isFinite(lat) && Number.isFinite(lon)) {
                if (pontos.size >= CACHE_MAX) pontos.delete(pontos.keys().next().value as string);
                pontos.set(q.toLowerCase(), { ponto: { lat, lon }, ate: Date.now() + CACHE_TTL_MS });
                return { lat, lon };
            }
        } catch (err) {
            // 404 = "não achei" para esta forma do endereço: tenta a próxima.
            if (axios.isAxiosError(err) && err.response?.status === 404) continue;
            throw err;
        }
    }
    return null;
}

async function locationiq(origem: EnderecoRota, destino: EnderecoRota): Promise<number | null> {
    const a = await locationiqPonto(origem);
    const b = a ? await locationiqPonto(destino) : null;
    if (!a || !b) return null;
    const data = await locationiqGet(`/directions/driving/${a.lon},${a.lat};${b.lon},${b.lat}`, { overview: 'false' });
    const rota = data?.routes?.[0];
    return rota ? kmValido(rota.distance) : null;
}

export class RotaService {
    static provedor(): 'google' | 'locationiq' | null {
        if ((process.env.GOOGLE_MAPS_API_KEY ?? '').trim()) return 'google';
        if ((process.env.LOCATIONIQ_API_KEY ?? '').trim()) return 'locationiq';
        return null;
    }

    static isConfigured(): boolean {
        return this.provedor() !== null;
    }

    /** Km de rota (de carro) entre os dois endereços, ou null quando não deu para medir. */
    static async distanciaKm(origem: EnderecoRota, destino: EnderecoRota): Promise<number | null> {
        const provedor = this.provedor();
        const de = enderecoEmTexto(origem);
        const para = enderecoEmTexto(destino);
        if (!provedor || !de || !para) return null;
        const chave = `${provedor}|${de}|${para}`.toLowerCase();
        const guardado = cache.get(chave);
        if (guardado && guardado.ate > Date.now()) return guardado.km;
        try {
            const km = provedor === 'google' ? await google(de, para) : await locationiq(origem, destino);
            if (km == null) return null;
            if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
            cache.set(chave, { km, ate: Date.now() + CACHE_TTL_MS });
            return km;
        } catch (e) {
            const status = axios.isAxiosError(e) ? e.response?.status : undefined;
            console.error(`RotaService: ${provedor} não devolveu a rota`, status ?? (e as Error)?.message);
            return null;
        }
    }

    /** Só para testes. */
    static limparCache(): void {
        cache.clear();
        pontos.clear();
    }
}

/** Taxa de Delivery: parte fixa + R$ por km de rota, em centavos inteiros. */
export function valorDelivery(taxaFixa: number, porKm: number | null, km: number | null): number {
    const variavel = porKm != null && porKm > 0 && km != null ? porKm * km : 0;
    return Math.round((taxaFixa + variavel) * 100) / 100;
}
