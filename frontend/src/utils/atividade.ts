// Vocabulário e tipos da entidade única `atividade` (plantio / colheita /
// fabricação). Compartilhado pela lista em MinhasPlantas.vue e pelo detalhe
// (AtividadeDetailView.vue) para que rótulo, ícone e formatação de data sejam
// os mesmos em todo lugar.

export type AtividadeTipo = 'plantio' | 'colheita' | 'fabricacao'
export type Visibility = 'private' | 'public' | 'super_public'

export interface UserChipShape { id: string; username_slug: string | null; nome: string | null }

/** Resumo de lista (GET /auth/plantas/:id/atividades etc.). */
export interface AtividadeResumo {
  id: string
  tipo: AtividadeTipo
  subtipo: string | null
  especie_id?: string | null
  grupo_id?: string | null
  planta_ou_semente_id?: string | null
  produto_artesanal_id?: string | null
  origem_id?: string | null
  data: string | null
  quantidade?: number | string | null
  unidade_id?: string | null
  unidade?: { id: string; unidade: string } | null
  lote?: string | null
  taxa_germinacao?: number | string | null
  descricao: string | null
  visibility: Visibility
  denounced?: boolean
  imagem_url?: string | null
  creator?: UserChipShape | null
  horas?: number
  created_at?: string
}

export const TIPO_LABELS: Record<AtividadeTipo, string> = {
  plantio: 'Plantio',
  colheita: 'Colheita',
  fabricacao: 'Fabricação',
}

/** Opções do seletor de tipo (criação). */
export const TIPO_OPTIONS = (Object.keys(TIPO_LABELS) as AtividadeTipo[]).map((t) => ({
  label: TIPO_LABELS[t], value: t,
}))

// Sugestões de subtipo da fabricação — o select aceita texto livre (tag), o
// backend guarda qualquer rótulo até 30 caracteres.
export const SUBTIPO_SUGESTOES = [
  { label: 'Extração',      value: 'extracao' },
  { label: 'Fermentação',   value: 'fermentacao' },
  { label: 'Secagem',       value: 'secagem' },
  { label: 'Limpeza',       value: 'limpeza' },
  { label: 'Tratamento',    value: 'tratamento' },
  { label: 'Armazenamento', value: 'armazenamento' },
  { label: 'Fabricação',    value: 'fabricacao' },
  { label: 'Pintura',       value: 'pintura' },
  { label: 'Outro',         value: 'outro' },
]
const SUBTIPO_LABELS: Record<string, string> = Object.fromEntries(
  SUBTIPO_SUGESTOES.map((s) => [s.value, s.label]),
)

export function subtipoLabel(s: string | null | undefined): string | null {
  if (!s) return null
  return SUBTIPO_LABELS[s] ?? s
}

/** "Plantio" / "Colheita" / "Fabricação (secagem)". */
export function atividadeRotulo(a: { tipo: AtividadeTipo; subtipo?: string | null }): string {
  const base = TIPO_LABELS[a.tipo] ?? a.tipo
  const sub = subtipoLabel(a.subtipo)
  return sub ? `${base} (${sub})` : base
}

/**
 * Campos só de data (@db.Date) chegam como meia-noite UTC — formata em UTC ou
 * o dia recua um em fusos negativos. Timestamps reais (created_at) ficam no
 * horário local.
 */
export function fmtDataAtividade(s: string | null | undefined, fallback = 'sem data'): string {
  if (!s) return fallback
  const dateOnly = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(s)
  return new Date(s).toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    ...(dateOnly ? { timeZone: 'UTC' } : {}),
  })
}

/** Ordena por `data` desc (sem data por último), desempate por created_at desc. */
export function ordenarAtividades<T extends { data: string | null; created_at?: string }>(lista: T[]): T[] {
  return [...lista].sort((a, b) => {
    const da = a.data ? Date.parse(a.data) : -Infinity
    const db = b.data ? Date.parse(b.data) : -Infinity
    if (da !== db) return db - da
    const ca = a.created_at ? Date.parse(a.created_at) : 0
    const cb = b.created_at ? Date.parse(b.created_at) : 0
    return cb - ca
  })
}

/** Caminhos dos ícones SVG (viewBox 0 0 24 24) por tipo. */
export const TIPO_ICON_PATHS: Record<AtividadeTipo, string> = {
  // folha
  plantio: 'M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z',
  // cesta
  colheita: 'M5.5,21C4.72,21 4.04,20.55 3.71,19.86L1.25,11H22.75L20.29,19.86C19.96,20.55 19.28,21 18.5,21H5.5M22,10H2V8H4.11L7.5,2.5L9.21,3.5L6.5,8H17.5L14.79,3.5L16.5,2.5L19.89,8H22V10M9,13V17H11V13H9M13,13V17H15V13H13Z',
  // frasco
  fabricacao: 'M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z',
}

export const VIS_LABELS: Record<Visibility, string> = {
  private: 'Privado',
  public: 'Amigos',
  super_public: 'Público',
}

export const VIS_PATHS: Record<Visibility, string> = {
  private:      'M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.1 14.8,9.5V11C15.4,11 16,11.6 16,12.3V15.8C16,16.4 15.4,17 14.7,17H9.2C8.6,17 8,16.4 8,15.7V12.2C8,11.6 8.6,11 9.2,11V9.5C9.2,8.1 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,9.5V11H13.5V9.5C13.5,8.7 12.8,8.2 12,8.2Z',
  public:       'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.89 1.97 2.45 1.97 4.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  super_public: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5z',
}

// n-date-picker devolve epoch (meia-noite local). toISOString() converte para
// UTC e muda o dia em fusos negativos — monta YYYY-MM-DD dos componentes locais.
export function localISO(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
