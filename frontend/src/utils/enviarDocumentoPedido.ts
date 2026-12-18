import { api } from './api'
import { confirmarArquivos } from './confirmarArquivo'
import { prepararArquivoParaEnvio } from './imageCompression'

/** Mesmo teto do servidor (MAX_FOTOS_DOCUMENTO). */
export const MAX_FOTOS_DOCUMENTO = 5
const MAX_BYTES = 5 * 1024 * 1024

/**
 * Resposta ao documento pedido pela moderação (pessoa e grupo): prévia, uma ou
 * mais fotos, e um envio só. `{ ok: false, erro: null }` = a pessoa desistiu.
 */
export async function enviarDocumentoPedido(opcoes: {
  files: File[]; rota: string; documento: string | null | undefined; accept: string; aoComecar: () => void
}): Promise<{ ok: boolean; erro: string | null }> {
  const fotos = await confirmarArquivos(opcoes.files, {
    titulo: `Enviar como "${opcoes.documento ?? 'documento'}"?`, confirmar: 'Enviar para a moderação',
    maximo: MAX_FOTOS_DOCUMENTO, accept: opcoes.accept,
  })
  if (!fotos) return { ok: false, erro: null }
  opcoes.aoComecar()
  try {
    const form = new FormData()
    for (const f of fotos) {
      // O tamanho vale depois da compressão: foto de celular costuma passar de 5 MB antes dela.
      const pronto = await prepararArquivoParaEnvio(f)
      if (pronto.size > MAX_BYTES) return { ok: false, erro: `"${f.name}" é muito grande (máximo 5MB)` }
      form.append('file', pronto, pronto.name)
    }
    const r = await api.postForm(opcoes.rota, form)
    const data = await r.json().catch(() => ({}))
    return r.ok ? { ok: true, erro: null } : { ok: false, erro: data?.error ?? 'Falha ao enviar o documento' }
  } catch { return { ok: false, erro: 'Erro ao enviar o documento' } }
}
