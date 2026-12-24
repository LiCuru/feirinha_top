import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from './sessaoNoPedido'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { useAuthStore } from '../stores/AuthStore'
import { getDeviceInfo } from './api'

/**
 * Falha de upload que acontece NO TELEFONE (foto que não decodifica, rede
 * que cai antes do servidor responder) não deixa rastro em lugar nenhum: o
 * log da API só vê o que chega. Desde 2026-11-06 o app conta ao servidor,
 * em uma linha, o que deu errado — contexto, mensagem, nome/tipo/tamanho
 * do arquivo e navegador. Vai para o console da API (`[Upload][cliente]`),
 * não para o banco. Nunca manda o conteúdo do arquivo. Falha em silêncio.
 */
export function reportarFalhaDeUpload(contexto: string, erro: unknown, file?: File | Blob | null): void {
  try {
    const auth = useAuthStore()
    if (!auth.sessionToken) return
    const di = getDeviceInfo()
    const corpo = {
      contexto,
      mensagem: erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro ?? 'erro desconhecido'),
      arquivo: file ? { nome: file instanceof File ? file.name : null, tipo: file.type || null, tamanho: file.size } : null,
      navegador: navigator.userAgent,
      pagina: window.location.pathname,
    }
    void fetch(`${ENDERECO_DE_REDE_DA_API}/auth/diagnostico/upload`, {
      method: 'POST',
      credentials: CREDENCIAIS_DA_SESSAO,
      headers: {
        'Content-Type': 'application/json',
        ...cabecalhoDeSessao(),
        'x-device-info': JSON.stringify({
          user_agent: di.user_agent, device_type: di.device_type, screen_resolution: di.screen_resolution,
          screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
        }),
      },
      body: JSON.stringify(corpo),
      keepalive: true,
    }).catch(() => { /* diagnóstico nunca atrapalha */ })
  } catch { /* idem */ }
}
