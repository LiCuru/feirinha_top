/**
 * Carrinho de quem ainda não entrou (2026-11-26).
 *
 * A visitante escolhe quantos produtos quiser nas vitrines públicas, confere,
 * tira e põe mais — tudo antes de ter conta. As linhas ficam NESTE APARELHO
 * (localStorage, 24 h desde a última mexida) e são mostradas numa PRÉVIA
 * (components/CarrinhoVisitante.vue). O CartStore é o mesmo dos logados: sem
 * sessão, ele lê e grava aqui em vez de no servidor, então stepper, seletor
 * de embalagem e contador dos cards funcionam iguais.
 *
 * É só uma prévia: nada é reservado e nenhuma regra de compra roda aqui.
 * Quando a pessoa entra (ou termina de criar a conta), cada linha é passada
 * ao carrinho de verdade, que recusa o que recusaria (sem estoque, fora da
 * área, anúncio próprio) — e ela é avisada do que não entrou.
 *
 * localStorage (e não sessionStorage): criar a conta pode passar por outro
 * separador (link do e-mail) e o carrinho precisa sobreviver a isso.
 */
import { api } from './api'
import type { CartItem, CartProduto, CartVariante } from '../stores/CartStore'

const KEY = 'feirinha.carrinho_visitante'
const VALIDADE_MS = 24 * 60 * 60 * 1000
/** Tentativas antes de desistir (a conta pode estar parada nos Termos). */
const MAX_TENTATIVAS = 8

interface Guardado { itens: CartItem[]; em: number; tentativas: number }

function ler(): Guardado | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<Guardado>
    if (!v || !Array.isArray(v.itens) || typeof v.em !== 'number' || Date.now() - v.em > VALIDADE_MS) {
      limparCarrinhoVisitante()
      return null
    }
    const itens = v.itens.filter((i) => i?.produto?.id && i?.variante?.id && i.quantidade > 0)
    return { itens, em: v.em, tentativas: v.tentativas ?? 0 }
  } catch { return null }
}

function gravar(g: Guardado): void {
  try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* sem storage: o carrinho só não sobrevive ao reload */ }
}

export function lerCarrinhoVisitante(): CartItem[] {
  return ler()?.itens ?? []
}

export function salvarCarrinhoVisitante(itens: CartItem[]): void {
  if (itens.length === 0) { limparCarrinhoVisitante(); return }
  gravar({ itens, em: Date.now(), tentativas: 0 })
}

export function limparCarrinhoVisitante(): void {
  try { localStorage.removeItem(KEY) } catch { /* nada a limpar */ }
}

/** O pedaço do CartStore que o consumo usa (para o teste não precisar do Pinia). */
export interface CarrinhoDeVerdade {
  hydrate(force?: boolean): Promise<void>
  quantityOf(tipoId: string): number
  setQuantity(produto: CartProduto, variante: CartVariante, v: number | null): Promise<{ ok: boolean; error?: string }>
}

export interface ResultadoCarrinhoVisitante {
  /** `pendente`: ainda não deu (ex.: Termos pendentes) — o que falta fica guardado para a próxima tela. */
  estado: 'nada' | 'pendente' | 'concluido'
  /** Títulos que foram para o carrinho de verdade (ou já estavam lá). */
  adicionados: string[]
  recusados: { titulo: string; motivo: string }[]
}

/**
 * Chamado com a pessoa JÁ autenticada: passa cada linha da prévia ao carrinho
 * de verdade. A quantidade é a da prévia, limitada ao estoque de agora; se o
 * carrinho da conta já tinha mais, fica o que já tinha (não soma).
 */
export async function consumirCarrinhoVisitante(cart: CarrinhoDeVerdade): Promise<ResultadoCarrinhoVisitante> {
  const g = ler()
  const res: ResultadoCarrinhoVisitante = { estado: 'nada', adicionados: [], recusados: [] }
  if (!g || g.itens.length === 0) return res
  let restantes = [...g.itens]
  /** A linha foi resolvida (entrou ou foi recusada): sai do que está guardado. */
  const resolvida = (it: CartItem) => {
    restantes = restantes.filter((r) => r !== it)
    if (restantes.length === 0) limparCarrinhoVisitante()
    else gravar({ itens: restantes, em: g.em, tentativas: 0 })
  }
  const adiar = (): ResultadoCarrinhoVisitante => {
    if (g.tentativas + 1 >= MAX_TENTATIVAS) limparCarrinhoVisitante()
    else gravar({ itens: restantes, em: g.em, tentativas: g.tentativas + 1 })
    return { ...res, estado: res.adicionados.length + res.recusados.length > 0 ? 'concluido' : 'pendente' }
  }
  let hidratado = false
  for (const it of g.itens) {
    const nome = it.produto.titulo ?? 'Item'
    let r: Response
    try { r = await api.get(`/auth/produtos/${it.produto.id}`) } catch { return adiar() }
    if (r.status === 404) {
      res.recusados.push({ titulo: nome, motivo: 'o anúncio não está mais disponível' })
      resolvida(it)
      continue
    }
    // 401/403 (sessão ainda se formando, Termos pendentes) ou erro passageiro.
    if (!r.ok) return adiar()
    const p = await r.json().catch(() => null) as any
    const variantes: CartVariante[] = Array.isArray(p?.variantes) ? p.variantes : []
    const variante = variantes.find((v) => v.id === it.variante.id && v.disponivel > 0)
    if (!p || !variante) {
      res.recusados.push({ titulo: nome, motivo: 'está sem estoque no momento' })
      resolvida(it)
      continue
    }
    if (!hidratado) { await cart.hydrate(true); hidratado = true }
    const titulo: string = p.titulo ?? nome
    const desejada = Math.min(it.quantidade, variante.disponivel)
    if (cart.quantityOf(variante.id) >= desejada) {
      res.adicionados.push(titulo)
      resolvida(it)
      continue
    }
    const ok = await cart.setQuantity(
      { id: p.id, titulo: p.titulo ?? null, vendedor: p.vendedor ?? null, grupo_vendedor: p.grupo_vendedor ?? null, perecivel: p.perecivel ?? null, vendedor_perfil_fiscal: p.vendedor_fiscal?.perfil_fiscal ?? null },
      { id: variante.id, unidade: variante.unidade, quantidade_por_unidade: variante.quantidade_por_unidade, rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel },
      desejada,
    )
    if (ok.ok) res.adicionados.push(titulo)
    else res.recusados.push({ titulo, motivo: ok.error ?? 'não foi possível adicionar ao carrinho' })
    resolvida(it)
  }
  return { ...res, estado: 'concluido' }
}
