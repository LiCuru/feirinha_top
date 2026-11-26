/**
 * Intenção de compra de quem ainda não entrou (2026-11-26).
 *
 * A visitante toca em "Entrar para comprar" num anúncio. Em vez de só mandar
 * para o login e deixar que ela ache o produto de novo depois, o app GUARDA
 * qual era o produto; assim que ela entra (ou termina de criar a conta), o
 * item vai sozinho para o carrinho e o carrinho abre.
 *
 * Não é um carrinho de visitante: guarda UM anúncio, no aparelho, por 24 h.
 * Nenhuma regra de compra muda — quem adiciona é o carrinho de sempre, já
 * com a conta, e ele recusa o que recusaria (sem estoque, fora da área,
 * anúncio próprio).
 *
 * localStorage (e não sessionStorage): criar a conta pode passar por outro
 * separador (link do e-mail) e a intenção precisa sobreviver a isso.
 */
import { api } from './api'

const KEY = 'feirinha.intencao_de_compra'
const VALIDADE_MS = 24 * 60 * 60 * 1000
/** Tentativas antes de desistir (a conta pode estar parada nos Termos). */
const MAX_TENTATIVAS = 8

export interface IntencaoDeCompra {
  produtoId: string
  /** Embalagem escolhida, quando a tela sabia; senão a primeira com estoque. */
  tipoId: string | null
  titulo: string | null
  em: number
  tentativas: number
}

export function guardarIntencaoDeCompra(produtoId: string, titulo?: string | null, tipoId?: string | null): void {
  if (!produtoId) return
  const v: IntencaoDeCompra = { produtoId, tipoId: tipoId ?? null, titulo: titulo ?? null, em: Date.now(), tentativas: 0 }
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* sem storage: a pessoa só não ganha o atalho */ }
}

export function lerIntencaoDeCompra(): IntencaoDeCompra | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<IntencaoDeCompra>
    if (!v || typeof v.produtoId !== 'string' || typeof v.em !== 'number' || Date.now() - v.em > VALIDADE_MS) {
      limparIntencaoDeCompra()
      return null
    }
    return { produtoId: v.produtoId, tipoId: v.tipoId ?? null, titulo: v.titulo ?? null, em: v.em, tentativas: v.tentativas ?? 0 }
  } catch { return null }
}

export function limparIntencaoDeCompra(): void {
  try { localStorage.removeItem(KEY) } catch { /* nada a limpar */ }
}

interface Variante { id: string; unidade: string | null; quantidade_por_unidade: number | null; rotulo: string | null; preco: number | null; disponivel: number }

/** O pedaço do CartStore que o consumo usa (para o teste não precisar do Pinia). */
export interface CarrinhoParaIntencao {
  hydrate(force?: boolean): Promise<void>
  quantityOf(tipoId: string): number
  setQuantity(produto: any, variante: any, v: number | null): Promise<{ ok: boolean; error?: string }>
}

export type ResultadoIntencao =
  | { estado: 'nada' }
  /** Ainda não deu (ex.: Termos pendentes): fica guardada para a próxima tela. */
  | { estado: 'pendente' }
  | { estado: 'adicionado'; titulo: string | null; jaEstava: boolean }
  | { estado: 'desistiu'; titulo: string | null; motivo: string }

/**
 * Chamado com a pessoa JÁ autenticada. Busca o anúncio, escolhe a embalagem e
 * põe 1 unidade no carrinho (se já houver, não soma outra).
 */
export async function consumirIntencaoDeCompra(cart: CarrinhoParaIntencao): Promise<ResultadoIntencao> {
  const it = lerIntencaoDeCompra()
  if (!it) return { estado: 'nada' }
  const adiar = (): ResultadoIntencao => {
    if (it.tentativas + 1 >= MAX_TENTATIVAS) { limparIntencaoDeCompra(); return { estado: 'nada' } }
    try { localStorage.setItem(KEY, JSON.stringify({ ...it, tentativas: it.tentativas + 1 })) } catch { /* segue */ }
    return { estado: 'pendente' }
  }
  let r: Response
  try { r = await api.get(`/auth/produtos/${it.produtoId}`) } catch { return adiar() }
  if (r.status === 404) {
    limparIntencaoDeCompra()
    return { estado: 'desistiu', titulo: it.titulo, motivo: 'o anúncio não está mais disponível' }
  }
  // 401/403 (sessão ainda se formando, Termos pendentes) ou erro passageiro.
  if (!r.ok) return adiar()
  const p = await r.json().catch(() => null) as any
  const titulo: string | null = p?.titulo ?? it.titulo
  const variantes: Variante[] = Array.isArray(p?.variantes) ? p.variantes : []
  const variante = variantes.find((v) => v.id === it.tipoId && v.disponivel > 0) ?? variantes.find((v) => v.disponivel > 0) ?? null
  if (!p || !variante) {
    limparIntencaoDeCompra()
    return { estado: 'desistiu', titulo, motivo: 'está sem estoque no momento' }
  }
  await cart.hydrate(true)
  if (cart.quantityOf(variante.id) > 0) {
    limparIntencaoDeCompra()
    return { estado: 'adicionado', titulo, jaEstava: true }
  }
  const res = await cart.setQuantity(
    { id: p.id, titulo: p.titulo ?? null, vendedor: p.vendedor ?? null, grupo_vendedor: p.grupo_vendedor ?? null, perecivel: p.perecivel ?? null, origem_animal: p.origem_animal ?? null, registro_sanitario: p.registro_sanitario ?? null, vendedor_perfil_fiscal: p.vendedor_fiscal?.perfil_fiscal ?? null },
    { id: variante.id, unidade: variante.unidade, quantidade_por_unidade: variante.quantidade_por_unidade, rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel },
    1,
  )
  limparIntencaoDeCompra()
  if (!res.ok) return { estado: 'desistiu', titulo, motivo: res.error ?? 'não foi possível adicionar ao carrinho' }
  return { estado: 'adicionado', titulo, jaEstava: false }
}
