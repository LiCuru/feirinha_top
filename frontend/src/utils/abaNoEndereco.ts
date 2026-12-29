/**
 * Sub-aba escrita no endereço, com uma entrada de histórico por troca
 * (2026-12-19, pedido dela): o Voltar do celular reabre a sub-aba anterior.
 *
 * Usado nas telas de Moderação e de Segurança. A sub-aba aberta fica num
 * parâmetro do endereço (`?aba=identidades`). Trocar de sub-aba EMPILHA uma
 * entrada nova (`router.push`), então cada Voltar desfaz uma troca, e só
 * depois da primeira sub-aba aberta é que o Voltar sai da tela. Antes
 * (2026-12-18) a Moderação trocava a entrada atual (`router.replace`) e o
 * Voltar saía da tela de uma vez.
 *
 * O endereço é a verdade nos dois sentidos:
 *  - a sub-aba mudou na tela (toque, ou código) → o endereço acompanha;
 *  - o endereço mudou (Voltar, Avançar, aviso do sino) → a sub-aba acompanha.
 * Endereço sem o parâmetro, ou com valor desconhecido, quer dizer a sub-aba
 * padrão; por isso abrir a tela e não tocar em nada não empilha coisa alguma.
 *
 * Chamar dentro do `setup` do componente.
 */
import { watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export interface OpcoesAbaNoEndereco<T extends string> {
    /** Nome da rota da tela: fora dela o endereço é de outra tela e é ignorado. */
    rota: string
    /** Nome do parâmetro no endereço (`aba`, `alertas`…). */
    chave: string
    /** Sub-abas que existem. */
    validas: readonly T[]
    /** A que vale quando o endereço não diz nenhuma. */
    padrao: T
    /** Nomes antigos que ainda chegam por aviso já entregue → sub-aba de hoje. */
    apelidos?: Readonly<Record<string, T>>
    /** Chamado quando a sub-aba muda POR CAUSA do endereço (carga preguiçosa dos dados da aba). */
    aoMudarPeloEndereco?: (aba: T) => void
}

export function useAbaNoEndereco<T extends string>(aba: Ref<T>, o: OpcoesAbaNoEndereco<T>): void {
    const route = useRoute()
    const router = useRouter()

    const doEndereco = (): T => {
        const v = String(route.query[o.chave] ?? '')
        return o.validas.find((x) => x === v) ?? o.apelidos?.[v] ?? o.padrao
    }

    function seguirOEndereco(): void {
        if (route.name !== o.rota) return
        const a = doEndereco()
        if (a === aba.value) return
        aba.value = a
        o.aoMudarPeloEndereco?.(a)
    }

    // Tela aberta já com `?aba=` (aviso do sino, página recarregada, Voltar de outra tela).
    seguirOEndereco()

    // Voltar/Avançar, ou um aviso tocado com a tela já aberta.
    watch(() => route.query[o.chave], seguirOEndereco)

    // Troca feita na tela: empilha. Quando a troca veio do endereço, ele já diz
    // a mesma sub-aba e nada é empilhado (senão o Voltar nunca sairia do lugar).
    watch(aba, (a) => {
        if (route.name !== o.rota || doEndereco() === a) return
        void router.push({ query: { ...route.query, [o.chave]: a } }).catch(() => undefined)
    })
}
