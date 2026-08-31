import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { useAuthStore } from '../stores/AuthStore'
import { getDeviceInfo } from './api'

/**
 * Sobe um arquivo de comprovante (imagem/PDF) e o anexa ao pedido — a mesma
 * chamada multipart serve o modal "Pagar com PIX", o checkout e o fluxo de
 * COMPARTILHAMENTO (share target: app do banco → compartilhar → Feirinha).
 *
 * Timeout explícito: upload + moderação + armazenamento levam segundos, e uma
 * conexão pendurada não pode deixar o botão em loading eterno — o abort
 * devolve o controle à UI com um erro claro.
 */
export function enviarComprovanteArquivo(compraId: string, file: File, e2eId?: string | null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  form.append('file', file, file.name)
  // E2E opcional (D37): o vendedor procura este código no extrato.
  if (e2eId?.trim()) form.append('e2e_id', e2eId.trim())
  const di = getDeviceInfo()
  return fetch(`${ENDERECO_DE_REDE_DA_API}/auth/compras/${compraId}/comprovante/arquivo`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent: di.user_agent,
        device_type: di.device_type,
        screen_resolution: di.screen_resolution,
        screen_color_depth: di.screen_color_depth,
        pixel_ratio: di.pixel_ratio,
      }),
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
}

/** Mesmo upload multipart, para o comprovante de um LOTE de repasse
 *  grupo→produtor (admin financeiro anexa o Pix do rateio). */
export function enviarComprovanteRepasseArquivo(loteId: string, file: File): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  form.append('file', file, file.name)
  const di = getDeviceInfo()
  return fetch(`${ENDERECO_DE_REDE_DA_API}/auth/repasses-lote/${loteId}/comprovante/arquivo`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent: di.user_agent,
        device_type: di.device_type,
        screen_resolution: di.screen_resolution,
        screen_color_depth: di.screen_color_depth,
        pixel_ratio: di.pixel_ratio,
      }),
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
}

/** Mesmo upload multipart, para o RECIBO DA POSTAGEM nos Correios de um
 *  pedido (método correios): quem posta anexa junto com o valor pago no
 *  balcão — ou depois, pelo Histórico de entregas. Bucket privado; um por
 *  pedido (reenviar substitui). */
export function enviarComprovanteFreteArquivo(compraId: string, file: File): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  form.append('file', file, file.name)
  const di = getDeviceInfo()
  return fetch(`${ENDERECO_DE_REDE_DA_API}/auth/compras/${compraId}/frete-comprovante/arquivo`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent: di.user_agent,
        device_type: di.device_type,
        screen_resolution: di.screen_resolution,
        screen_color_depth: di.screen_color_depth,
        pixel_ratio: di.pixel_ratio,
      }),
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
}

/** Comprovante do Pix da MENSALIDADE de quem vende (perfil / dados do grupo).
 *  Vai com o que a pessoa declarou (meses, E2E opcional, observação); fica
 *  "pendente" até o admin financeiro conferir o extrato. Bucket privado. */
export function enviarComprovanteAssinaturaArquivo(file: File, dados: { grupoId?: string | null; meses: number; pixE2e?: string | null; observacao?: string | null }): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  form.append('file', file, file.name)
  form.append('meses', String(dados.meses))
  if (dados.grupoId) form.append('grupo_id', dados.grupoId)
  if (dados.pixE2e?.trim()) form.append('pix_e2e', dados.pixE2e.trim())
  if (dados.observacao?.trim()) form.append('observacao', dados.observacao.trim())
  const di = getDeviceInfo()
  return fetch(`${ENDERECO_DE_REDE_DA_API}/auth/assinatura/comprovante/arquivo`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent: di.user_agent,
        device_type: di.device_type,
        screen_resolution: di.screen_resolution,
        screen_color_depth: di.screen_color_depth,
        pixel_ratio: di.pixel_ratio,
      }),
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
}

/** Erro de timeout do fetch acima — a UI diferencia "demorou demais" de outros erros. */
export function ehTimeout(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'TimeoutError'
}

/** Mesmo upload multipart, para o COMPROVANTE DO REEMBOLSO (modo manual: o
 *  vendedor devolve o Pix por fora e anexa a prova). Bucket privado; um por
 *  pedido (reenviar substitui e zera a confirmação do comprador). */
/** Identificador Pix (E2E) informado junto com o comprovante — opcional; o
 *  servidor valida formato e rejeita reuso. Vai no multipart como `e2e_id`. */
export function enviarComprovanteReembolsoArquivo(compraId: string, file: File, e2eId: string | null = null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  form.append('file', file, file.name)
  if (e2eId?.trim()) form.append('e2e_id', e2eId.trim())
  const di = getDeviceInfo()
  return fetch(`${ENDERECO_DE_REDE_DA_API}/auth/compras/${compraId}/reembolso-comprovante/arquivo`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent: di.user_agent,
        device_type: di.device_type,
        screen_resolution: di.screen_resolution,
        screen_color_depth: di.screen_color_depth,
        pixel_ratio: di.pixel_ratio,
      }),
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
}

/** Reembolso pelo vendedor (ou aceite de devolução, que desemboca no mesmo
 *  reembolso). Multipart com `file` = comprovante da transferência feita por
 *  fora — no modo manual o servidor recusa sem ele; com PSP real é opcional.
 *  Sem arquivo manda o multipart vazio mesmo (o servidor lê `file` ausente). */
export function reembolsarComArquivo(compraId: string, file: File | null, aceiteDevolucao = false, e2eId: string | null = null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  if (file) form.append('file', file, file.name)
  if (file && e2eId?.trim()) form.append('e2e_id', e2eId.trim())
  const di = getDeviceInfo()
  const rota = aceiteDevolucao ? 'devolucao/aceitar' : 'reembolsar'
  return fetch(`${ENDERECO_DE_REDE_DA_API}/auth/compras/${compraId}/${rota}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent: di.user_agent,
        device_type: di.device_type,
        screen_resolution: di.screen_resolution,
        screen_color_depth: di.screen_color_depth,
        pixel_ratio: di.pixel_ratio,
      }),
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
}

/** Nota fiscal do pedido: arquivo (PDF/foto) + chave opcional, no mesmo
 *  multipart (POST /auth/compras/:id/nota-fiscal, bucket privado). */
export function enviarNotaFiscalArquivo(compraId: string, file: File, chave?: string | null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  form.append('file', file, file.name)
  if (chave?.trim()) form.append('chave', chave.trim())
  const di = getDeviceInfo()
  return fetch(`${ENDERECO_DE_REDE_DA_API}/auth/compras/${compraId}/nota-fiscal`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.sessionToken}`,
      'x-device-info': JSON.stringify({
        user_agent: di.user_agent,
        device_type: di.device_type,
        screen_resolution: di.screen_resolution,
        screen_color_depth: di.screen_color_depth,
        pixel_ratio: di.pixel_ratio,
      }),
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
}
