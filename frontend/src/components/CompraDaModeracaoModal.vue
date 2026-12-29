<template>
  <!-- D179: "Ver a compra". Só leitura; o servidor só abre pedido com
       reclamação ou denúncia ligada e registra cada abertura. -->
  <n-modal v-model:show="aberto" :mask-closable="false" preset="card" title="Compra" style="width: 94vw; max-width: 620px;">
    <n-spin v-if="carregando" />
    <p v-else-if="erro" data-test="ver-compra-erro">{{ erro }}</p>
    <div v-else-if="c" class="compra" data-test="ver-compra">
      <p>
        <strong>Pedido {{ c.id.slice(0, 8) }}</strong> · {{ STATUS_LABEL_PT[c.status] ?? c.status }} · {{ brl(c.total) }}<br>
        {{ c.comprador }} comprou de {{ c.vendedor }} em {{ data(c.criado_em) }}.
        <template v-if="c.pago_em"> Pago em {{ data(c.pago_em) }}.</template>
      </p>
      <h4>Itens</h4>
      <ul>
        <li v-for="(i, n) in c.itens" :key="n">{{ i.quantidade }} × {{ i.titulo ?? 'Item' }} · {{ brl(i.preco) }}<template v-if="i.nao_entregue"> · não recebido</template></li>
      </ul>
      <h4>Entrega</h4>
      <p>
        {{ METODO[c.entrega.metodo ?? ''] ?? 'A combinar' }}
        <template v-if="c.entrega.prazo_dias"> · prazo de {{ c.entrega.prazo_dias }} dias</template>
        <template v-if="c.entrega.rastreio"> · rastreio {{ c.entrega.rastreio }}</template>
      </p>
      <template v-if="c.devolvido || c.reembolso.comprovante_em || c.reembolso.contestado_em">
        <h4>Reembolso</h4>
        <p v-if="c.devolvido">Devolvido: {{ brl(c.devolvido) }}</p>
        <p v-if="c.reembolso.comprovante_em">Comprovante enviado em {{ data(c.reembolso.comprovante_em) }}</p>
        <p v-if="c.reembolso.confirmado_em">Quem comprou confirmou em {{ data(c.reembolso.confirmado_em) }}</p>
        <p v-if="c.reembolso.contestado_em">Quem comprou disse que não recebeu em {{ data(c.reembolso.contestado_em) }}</p>
      </template>
      <h4>Histórico</h4>
      <ul>
        <li v-for="(e, n) in c.eventos" :key="n">{{ data(e.em) }} · {{ rotulo(e) }}</li>
      </ul>
      <ComprovantesPix v-if="c.comprovantes.length" :comprovantes="c.comprovantes" :pago="c.pago" rotulo="Comprovantes do Pix" />
      <p v-else>Sem comprovante do Pix anexado.</p>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NModal, NSpin } from 'naive-ui'
import ComprovantesPix from './ComprovantesPix.vue'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'
import { ACAO_LABEL, STATUS_LABEL_PT } from '../views/mercado/useMercadoCompras'

interface CompraVista {
  id: string; status: string; criado_em: string; pago_em: string | null; total: number | null; devolvido: number | null
  comprador: string; vendedor: string; pago: boolean
  itens: Array<{ titulo: string | null; quantidade: number; preco: number | null; nao_entregue: boolean }>
  entrega: { metodo: string | null; valor: number | null; prazo_dias: number | null; rastreio: string | null }
  reembolso: { comprovante_em: string | null; confirmado_em: string | null; contestado_em: string | null }
  eventos: Array<{ acao: string; para_status: string; em: string }>
  comprovantes: Array<{ imagem_url: string; enviado_em: string; rejeitado_em: string | null; motivo: string | null; nota: string | null; e2e_id: string | null }>
}
/** Id da compra a mostrar; null = fechado. */
const compraId = defineModel<string | null>('compraId', { required: true })
const aberto = computed({ get: () => compraId.value !== null, set: (v) => { if (!v) compraId.value = null } })
useBackButtonClose(aberto)
const c = ref<CompraVista | null>(null)
const carregando = ref(false)
const erro = ref('')
const METODO: Record<string, string> = { local: 'Entrega na cidade', correios: 'Despacho', retirada: 'Retirada' }

watch(compraId, async (id) => {
  c.value = null; erro.value = ''
  if (!id) return
  carregando.value = true
  try {
    const r = await api.get(`/auth/moderacao/compras/${id}`)
    const corpo = await r.json().catch(() => null)
    if (compraId.value !== id) return
    if (r.ok) c.value = corpo
    else erro.value = corpo?.error ?? 'Não foi possível abrir a compra'
  } catch { erro.value = 'Erro de conexão' }
  finally { if (compraId.value === id) carregando.value = false }
}, { immediate: true })

const brl = (v: number | null) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const data = (d: string) => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const rotulo = (e: { acao: string; para_status: string }) =>
  e.acao === 'reverter' ? `Desfeito, voltou para ${STATUS_LABEL_PT[e.para_status] ?? e.para_status}` : (ACAO_LABEL[e.acao] ?? STATUS_LABEL_PT[e.para_status] ?? e.para_status)
</script>

<style scoped>
.compra p { margin: 0 0 8px; }
.compra h4 { margin: 14px 0 4px; }
.compra ul { margin: 0 0 8px; padding-left: 18px; }
</style>
