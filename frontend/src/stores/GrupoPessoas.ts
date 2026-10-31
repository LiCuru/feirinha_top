/**
 * Pessoas do grupo (D42): quem produz/vende pelo grupo, com ou sem conta.
 * Cache por lente — o seletor "De quem é" e as tags "De:" leem daqui.
 * Módulo-level refs (mesmo estilo de GrupoPermissoes).
 */
import { ref, computed, watch } from 'vue'
import { api } from '../utils/api'
import { grupoContexto } from './GrupoContexto'

export interface PessoaDoGrupo {
  id: string
  nome: string
  sem_conta: boolean
  usuario_id: string | null
  usuario: { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null } | null
  /** Só vem para quem gerencia ou vê o financeiro. */
  pix_key?: string | null
  /** 2026-10-26: pode ser vinculada como produtora de um anúncio. */
  produtora_autorizada?: boolean
}

/** Embed que planta/produto/anúncio/lançamento carregam. */
export interface ResponsavelRef { id: string; nome: string; sem_conta: boolean; removida?: boolean }

/** Valor especial do seletor "De quem é" do anúncio (2026-10-20): "Do grupo" —
 *  sem produtor, a venda não gera repasse. Vai à API como `do_grupo: true`. */
export const DONO_GRUPO_ANUNCIO = 'grupo'

export const pessoas = ref<PessoaDoGrupo[]>([])
export const pessoasLoading = ref(false)
let carregadoPara: string | null = null

export async function carregarPessoas(force = false): Promise<void> {
  const gid = grupoContexto.value?.id ?? null
  if (!gid) { pessoas.value = []; carregadoPara = null; return }
  if (!force && carregadoPara === gid) return
  pessoasLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${gid}/pessoas`)
    if (!res.ok) { pessoas.value = []; return }
    const lista = (await res.json()) as PessoaDoGrupo[]
    // Resposta atrasada de outra lente não sobrescreve a atual.
    if ((grupoContexto.value?.id ?? null) !== gid) return
    pessoas.value = Array.isArray(lista) ? lista : []
    carregadoPara = gid
  } catch {
    pessoas.value = []
  } finally {
    pessoasLoading.value = false
  }
}

export function invalidarPessoas(): void { carregadoPara = null }

export function nomePessoa(id: string | null | undefined): string | null {
  if (!id) return null
  return pessoas.value.find((p) => p.id === id)?.nome ?? null
}

/** Rótulo curto para tags: "Dona Cida" / "Dona Cida · sem conta". */
export function rotuloPessoa(p: PessoaDoGrupo | ResponsavelRef): string {
  return p.sem_conta ? `${p.nome} · sem conta` : p.nome
}

export const pessoasOptions = computed(() =>
  pessoas.value.map((p) => ({ label: rotuloPessoa(p), value: p.id })),
)
/** Anúncio (2026-10-26): só quem está marcada como produtora pelo grupo. */
export const produtorasOptions = computed(() =>
  pessoas.value.filter((p) => p.produtora_autorizada).map((p) => ({ label: rotuloPessoa(p), value: p.id })),
)

watch(() => grupoContexto.value?.id ?? null, () => {
  carregadoPara = null
  pessoas.value = []
}, { flush: 'sync' })
