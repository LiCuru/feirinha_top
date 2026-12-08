import { ref, watch, onBeforeUnmount, type Ref } from 'vue'

/**
 * Lista longa de cartões (D120, 2026-12-07): depois de vários "Ver mais" há
 * mais de cem cartões na tela, cada um com carrossel. A classe
 * `grade-economica` (style.css) deixa o navegador pular o desenho dos
 * cartões que estão fora da tela.
 *
 * Ela só entra DEPOIS que a lista carregou e a volta "no mesmo lugar" já
 * rolou até o cartão ou a altura lembrada: com os cartões fora da tela sem
 * desenhar, o navegador só estima a altura deles, e rolar para uma altura
 * lembrada cairia no lugar errado. Cada recarga da lista tira a classe e
 * começa a espera de novo.
 */
export function useEconomiaDeCartoes(carregando: Ref<boolean>, esperaMs = 2500): Ref<boolean> {
  const economizar = ref(false)
  let relogio: ReturnType<typeof setTimeout> | null = null
  const parar = () => { if (relogio) { clearTimeout(relogio); relogio = null } }
  watch(carregando, (c) => {
    parar()
    if (c) economizar.value = false
    else relogio = setTimeout(() => { economizar.value = true }, esperaMs)
  }, { immediate: true })
  onBeforeUnmount(parar)
  return economizar
}
