/**
 * "Anunciar" a partir do card da produção (2026-10-22).
 *
 * O botão no card de produto artesanal (Produção) leva ao Mercado e abre o
 * modal "+ Anunciar produto" já preenchido com o que a produção tem: nome,
 * descrição, fotos, as produções (atividades) para o vínculo e, sob a lente,
 * a pessoa responsável. A pessoa só completa preço e estoque.
 *
 * A entrega é por sessionStorage + `?anunciar=<id do produto>`: o Mercado lê o
 * pacote cujo id bate com a query e o descarta em seguida. Sem pacote (F5,
 * link colado), o modal abre vazio — nada quebra.
 */
export interface AnunciarPrefill {
  /** Produto artesanal de origem (id e nome, para o aviso no modal). */
  origem: { tipo: 'produto_artesanal'; id: string; nome: string | null }
  titulo: string
  descricao: string
  /** Fotos reaproveitadas: só as enviadas por quem vai anunciar (a API recusa as de outra pessoa). */
  imagens: { imagem_id: string; url: string }[]
  /** Quantas fotos ficaram de fora por serem de outra pessoa. */
  fotosDeOutros: number
  /** As produções (atividades) do produto: o anúncio nasce vinculado a elas. */
  atividade_ids: string[]
  /** Pessoa responsável (sob a lente de grupo); null = automático. */
  responsavel_pessoa_id: string | null
}

const CHAVE = 'feirinha:anunciar-prefill'

interface ProdutoParaAnunciar {
  id: string
  nome: string | null
  descricao: string | null
  imagens: { imagem_id?: string | null; url: string; creator: { id: string } | null }[]
  responsavel_pessoa_id?: string | null
  responsavel?: { id: string } | null
}
interface AtividadeParaAnunciar { id: string; deleted?: boolean }

/** Monta o pacote a partir do card (produto + produções dele). */
export function montarPrefillDeProduto(pr: ProdutoParaAnunciar, atividades: AtividadeParaAnunciar[], usuarioId: string | null): AnunciarPrefill {
  const minhas = pr.imagens.filter((i) => i.imagem_id && i.creator?.id === usuarioId)
  return {
    origem: { tipo: 'produto_artesanal', id: pr.id, nome: pr.nome },
    titulo: pr.nome ?? '',
    descricao: pr.descricao ?? '',
    imagens: minhas.map((i) => ({ imagem_id: i.imagem_id!, url: i.url })),
    fotosDeOutros: pr.imagens.filter((i) => i.imagem_id).length - minhas.length,
    atividade_ids: atividades.filter((a) => !a.deleted).map((a) => a.id),
    responsavel_pessoa_id: pr.responsavel_pessoa_id ?? pr.responsavel?.id ?? null,
  }
}

export function guardarPrefill(p: AnunciarPrefill): void {
  try { sessionStorage.setItem(CHAVE, JSON.stringify(p)) } catch { /* sem storage: o modal abre vazio */ }
}

/** Lê e descarta o pacote, se for do produto pedido. */
export function consumirPrefill(produtoId: string): AnunciarPrefill | null {
  let p: AnunciarPrefill | null = null
  try {
    const raw = sessionStorage.getItem(CHAVE)
    sessionStorage.removeItem(CHAVE)
    p = raw ? (JSON.parse(raw) as AnunciarPrefill) : null
  } catch { p = null }
  return p && p.origem?.id === produtoId ? p : null
}
