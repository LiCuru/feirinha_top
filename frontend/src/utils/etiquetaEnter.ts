// Enter no campo de digitar etiqueta já adiciona a etiqueta (2026-11-29).
//
// O campo é o <n-dynamic-tags class="etiquetas-campo"> do Naive, que só
// confirma no `keydown` com key === 'Enter'. No teclado do celular (Android),
// enquanto a palavra está sublinhada (em composição), o keydown da tecla
// "Ir"/Enter chega como 'Unidentified' (keyCode 229) e nada acontecia: a
// pessoa tinha de tocar fora do campo para a etiqueta entrar.
//
// O Naive também confirma quando o campo perde o foco. Então aqui, num
// ouvinte só para o app inteiro, qualquer sinal de Enter que o teclado
// virtual dê (keyup com Enter/13, ou beforeinput de quebra de linha) tira o
// foco do campo — e a etiqueta entra pelo caminho do próprio Naive. No
// teclado físico o keydown já resolveu antes e este código não tem o que fazer.

function campoDeEtiqueta(alvo: EventTarget | null): HTMLInputElement | null {
  if (!(alvo instanceof HTMLInputElement)) return null
  return alvo.closest('.etiquetas-campo') ? alvo : null
}

export function instalarEnterDaEtiqueta(doc: Document = document): void {
  doc.addEventListener('keyup', (e) => {
    const ev = e as KeyboardEvent
    if (ev.key !== 'Enter' && ev.keyCode !== 13) return
    campoDeEtiqueta(ev.target)?.blur()
  }, true)
  doc.addEventListener('beforeinput', (e) => {
    if ((e as InputEvent).inputType !== 'insertLineBreak') return
    campoDeEtiqueta(e.target)?.blur()
  }, true)
}

/**
 * Abre o campo de digitar de um <n-dynamic-tags class="etiquetas-campo">, já
 * com o cursor nele (2026-11-29): "+ adicionar etiqueta" leva direto a
 * escrever, sem o segundo toque no "+". É o mesmo que tocar no "+" do campo —
 * o Naive mostra o input e põe o foco. `seletor` acha o campo certo na tela.
 * Se o campo ainda não estiver desenhado (modal abrindo), tenta de novo no
 * próximo quadro. Com o limite de etiquetas atingido o "+" está desligado e
 * nada acontece.
 */
export function abrirCampoDeEtiqueta(seletor: string, tentativas = 3): void {
  const botao = document.querySelector<HTMLButtonElement>(`${seletor} .n-button`)
  if (botao) { if (!botao.disabled) botao.click(); return }
  // Já aberto (há um input) ou ainda não desenhado.
  if (document.querySelector(`${seletor} input`) || tentativas <= 0) return
  requestAnimationFrame(() => abrirCampoDeEtiqueta(seletor, tentativas - 1))
}
