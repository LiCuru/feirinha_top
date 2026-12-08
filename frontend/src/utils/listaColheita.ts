// "Para colher e separar" (2026-11-17) — o topo de Minhas Vendas / Nossas
// Vendas. Soma os itens dos pedidos que já estão PAGOS e ainda não foram
// separados: é o que a produtora precisa colher, separar e levar antes de
// montar as cestas, sem abrir pedido por pedido.
//
// Duas decisões da operadora:
//  1. Pedido com comprovante enviado mas SEM baixa não entra na soma
//     principal (ninguém colhe para um Pix que não caiu) — vai numa lista
//     à parte, "aguardando baixa", só para planejamento.
//  2. Numa venda de grupo, o agrupamento é por PRODUTORA (`item.produtora`,
//     congelada no split da compra — inclui pessoa sem conta e "do grupo").
//     Compra antiga sem esse dado cai em quem publicou (`item.vendedor`).
//
// Puro (sem Vue, sem rede): a tela passa as vendas que já carregou.

export interface ColheitaItem {
  titulo: string | null
  unidade: string | null
  rotulo?: string | null
  quantidade: number
  quantidade_por_unidade?: number | null
  /** Anúncio de origem — a linha vira um link para o card do produto. */
  post_id?: string | null
  vendedor?: { id: string; nome: string | null; username_slug: string | null } | null
  produtora?: { chave: string; usuario_id: string | null; nome: string | null; do_grupo: boolean } | null
}
export interface ColheitaVenda {
  id: string
  status: string
  pix?: { comprovante?: unknown } | null
  itens: ColheitaItem[]
}

/** Uma linha somada: anúncio + variante (unidade, tamanho do pacote, rótulo). */
export interface ColheitaLinha {
  chave: string
  titulo: string
  unidade: string | null
  rotulo: string | null
  /** Tamanho do pacote na unidade (ex.: 0,2 kg). Null/1 = a própria unidade. */
  porUnidade: number | null
  /** Quantos pacotes/unidades, somados entre os pedidos. */
  quantidade: number
  /** Em quantos pedidos este produto aparece. */
  pedidos: number
  /**
   * Anúncio que a linha abre ao ser tocada. A soma junta por ANÚNCIO +
   * variante: dois anúncios diferentes com o mesmo nome (dois brincos
   * chamados "Brinco") ficam em duas linhas, cada uma abrindo o seu. Null =
   * item sem anúncio de origem (aí a soma é por nome + variante).
   */
  postId: string | null
}
export interface ColheitaGrupo {
  chave: string
  nome: string
  doGrupo: boolean
  /** A produtora é quem está olhando a tela. */
  meu: boolean
  /** Pagos, ainda não separados: colher agora. */
  linhas: ColheitaLinha[]
  /** Comprovante enviado, baixa ainda não dada: só planejamento. */
  aguardando: ColheitaLinha[]
}
export interface ListaColheita {
  grupos: ColheitaGrupo[]
  /** Soma de todas as produtoras (o que chega para montar as cestas). */
  total: ColheitaLinha[]
  totalAguardando: ColheitaLinha[]
  /** Pedidos pagos esperando separação / com comprovante esperando baixa. */
  pedidos: number
  pedidosAguardando: number
}

export type FaseColheita = 'colher' | 'aguardando' | null

/** Em que lista o pedido entra. Separado em diante já saiu da roça. */
export function faseColheita(c: ColheitaVenda): FaseColheita {
  if (c.status === 'pago') return 'colher'
  if (c.status === 'pending' && !!c.pix?.comprovante) return 'aguardando'
  return null
}

const CHAVE_INDEFINIDA = 'indefinido'

function donoDoItem(i: ColheitaItem): { chave: string; nome: string; doGrupo: boolean; usuarioId: string | null } {
  if (i.produtora) {
    return {
      chave: i.produtora.chave,
      nome: i.produtora.do_grupo ? 'Do grupo' : (i.produtora.nome ?? 'Sem nome'),
      doGrupo: i.produtora.do_grupo,
      usuarioId: i.produtora.usuario_id,
    }
  }
  if (i.vendedor) {
    return { chave: `usuario:${i.vendedor.id}`, nome: i.vendedor.nome ?? i.vendedor.username_slug ?? 'Sem nome', doGrupo: false, usuarioId: i.vendedor.id }
  }
  return { chave: CHAVE_INDEFINIDA, nome: 'Sem produtora definida', doGrupo: false, usuarioId: null }
}

function chaveLinha(i: ColheitaItem): string {
  const titulo = (i.titulo ?? '').trim().toLocaleLowerCase('pt-BR')
  const porUnidade = i.quantidade_por_unidade && i.quantidade_por_unidade !== 1 ? i.quantidade_por_unidade : 1
  // O anúncio entra na chave (2026-12-07): só pelo nome, dois produtos
  // diferentes com o mesmo título viravam "2 unidades" de um só, e a linha
  // abria apenas o primeiro. Quem separa precisa pegar um de cada.
  return [i.post_id ?? '', titulo, (i.unidade ?? '').trim().toLocaleLowerCase('pt-BR'), porUnidade, (i.rotulo ?? '').trim().toLocaleLowerCase('pt-BR')].join('|')
}

