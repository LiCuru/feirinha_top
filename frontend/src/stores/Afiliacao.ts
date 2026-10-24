import { ref } from 'vue'
import { api } from '../utils/api'

/**
 * D71 (2026-10-24): a aba "Indicações" do menu de cima aparece só para quem
 * faz parte do grupo da Feirinha (quem pode vender a assinatura pelo link).
 * Uma pergunta barata ao servidor, guardada enquanto a sessão dura.
 */
export const souVendedora = ref(false)
let carregadoPara: string | null = null

export async function carregarSouVendedora(usuarioId: string | null | undefined): Promise<void> {
  if (!usuarioId) { souVendedora.value = false; carregadoPara = null; return }
  if (carregadoPara === usuarioId) return
  carregadoPara = usuarioId
  try {
    const res = await api.get('/auth/afiliacao/vendedora')
    souVendedora.value = res.ok ? (await res.json()).vendedora === true : false
  } catch {
    souVendedora.value = false
  }
}
