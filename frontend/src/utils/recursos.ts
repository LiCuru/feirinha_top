/**
 * Recursos ligados no servidor (2026-11-28) — par de
 * API/src/services/marketplace/recursos.ts.
 *
 * Dois: a COMPRA EM NOME DO GRUPO, desligada para o lançamento, e o DELIVERY
 * POR KM (2026-11-30), que depende de haver serviço de mapas no servidor. O app
 * pergunta uma vez ao servidor (`GET /recursos`, público) e esconde o que
 * estiver desligado. Enquanto a resposta não chega — ou se ela falhar — vale
 * "desligado": é o estado do lançamento, e o servidor recusa de qualquer jeito.
 */
import { ref } from 'vue'
import { api } from './api'

/** A compra em nome do grupo está ligada neste servidor? */
export const compraPorGrupo = ref(false)
/** Há serviço de mapas no servidor: o Delivery pode cobrar por km. */
export const deliveryPorKm = ref(false)
/** Federação ligada (D116): a feirinha publica catálogo e mostra anúncios de outras. */
export const federacao = ref(false)
/**
 * Motoboy pelo WhatsApp ligado no servidor (MOTOBOY=true, 2026-12-12). Desligado,
 * as rotas nem existem lá: o app esconde "Chamar motoboy" e fecha as páginas
 * /corrida e /entregador.
 */
export const motoboy = ref(false)
/**
 * Risco ZARC, clima e previsão ligados no servidor (ZARC_E_CLIMA=true,
 * 2026-12-12). Desligado, a aba "Risco ZARC" e as duas telas dela somem.
 */
export const zarcEClima = ref(false)

let pedido: Promise<void> | null = null
/** Busca os recursos uma vez por abertura do app (chamadas seguintes reaproveitam). */
export function carregarRecursos(): Promise<void> {
  pedido ??= (async () => {
    try {
      const r = await api.get('/recursos')
      if (!r.ok) { pedido = null; return }
      const d = await r.json()
      compraPorGrupo.value = d?.compra_por_grupo === true
      deliveryPorKm.value = d?.delivery_por_km === true
      federacao.value = d?.federacao === true
      motoboy.value = d?.motoboy === true
      zarcEClima.value = d?.zarc_e_clima === true
    } catch { pedido = null /* tenta de novo na próxima tela */ }
  })()
  return pedido
}
/** Páginas que só existem com cada recurso ligado (nomes de rota do app). */
const ROTAS_DO_MOTOBOY = new Set(['corrida', 'entregador'])
const ROTAS_DO_ZARC = new Set(['zarc', 'o-que-plantar', 'risco-zarc-especie'])

/** Esta rota depende de um recurso que pode estar desligado no servidor? */
export function rotaDependeDeRecurso(nome: unknown): boolean {
  return typeof nome === 'string' && (ROTAS_DO_MOTOBOY.has(nome) || ROTAS_DO_ZARC.has(nome))
}

/**
 * Para onde mandar quem abre uma página de recurso desligado (link antigo,
 * endereço digitado). `null` = a página existe, segue. Chamar depois de
 * `carregarRecursos()`. As páginas do motoboy são públicas e voltam para o
 * começo do site; as do ZARC voltam para a Produção, a aba vizinha.
 */
export function destinoComRecursoDesligado(nome: unknown): 'inicio' | 'plantas' | null {
  if (typeof nome !== 'string') return null
  if (ROTAS_DO_MOTOBOY.has(nome) && !motoboy.value) return 'inicio'
  if (ROTAS_DO_ZARC.has(nome) && !zarcEClima.value) return 'plantas'
  return null
}

/** Para os testes. */
export function reiniciarRecursos() { pedido = null; compraPorGrupo.value = false; deliveryPorKm.value = false; federacao.value = false; motoboy.value = false; zarcEClima.value = false }
