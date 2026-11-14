import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { useAuthStore } from '../stores/AuthStore'
import { getDeviceInfo } from './api'
import { prepararArquivoParaEnvio } from './imageCompression'
import { reportarFalhaDeUpload } from './diagnosticoUpload'

/**
 * Sobe um arquivo de comprovante (imagem/PDF) e o anexa ao pedido — a mesma
 * chamada multipart serve o modal "Pagar com PIX", o checkout e o fluxo de
 * COMPARTILHAMENTO (share target: app do banco → compartilhar → Feirinha).
 *
 * Timeout explícito: upload + moderação + armazenamento levam segundos, e uma
 * conexão pendurada não pode deixar o botão em loading eterno — o abort
 * devolve o controle à UI com um erro claro.
 */
export async function enviarComprovanteArquivo(compraId: string, file: File, e2eId?: string | null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  const arquivo = await prepararArquivoParaEnvio(file)
  form.append('file', arquivo, arquivo.name)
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
  }).catch((e) => { reportarFalhaDeUpload('comprovante', e, file); throw e })
}

/** Mesmo upload multipart, para o comprovante de um LOTE de repasse
 *  grupo→produtor (admin financeiro anexa o Pix do rateio). */
export async function enviarComprovanteRepasseArquivo(loteId: string, file: File): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  const arquivo = await prepararArquivoParaEnvio(file)
  form.append('file', arquivo, arquivo.name)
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
  }).catch((e) => { reportarFalhaDeUpload('comprovante', e, file); throw e })
}

/** Mesmo upload multipart, para o RECIBO DA POSTAGEM nos Correios de um
 *  pedido (método correios): quem posta anexa junto com o valor pago no
 *  balcão — ou depois, pelo Histórico de entregas. Bucket privado; um por
 *  pedido (reenviar substitui). */
export async function enviarComprovanteFreteArquivo(compraId: string, file: File): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  const arquivo = await prepararArquivoParaEnvio(file)
  form.append('file', arquivo, arquivo.name)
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
  }).catch((e) => { reportarFalhaDeUpload('comprovante', e, file); throw e })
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
export async function enviarComprovanteReembolsoArquivo(compraId: string, file: File, e2eId: string | null = null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  const arquivo = await prepararArquivoParaEnvio(file)
  form.append('file', arquivo, arquivo.name)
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
  }).catch((e) => { reportarFalhaDeUpload('comprovante', e, file); throw e })
}

/** Reembolso pelo vendedor (ou aceite de devolução, que desemboca no mesmo
 *  reembolso). Multipart com `file` = comprovante da transferência feita por
 *  fora — no modo manual o servidor recusa sem ele; com PSP real é opcional.
 *  Sem arquivo manda o multipart vazio mesmo (o servidor lê `file` ausente). */
export async function reembolsarComArquivo(compraId: string, file: File | null, aceiteDevolucao = false, e2eId: string | null = null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  if (file) { const arquivo = await prepararArquivoParaEnvio(file); form.append('file', arquivo, arquivo.name) }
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
  }).catch((e) => { reportarFalhaDeUpload('comprovante', e, file); throw e })
}

/** Nota fiscal do pedido: arquivo (PDF/foto) + chave opcional, no mesmo
 *  multipart (POST /auth/compras/:id/nota-fiscal, bucket privado). */
export async function enviarNotaFiscalArquivo(compraId: string, file: File, chave?: string | null): Promise<Response> {
  const auth = useAuthStore()
  const form = new FormData()
  const arquivo = await prepararArquivoParaEnvio(file)
  form.append('file', arquivo, arquivo.name)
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
  }).catch((e) => { reportarFalhaDeUpload('comprovante', e, file); throw e })
}
