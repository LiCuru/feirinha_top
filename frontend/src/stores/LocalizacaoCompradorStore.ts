import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from '../utils/api'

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
 *   2. `definirManual()` — o seletor de município (GET /auth/zarc/municipios),
 *      usado quando o device nega permissão ou a coordenada não resolve.
 *
 * O endereço salvo do comprador NÃO pina sozinho: o convite aparece na
 * primeira visita e é ele quem decide, inclusive dispensando.
 *
 * O pin fica em localStorage: pedir a localização a cada visita é ruído, e a
 * cidade de quem compra muda pouco. `dispensado` lembra que o comprador
 * fechou o convite — a vitrine continua navegável sem pin, só com os selos de
 * entrega marcados como "a confirmar".
 */

export interface LocalPin {
    ibge_code: string | null
    cidade: string | null
    uf: string | null
    /** De onde veio — só para a UI explicar o pin ("detectado pelo aparelho"). */
    origem: 'device' | 'manual'
}

const CHAVE_PIN = 'feirinha.localizacao_comprador'
const CHAVE_DISPENSADO = 'feirinha.localizacao_dispensada'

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

export const useLocalizacaoComprador = defineStore('localizacaoComprador', () => {
    const pin = ref<LocalPin | null>(ler())
    const dispensado = ref(localStorage.getItem(CHAVE_DISPENSADO) === '1')
    const detectando = ref(false)

    const temPin = computed(() => pin.value != null)
    /** Rótulo curto para o chip da vitrine: "Cambé/PR". */
    const rotulo = computed(() => {
        const p = pin.value
        if (!p) return null
        return p.cidade && p.uf ? `${p.cidade}/${p.uf}` : p.cidade ?? p.ibge_code
    })
    /**
     * Mostrar o convite de localização? Só quando ainda não há pin e o
     * comprador não dispensou — o convite é único, não um bloqueio.
     */
    const deveConvidar = computed(() => !temPin.value && !dispensado.value)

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
            const coords = await new Promise<GeolocationCoordinates | null>((resolve) => {
                navigator.geolocation.getCurrentPosition(
                    (pos) => resolve(pos.coords),
                    () => resolve(null),
                    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
                )
            })
            if (!coords) return 'Não conseguimos acessar sua localização — escolha sua cidade.'
            const res = await api.get(`/auth/geo/municipio?lat=${coords.latitude}&lon=${coords.longitude}`)
            if (!res.ok) return 'Não identificamos seu município — escolha sua cidade.'
            const m = await res.json() as { geocodigo: string; nome: string; uf: string }
            gravar({ ibge_code: m.geocodigo, cidade: m.nome, uf: m.uf, origem: 'device' })
            marcarVisto()
            return null
        } catch {
            return 'Não identificamos seu município — escolha sua cidade.'
        } finally {
            detectando.value = false
        }
    }

    /** Pin pelo seletor de município (fallback do device). */
    function definirManual(m: { geocodigo?: string | null; nome: string; uf: string }) {
        gravar({ ibge_code: m.geocodigo ?? null, cidade: m.nome, uf: m.uf, origem: 'manual' })
        marcarVisto()
    }

    /** O comprador fechou o convite — não perguntamos de novo sozinhos. */
    function dispensar() {
        dispensado.value = true
        localStorage.setItem(CHAVE_DISPENSADO, '1')
    }

    function marcarVisto() {
        dispensado.value = true
        localStorage.setItem(CHAVE_DISPENSADO, '1')
    }

    /** "Trocar cidade": limpa o pin e reabre o convite. */
    function limpar() {
        gravar(null)
        dispensado.value = false
        localStorage.removeItem(CHAVE_DISPENSADO)
    }

    return {
        pin, dispensado, detectando,
        temPin, rotulo, deveConvidar,
        aplicarParams, detectarPorDevice, definirManual, dispensar, limpar,
    }
})
