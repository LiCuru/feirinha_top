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
/**
 * Estado da chamada no card de quem entrega (D125):
 *   pedido_em sem aceito_em : um entregador pediu e espera a confirmação;
 *   aceito_em               : quem vende confirmou.
 */
export interface MotoboyChamada {
  chamado_em: string | null
  valor: number | null
  pedido_em?: string | null
  aceito_em: string | null
  nome: string | null
  whatsapp: string | null
  /** O entregador avisou que entregou. Não é a baixa: falta "Registrar entrega". */
  avisou_entrega_em?: string | null
  /** Tem conta com documento de identidade aprovado pela moderação. */
  identificado?: boolean
}

/** Quem está logado, visto como entregador: dados da conta e estado do documento. */
export interface Entregador {
  nome: string | null
  /** CPF da própria conta, só dígitos (null = ainda não cadastrou). */
  cpf: string | null
  whatsapp: string | null
  identidade: 'nenhum' | 'pendente' | 'aprovada' | 'rejeitada'
  identidade_motivo: string | null
  /** Já pode pedir corridas (nome e CPF na conta e identidade aprovada). */
  pode: boolean
}

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const km = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`

/** Hora do aviso ("14:05"), ou dia e hora se não foi hoje ("10/12 14:05"). */
export function horaDoAviso(iso: string, agora: Date = new Date()): string {
  const d = new Date(iso)
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === agora.toDateString()
    ? hora
    : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`
}

export function pontoEmTexto(p: PontoResumo): string {
  const cidade = p.cidade && p.uf ? `${p.cidade}/${p.uf}` : p.cidade ?? ''
  return [p.bairro, cidade].filter(Boolean).join(', ') || 'endereço a combinar'
}

/** A página de cadastro de entregador, que quem vende envia aos motoboys dela. */
export function linkDoCadastro(origem: string = window.location.origin): string {
  return `${origem}/entregador`
}

/** O convite que quem vende envia ao grupo antes da primeira corrida. */
export function mensagemDoCadastro(link: string, nomeDaFeirinha: string): string {
  return [
    `🛵 *Cadastro de entregador na ${nomeDaFeirinha}*`,
    'Para pegar as minhas entregas pelo link, cada um precisa de uma conta com documento de identidade conferido. É uma vez só:',
    link,
  ].join('\n')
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
    'Para pedir a corrida, toque no link. É preciso ter cadastro de entregador (conta com documento conferido); eu confirmo quem vai:',
    link,
  ].filter((l) => l !== null).join('\n')
}

/** Abre o WhatsApp de quem toca, com o texto pronto, para escolher o grupo. */
export function linkCompartilharWhatsapp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`
}
