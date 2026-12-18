import { ref, watch, onMounted, onBeforeUnmount, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { decidirMenu, TRAVA_MS } from './menuRecolhivel'

/**
 * O mesmo recolher/mostrar do TopMenu (App.vue), para barras que vivem DENTRO
 * da área de scroll (#app-scroll) como `position: sticky` — a barra
 * Entrar / Feirinha / Usuários da tela de login e a das páginas públicas
 * (perfil de vendedor, vitrine do grupo) quando deslogado.
 *
 * Rolar para baixo recolhe, rolar para cima traz de volta; perto do topo a
 * barra está sempre à vista; só recolhe se há conteúdo suficiente abaixo. A
 * decisão é a de utils/menuRecolhivel.ts, idêntica à do menu logado.
 *
 * `alvo` é o bloco cuja altura o recolhimento libera (para a regra "há
 * conteúdo suficiente abaixo?"). `ativo` desliga a escuta quando a barra não
 * está em uso (por exemplo, logado, quando o TopMenu é quem se recolhe).
 */
export function useMenuRecolhivel(alvo: Ref<HTMLElement | null>, ativo: () => boolean = () => true) {
  const recolhido = ref(false)
  const route = useRoute()
  let ultimoTop = 0
  let travadoAte = 0
  let ultimaAltura = 0
  let scrollEl: HTMLElement | null = null

  function onScroll() {
    if (!scrollEl || !ativo()) return
    const top = scrollEl.scrollTop
    const conteudoMudou = scrollEl.scrollHeight !== ultimaAltura
    ultimaAltura = scrollEl.scrollHeight
    // Logo após recolher/mostrar o navegador reajusta o scrollTop (a área
    // mudou de altura); isso não é gesto — só realinha a referência.
    if (performance.now() < travadoAte) { ultimoTop = top; return }
    const { acao, referencia } = decidirMenu({
      top,
      max: scrollEl.scrollHeight - scrollEl.clientHeight,
      ultimoTop,
      recolhido: recolhido.value,
      conteudoMudou,
      alturaMenu: alvo.value?.offsetHeight ?? 0,
    })
    ultimoTop = referencia
    if (acao === null) return
    recolhido.value = acao === 'recolher'
    travadoAte = performance.now() + TRAVA_MS
  }

  // Trocar de tela (ou de aba da tela de login) começa com a barra à vista.
  function mostrar() {
    recolhido.value = false
    ultimoTop = scrollEl?.scrollTop ?? 0
  }
  watch(() => route?.fullPath, mostrar)

  onMounted(() => {
    scrollEl = document.getElementById('app-scroll')
    ultimoTop = scrollEl?.scrollTop ?? 0
    scrollEl?.addEventListener('scroll', onScroll, { passive: true })
  })
  onBeforeUnmount(() => { scrollEl?.removeEventListener('scroll', onScroll) })

  return { recolhido, mostrar }
}