/** Soma `i` em `linhas` (por anúncio + variante); `vendaId` conta os pedidos. */
function somar(linhas: Map<string, ColheitaLinha & { _vendas: Set<string> }>, i: ColheitaItem, vendaId: string) {
  const chave = chaveLinha(i)
  let l = linhas.get(chave)
  if (!l) {
    l = {
      chave,
      titulo: (i.titulo ?? '').trim() || 'Item',
      unidade: i.unidade?.trim() || null,
      rotulo: i.rotulo?.trim() || null,
      porUnidade: i.quantidade_por_unidade && i.quantidade_por_unidade !== 1 ? i.quantidade_por_unidade : null,
      quantidade: 0,
      pedidos: 0,
      postId: null,
      _vendas: new Set(),
    }
    linhas.set(chave, l)
  }
  if (!l.postId && i.post_id) l.postId = i.post_id
  l.quantidade += i.quantidade
  l._vendas.add(vendaId)
  l.pedidos = l._vendas.size
}

const porTitulo = (a: ColheitaLinha, b: ColheitaLinha) =>
  a.titulo.localeCompare(b.titulo, 'pt-BR') || (a.porUnidade ?? 1) - (b.porUnidade ?? 1) || (a.rotulo ?? '').localeCompare(b.rotulo ?? '', 'pt-BR')

function fechar(linhas: Map<string, ColheitaLinha & { _vendas: Set<string> }>): ColheitaLinha[] {
  return [...linhas.values()]
    .map(({ _vendas: _, ...l }) => l)
    .sort(porTitulo)
}

/**
 * Monta a lista a partir das vendas carregadas.
 * `meuId`: id de quem está olhando — o grupo dela vem primeiro, marcado `meu`.
 */
export function montarListaColheita(vendas: ColheitaVenda[], meuId: string | null = null): ListaColheita {
  type Acc = Map<string, ColheitaLinha & { _vendas: Set<string> }>
  const grupos = new Map<string, { chave: string; nome: string; doGrupo: boolean; meu: boolean; linhas: Acc; aguardando: Acc }>()
  const total: Acc = new Map()
  const totalAguardando: Acc = new Map()
  let pedidos = 0
  let pedidosAguardando = 0

  for (const c of vendas) {
    const fase = faseColheita(c)
    if (!fase || !c.itens?.length) continue
    if (fase === 'colher') pedidos++
    else pedidosAguardando++
    for (const i of c.itens) {
      if (!(i.quantidade > 0)) continue
      const dono = donoDoItem(i)
      let g = grupos.get(dono.chave)
      if (!g) {
        g = { chave: dono.chave, nome: dono.nome, doGrupo: dono.doGrupo, meu: !!meuId && dono.usuarioId === meuId, linhas: new Map(), aguardando: new Map() }
        grupos.set(dono.chave, g)
      }
      somar(fase === 'colher' ? g.linhas : g.aguardando, i, c.id)
      somar(fase === 'colher' ? total : totalAguardando, i, c.id)
    }
  }

  // Ordem: quem está olhando primeiro; "do grupo" e "sem produtora" por último.
  const peso = (g: { meu: boolean; doGrupo: boolean; chave: string }) =>
    g.meu ? 0 : g.chave === CHAVE_INDEFINIDA ? 3 : g.doGrupo ? 2 : 1
  return {
    grupos: [...grupos.values()]
      .sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'pt-BR'))
      .map((g) => ({ chave: g.chave, nome: g.nome, doGrupo: g.doGrupo, meu: g.meu, linhas: fechar(g.linhas), aguardando: fechar(g.aguardando) })),
    total: fechar(total),
    totalAguardando: fechar(totalAguardando),
    pedidos,
    pedidosAguardando,
  }
}

const num = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 })

/** "Tomate" ou "Tomate (caixa)" — o rótulo da variante entra no nome. */
export function nomeDaLinha(l: ColheitaLinha): string {
  return l.rotulo ? `${l.titulo} (${l.rotulo})` : l.titulo
}

/**
 * Quanto colher, por extenso: "12 kg"; com pacote de tamanho próprio,
 * "5 × 0,2 kg (1 kg)" — quantos pacotes separar e quanto isso dá no total.
 */
export function quantidadeDaLinha(l: ColheitaLinha): string {
  const un = l.unidade ? ` ${l.unidade}` : ''
  if (l.porUnidade) return `${num(l.quantidade)} × ${num(l.porUnidade)}${un} (${num(l.quantidade * l.porUnidade)}${un})`
  return `${num(l.quantidade)}${un}`
}
