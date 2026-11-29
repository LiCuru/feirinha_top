/**
 * Página velha (2026-11-28).
 *
 * O app é baixado em pedaços: o menu vem primeiro, cada aba vem quando é
 * aberta. Se a página ficou aberta no celular enquanto o código mudou no
 * servidor, o menu é de uma versão e a aba que chega é de outra — a tela
 * abre vazia, sem as sub-abas, e o convite de instalar aparece "cru" no
 * rodapé (os componentes da aba nova não se reconhecem no app antigo).
 *
 * Dois remédios, os dois terminam em carregar a página inteira de novo, já
 * no endereço para onde a pessoa ia:
 *
 * 1. `ehFalhaDePedaco` — o pedaço da aba não existe mais (produção, depois de
 *    uma atualização) ou não baixou. O router chama `recarregarEm`.
 * 2. `instalarVigiaDeVersao` — só no servidor de desenvolvimento, onde o
 *    pedaço velho não some, só fica diferente. O plugin `versaoDoCodigo`
 *    (vite.config.ts) conta cada mudança enviada às páginas; aqui a página
 *    compara o número que conhece com o do servidor ao voltar do segundo
 *    plano, ao reconectar e de tempos em tempos. Perdeu alguma mudança (o
 *    aviso não chegou porque o celular estava com a tela apagada): a página
 *    fica marcada como velha e a PRÓXIMA troca de tela recarrega. Não
 *    recarrega na hora de propósito — a pessoa pode estar voltando da câmera
 *    com a foto do comprovante na mão.
 */
import type { Router } from 'vue-router'

const FALHA_DE_PEDACO = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Failed to load module script/i

/** O erro é de um pedaço do app que não baixou (ou não existe mais)? */
export function ehFalhaDePedaco(erro: unknown): boolean {
  const msg = erro instanceof Error ? erro.message : typeof erro === 'string' ? erro : ''
  return FALHA_DE_PEDACO.test(msg)
}

const CHAVE_ULTIMA_RECARGA = 'feirinha:recarga-por-pagina-velha'
const INTERVALO_MINIMO_MS = 15_000

/**
 * Carrega a página inteira de novo em `destino`. No máximo uma vez a cada 15 s
 * (guardado na sessão): se o servidor estiver mesmo fora do ar, não entra em
 * laço de recarga. Devolve se recarregou.
 */
export function recarregarEm(destino: string, agora: number = Date.now()): boolean {
  let ultima = 0
  try { ultima = Number(sessionStorage.getItem(CHAVE_ULTIMA_RECARGA) ?? 0) } catch { /* sem sessionStorage */ }
  if (agora - ultima < INTERVALO_MINIMO_MS) return false
  try { sessionStorage.setItem(CHAVE_ULTIMA_RECARGA, String(agora)) } catch { /* idem */ }
  window.location.assign(destino)
  return true
}

let velha = false
/** A página perdeu alguma mudança do servidor de desenvolvimento? */
export function paginaVelha(): boolean { return velha }
/** Para os testes. */
export function reiniciarPaginaVelha() { velha = false }

/**
 * Decide se a página ficou para trás. `ler` devolve a versão do servidor (ou
 * null se não respondeu); `conhecida` devolve a que a página já aplicou. Se
 * diferem, espera `esperaMs` e confere de novo — a mudança pode estar a
 * caminho pelo canal normal, e aí não há nada perdido.
 */
export async function conferirVersao(
  ler: () => Promise<string | null>,
  conhecida: () => string | null,
  esperaMs = 3000,
): Promise<boolean> {
  const atual = await ler()
  if (!atual || !conhecida() || atual === conhecida()) return false
  await new Promise((r) => setTimeout(r, esperaMs))
  const deNovo = await ler()
  return !!deNovo && deNovo !== conhecida()
}

async function lerVersaoDoServidor(): Promise<string | null> {
  try {
    const r = await fetch('/__feirinha/versao', { cache: 'no-store' })
    if (!r.ok) return null
    const d = await r.json()
    return typeof d?.v === 'string' ? d.v : null
  } catch { return null }
}

/** Liga os dois remédios no router. Chamado uma vez, em router.ts. */
export function instalarVigiaDeVersao(router: Router) {
  // 1. Pedaço que não baixou: recarrega já no destino.
  router.onError((erro, to) => {
    if (ehFalhaDePedaco(erro)) recarregarEm(to.fullPath)
  })

  // 2. Só no servidor de desenvolvimento.
  const hot = import.meta.hot
  if (!import.meta.env.DEV || !hot) return
  let conhecida: string | null = null
  void lerVersaoDoServidor().then((v) => { conhecida = v })
  // Mudança aplicada pelo canal normal: a página está em dia com ela.
  hot.on('vite:afterUpdate', () => { void lerVersaoDoServidor().then((v) => { if (v) conhecida = v }) })
  let conferindo = false
  const conferir = async () => {
    if (velha || conferindo || document.visibilityState !== 'visible') return
    conferindo = true
    try {
      if (await conferirVersao(lerVersaoDoServidor, () => conhecida)) {
        velha = true
        console.info('[feirinha] o código mudou enquanto esta página estava fora do ar — a próxima troca de tela recarrega.')
      }
    } finally { conferindo = false }
  }
  document.addEventListener('visibilitychange', () => { void conferir() })
  hot.on('vite:ws:connect', () => { void conferir() })
  setInterval(() => { void conferir() }, 20_000)

  router.beforeEach((to, from) => {
    // A primeira navegação (from sem rota) é a própria carga da página.
    if (!velha || from.matched.length === 0 || to.fullPath === from.fullPath) return
    if (recarregarEm(to.fullPath)) return false
  })
}
