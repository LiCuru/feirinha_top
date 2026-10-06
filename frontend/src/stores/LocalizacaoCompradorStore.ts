import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from '../utils/api'
import { useAuthStore } from './AuthStore'

/**
 * Localização "pinada" do comprador — o município a partir do qual ele
 * compra.
 *
 * Por que existe: os dois métodos de entrega presenciais dependem de região.
 * O vendedor (ou o grupo) declara a área que atende — o próprio município
 * mais as cidades de `entrega_local_cidade` — e ela vale igualmente para a
 * ENTREGA LOCAL (ele leva) e para a RETIRADA NO LOCAL (o comprador busca).
 * Retirada não é irrestrita: quem está fora da região que o grupo atende não
 * a vê. Sem saber onde o comprador está, a vitrine não tem como dizer se um
 * anúncio realmente chega até ele — daí o pin vir antes dos produtos.
 *
 * Como o pin é obtido, em ordem de preferência:
 *   1. `detectarPorDevice()` — navigator.geolocation → GET /auth/geo/municipio
 *      (reverse-geocode no backend, casado contra a tabela `municipio`).
 *   2. Alternativas oferecidas quando o device falha (navegador embutido do
 *      Instagram/Facebook nega sem perguntar): a cidade de um endereço salvo
 *      do comprador e a sugestão pela rede (`sugerirPorRede()` →
 *      GET /auth/geo/municipio/sugerido). Nenhuma pina sozinha — são botões.
 *   3. `definirManual()` — o seletor de município (GET /auth/zarc/municipios).
 *
 * O endereço salvo do comprador NÃO pina sozinho: o convite aparece na
 * primeira visita e é ele quem escolhe (device ou seletor).
 *
 * O pin é OBRIGATÓRIO: sem cidade definida a vitrine não mostra produtos.
 * Entrega local e retirada dependem da região atendida — oferecer anúncios
 * sem saber onde o comprador está seria prometer o que talvez não chegue.
 * O pin fica em localStorage: pedir a localização a cada visita é ruído, e a
 * cidade de quem compra muda pouco.
 */

export interface LocalPin {
    ibge_code: string | null
    cidade: string | null
    uf: string | null
    /** De onde veio — só para a UI explicar o pin ("detectado pelo aparelho"). */
    origem: 'device' | 'manual' | 'endereco' | 'rede'
}

const CHAVE_PIN = 'feirinha.localizacao_comprador'

function ler(): LocalPin | null {
    try {
        const raw = localStorage.getItem(CHAVE_PIN)
        if (!raw) return null
        const p = JSON.parse(raw) as LocalPin
        // Um pin sem nada que case com a área do vendedor é inútil: exige
        // geocódigo IBGE ou o par (cidade, UF).
        if (!p?.ibge_code && !(p?.cidade && p?.uf)) return null
        return p
    } catch { return null }
}

/**
 * Navegador embutido de app (Instagram, Facebook, WhatsApp…). Neles a
 * permissão de localização costuma depender do app, não do site: o pedido é
 * negado sem a pergunta aparecer. A mensagem de erro então aponta a saída
 * real — abrir no navegador do celular ou escolher a cidade.
 */
export function navegadorEmbutido(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
    return /\bInstagram\b|\bFBAN\b|\bFBAV\b|\bFB_IAB\b|\bWhatsApp\b|\bLine\/|\bMessenger\b|\bTwitter\b/i.test(ua)
}

