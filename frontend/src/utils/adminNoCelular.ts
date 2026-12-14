/**
 * Telas de administração no celular (2026-12-13).
 *
 * As quatro telas de administração (Termos, Segurança, Moderação e
 * Mensalidades) foram desenhadas para o computador. No celular, as tabelas da
 * Segurança têm de 8 a 15 colunas vistas por uma janela de 340 px, e as
 * gavetas de detalhe são mais largas que a tela.
 *
 * Aqui NÃO se muda o que aparece no computador. Enquanto uma dessas telas
 * está aberta, o <body> ganha a classe `admin-celular`; as regras de
 * `admin-celular.css` só valem com essa classe E em tela estreita. Nelas, cada
 * linha de tabela vira um cartão ("rótulo: valor", um embaixo do outro).
 *
 * O rótulo de cada valor é o título da coluna. O CSS não enxerga o título a
 * partir da célula, então esta função copia o texto do cabeçalho para o
 * atributo `data-rotulo` de cada célula, e um vigia refaz isso quando a tabela
 * troca de página ou uma gaveta abre.
 */
import { onMounted, onBeforeUnmount } from 'vue'
import '../admin-celular.css'

export const CLASSE_ADMIN_CELULAR = 'admin-celular'
export const LARGURA_CELULAR = '(max-width: 700px)'

/** Texto do título de uma coluna, sem o campo de filtro que algumas trazem. */
function tituloDaColuna(th: Element): string {
  const rotulo = th.querySelector('.col-label')
  return ((rotulo ?? th).textContent ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * Copia o título de cada coluna para `data-rotulo` das células da mesma
 * coluna, em todas as tabelas (n-data-table) dentro de `raiz`.
 * Devolve quantas células foram rotuladas (serve ao teste).
 */
export function rotularTabelas(raiz: ParentNode = document): number {
  let feitas = 0
  raiz.querySelectorAll('.n-data-table').forEach((tabela) => {
    const titulos = new Map<string, string>()
    tabela.querySelectorAll('th[data-col-key]').forEach((th) => {
      const chave = th.getAttribute('data-col-key')
      if (chave && !titulos.has(chave)) titulos.set(chave, tituloDaColuna(th))
    })
    if (!titulos.size) return
    tabela.querySelectorAll('td[data-col-key]').forEach((td) => {
      const titulo = titulos.get(td.getAttribute('data-col-key') ?? '') ?? ''
      if (td.getAttribute('data-rotulo') === titulo) return
      if (titulo) td.setAttribute('data-rotulo', titulo)
      else td.removeAttribute('data-rotulo')
      feitas++
    })
  })
  return feitas
}

/**
 * Liga a adaptação enquanto a tela de administração estiver montada.
 * Chamar uma vez no <script setup> da tela.
 */
export function useAdminNoCelular(): void {
  let vigia: MutationObserver | null = null
  let agendado = 0
  let telaEstreita: MediaQueryList | null = null

  const rotular = () => {
    agendado = 0
    if (telaEstreita?.matches) rotularTabelas(document)
  }
  const agendar = () => {
    if (agendado) return
    agendado = requestAnimationFrame(rotular)
  }

  onMounted(() => {
    document.body.classList.add(CLASSE_ADMIN_CELULAR)
    if (typeof window.matchMedia !== 'function') return
    telaEstreita = window.matchMedia(LARGURA_CELULAR)
    telaEstreita.addEventListener?.('change', agendar)
    // Só entrada e saída de elementos: o próprio `data-rotulo` não dispara o vigia.
    vigia = new MutationObserver(agendar)
    vigia.observe(document.body, { childList: true, subtree: true })
    agendar()
  })

  onBeforeUnmount(() => {
    document.body.classList.remove(CLASSE_ADMIN_CELULAR)
    vigia?.disconnect()
    vigia = null
    telaEstreita?.removeEventListener?.('change', agendar)
    if (agendado) cancelAnimationFrame(agendado)
    agendado = 0
  })
}
