/**
 * Motoboy chamado pelo WhatsApp (2026-11-30, D114): a mensagem que vai ao
 * grupo dos motoboys e os links. O servidor devolve só os dados (`resumo`) e
 * o `ref` do link; o texto é montado aqui, com o endereço do site em que a
 * pessoa está.
 */
export interface PontoResumo { bairro: string | null; cidade: string | null; uf: string | null }
export interface CorridaResumo {
  loja: string | null
  retirada: PontoResumo
  entrega: PontoResumo
  distancia_km: number | null
  valor: number
  volumes: number
}
/** Estado da chamada no card de quem entrega. `aceito_em` null = aguardando aceite. */
export interface MotoboyChamada {
  chamado_em: string | null
  valor: number | null
  aceito_em: string | null
  nome: string | null
  whatsapp: string | null
}

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const km = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`

export function pontoEmTexto(p: PontoResumo): string {
  const cidade = p.cidade && p.uf ? `${p.cidade}/${p.uf}` : p.cidade ?? ''
  return [p.bairro, cidade].filter(Boolean).join(', ') || 'endereço a combinar'
}

export function linkDaCorrida(ref: string, origem: string = window.location.origin): string {
  return `${origem}/corrida/${ref}`
}

/** O texto que a pessoa envia ao grupo. Sem rua, sem nome de quem compra, sem telefone. */
export function mensagemDaCorrida(r: CorridaResumo, link: string): string {
  return [
    '🛵 *Entrega disponível*',
    `Retirada: ${r.loja ? `${r.loja}, ` : ''}${pontoEmTexto(r.retirada)}`,
    `Entrega: ${pontoEmTexto(r.entrega)}`,
    r.distancia_km != null ? `Distância: ${km(r.distancia_km)}` : null,
    `Valor da corrida: ${brl(r.valor)}`,
    '',
    'Para aceitar, toque no link. O primeiro que aceitar leva:',
    link,
  ].filter((l) => l !== null).join('\n')
}

/** Abre o WhatsApp de quem toca, com o texto pronto, para escolher o grupo. */
export function linkCompartilharWhatsapp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`
}