export const useLocalizacaoComprador = defineStore('localizacaoComprador', () => {
    const pin = ref<LocalPin | null>(ler())
    const detectando = ref(false)
    // Deslogado, os mesmos endpoints existem em versão pública (/geo/...):
    // sem login, com limitador por IP e, na sugestão pela rede, só os
    // cabeçalhos da Cloudflare — o IP de quem não tem conta não vai a
    // terceiro (ver geo.controllers.ts, "Município do comprador").
    const authStore = useAuthStore()
    const baseGeo = () => (authStore.isAuthenticated ? '/auth/geo' : '/geo')

    const temPin = computed(() => pin.value != null)
    /** Rótulo curto para o chip da vitrine: "Cambé/PR". */
    const rotulo = computed(() => {
        const p = pin.value
        if (!p) return null
        return p.cidade && p.uf ? `${p.cidade}/${p.uf}` : p.cidade ?? p.ibge_code
    })
    function gravar(novo: LocalPin | null) {
        pin.value = novo
        if (novo) localStorage.setItem(CHAVE_PIN, JSON.stringify(novo))
        else localStorage.removeItem(CHAVE_PIN)
    }

    /** Parâmetros de busca da vitrine — o backend gateia os selos com eles. */
    function aplicarParams(params: URLSearchParams) {
        const p = pin.value
        if (!p) return
        if (p.ibge_code) params.set('loc_ibge', p.ibge_code)
        if (p.cidade) params.set('loc_cidade', p.cidade)
        if (p.uf) params.set('loc_uf', p.uf)
    }

    /**
     * Pin pelo aparelho: pede a coordenada ao navegador e resolve o município
     * no backend. Devolve uma mensagem de erro (string) quando não dá — o
     * chamador oferece o seletor manual. Nunca lança.
     */
    async function detectarPorDevice(): Promise<string | null> {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            return 'Este navegador não informa a localização — escolha sua cidade.'
        }
        detectando.value = true
        try {
            const r = await new Promise<{ coords: GeolocationCoordinates | null; codigo: number | null }>((resolve) => {
                navigator.geolocation.getCurrentPosition(
                    (pos) => resolve({ coords: pos.coords, codigo: null }),
                    (err) => resolve({ coords: null, codigo: err?.code ?? null }),
                    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
                )
            })
            if (!r.coords) {
                // 1 = PERMISSION_DENIED: negado pela pessoa, pelo app que embute o
                // navegador ou por Permissions-Policy do documento.
                if (r.codigo === 1 && navegadorEmbutido()) {
                    return 'O navegador do aplicativo não libera a localização — abra este link no navegador do celular (menu ⋯ → "Abrir no navegador") ou escolha sua cidade.'
                }
                if (r.codigo === 1) return 'A localização foi negada — permita no navegador ou escolha sua cidade.'
                if (r.codigo === 3) return 'A localização demorou demais — tente de novo ou escolha sua cidade.'
                return 'Não conseguimos acessar sua localização — escolha sua cidade.'
            }
            const coords = r.coords
            const res = await api.get(`${baseGeo()}/municipio?lat=${coords.latitude}&lon=${coords.longitude}`)
            if (!res.ok) return 'Não identificamos seu município — escolha sua cidade.'
            const m = await res.json() as { geocodigo: string; nome: string; uf: string }
            gravar({ ibge_code: m.geocodigo, cidade: m.nome, uf: m.uf, origem: 'device' })
            return null
        } catch {
            return 'Não identificamos seu município — escolha sua cidade.'
        } finally {
            detectando.value = false
        }
    }

    /** Pin pelo seletor de município (fallback do device) ou por uma das alternativas. */
    function definirManual(m: { geocodigo?: string | null; nome: string; uf: string }, origem: LocalPin['origem'] = 'manual') {
        gravar({ ibge_code: m.geocodigo ?? null, cidade: m.nome, uf: m.uf, origem })
    }

    /**
     * Sugestão pela rede (cabeçalhos da Cloudflare ou IP): não pina — devolve
     * o município para a UI oferecer "parece que você está em X". null quando
     * o servidor não consegue sugerir. Nunca lança.
     */
    async function sugerirPorRede(): Promise<{ geocodigo: string; nome: string; uf: string } | null> {
        try {
            const res = await api.get(`${baseGeo()}/municipio/sugerido`)
            if (!res.ok) return null
            const m = await res.json() as { geocodigo: string; nome: string; uf: string }
            return m?.nome && m?.uf ? m : null
        } catch { return null }
    }

    /** "Trocar cidade": limpa o pin e reabre o convite. */
    function limpar() {
        gravar(null)
    }

    return {
        pin, detectando,
        temPin, rotulo,
        aplicarParams, detectarPorDevice, definirManual, sugerirPorRede, limpar,
    }
})
