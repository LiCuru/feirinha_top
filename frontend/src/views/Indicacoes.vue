<template>
  <div class="container indicacoes">
    <TituloSticky texto="Indicações" />

    <n-spin v-if="carregando" style="display: block; margin: 40px auto;" />

    <template v-else-if="painel && painel.disponivel && painel.membro">
      <!-- Contrato: sem aceite da versão vigente não há cupom (a comissão de
           quem aceitou uma versão anterior continua). -->
      <n-card v-if="!painel.aceito" size="small" class="ind-card" data-test="ind-contrato">
        <p v-if="painel.aceito_versao_anterior" class="ind-aviso">
          O contrato mudou: agora existe o cupom de desconto. A sua comissão continua valendo; aceite a versão nova para usar o cupom.
        </p>
        <p v-else class="ind-texto">Para vender a Feirinha pelo seu link e pelo seu cupom, leia e aceite o contrato de afiliação.</p>
        <n-collapse :default-expanded-names="painel.aceito_versao_anterior ? [] : ['contrato']">
          <n-collapse-item title="Contrato de afiliação" name="contrato">
            <pre class="ind-contrato-texto">{{ painel.texto }}</pre>
          </n-collapse-item>
        </n-collapse>
        <p v-if="!painel.slug" class="ind-texto">Defina o seu @ em Configurações do perfil antes de aceitar: ele vira o seu link e o seu cupom.</p>
        <div class="ind-acoes">
          <n-button type="primary" :loading="aceitando" :disabled="!painel.slug" data-test="ind-aceitar" @click="aceitar">Li e aceito o contrato</n-button>
        </div>
      </n-card>

      <!-- O cupom: copiar, copiar o link, mandar pelo WhatsApp. -->
      <n-card v-if="painel.aceito && painel.cupom" size="small" class="ind-card" data-test="ind-cupom">
        <div class="ind-rotulo">Seu cupom</div>
        <div class="ind-cupom-codigo" data-test="ind-cupom-codigo">{{ painel.cupom.codigo.toUpperCase() }}</div>
        <p v-if="!painel.cupom.ativo" class="ind-aviso" data-test="ind-cupom-inativo">
          Este cupom está desativado pela administração: contas novas não ganham o desconto com ele. Quem já usou continua com o desconto e você continua recebendo por essas contas.
        </p>
        <div class="ind-acoes">
          <n-button type="info" ghost data-test="ind-copiar-cupom" @click="copiar(painel.cupom.codigo.toUpperCase(), 'Cupom copiado')">Copiar cupom</n-button>
          <n-button type="info" ghost data-test="ind-copiar-link" @click="copiar(link, 'Link copiado')">Copiar link</n-button>
          <n-button type="info" ghost tag="a" :href="whatsapp" target="_blank" rel="noopener" data-test="ind-whatsapp">Enviar pelo WhatsApp</n-button>
        </div>
        <p class="ind-texto ind-link">{{ link }}</p>
        <p class="ind-texto">
          Quem entra pelo link já ganha o desconto. Quem já tem conta digita o cupom na tela de assinatura. O desconto vale para sempre.
        </p>
      </n-card>

      <!-- Preços: tabela, com cupom e quanto fica para você em cada mês pago. -->
      <n-card size="small" class="ind-card" data-test="ind-precos">
        <div class="ind-rotulo">Preços por mês</div>
        <table class="ind-tabela">
          <thead><tr><th>Plano</th><th>Sem cupom</th><th>Com cupom</th><th>Sua parte</th></tr></thead>
          <tbody>
            <tr v-for="p in painel.precos" :key="p.plano">
              <td>{{ p.rotulo }}</td>
              <td class="num">{{ brl(p.tabela_centavos) }}</td>
              <td class="num">{{ brl(p.cupom_centavos) }}</td>
              <td class="num">{{ parteVendedora(p.cupom_centavos) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="ind-texto">
          A sua parte é calculada sobre o que o cliente paga, em cada mês pago, enquanto ele pagar e enquanto você fizer parte do grupo da Feirinha.
          A porcentagem fica fixa para cada cliente desde o dia da indicação.
        </p>
      </n-card>

      <!-- Totais. -->
      <div class="ind-totais" data-test="ind-totais">
        <div class="ind-total"><span class="ind-total-cap">Clientes pagando</span><strong>{{ painel.totais.clientes_pagando }}</strong></div>
        <div class="ind-total"><span class="ind-total-cap">A receber</span><strong class="val-earn">{{ brl(painel.totais.a_receber_centavos) }}</strong></div>
        <div class="ind-total"><span class="ind-total-cap">Já recebido</span><strong>{{ brl(painel.totais.recebido_centavos) }}</strong></div>
      </div>

      <!-- Clientes: só nome, plano e situação (sem contato: atendimento é da Feirinha). -->
      <n-card size="small" class="ind-card" data-test="ind-clientes">
        <div class="ind-rotulo">Seus clientes ({{ painel.clientes.length }})</div>
        <n-empty v-if="!painel.clientes.length" description="Ninguém entrou pelo seu link ou cupom ainda" />
        <div v-for="(c, i) in painel.clientes" :key="i" class="ind-linha" data-test="ind-cliente">
          <div class="ind-linha-main">
            <strong>{{ c.nome }}</strong>
            <span class="ind-sub">{{ c.tipo === 'grupo' ? 'grupo' : 'pessoa' }}<template v-if="c.plano"> · {{ rotuloPlano(c.plano) }}</template><template v-if="c.desde"> · desde {{ data(c.desde) }}</template></span>
          </div>
          <n-tag size="small" :bordered="false" :type="c.situacao === 'ativa' ? 'success' : c.situacao === 'vencida' ? 'warning' : 'default'">{{ SITUACAO[c.situacao] ?? c.situacao }}</n-tag>
        </div>
      </n-card>

      <!-- Registro de todas as vendas: cada mensalidade paga, com a comissão e o repasse. -->
      <n-card size="small" class="ind-card" data-test="ind-vendas">
        <div class="ind-rotulo">Suas vendas ({{ painel.vendas.length }})</div>
        <n-empty v-if="!painel.vendas.length" description="Nenhuma mensalidade paga ainda" />
        <div v-for="v in painel.vendas" :key="v.assinatura_id" class="ind-linha" data-test="ind-venda">
          <div class="ind-linha-main">
            <strong>{{ v.cliente }}</strong>
            <span class="ind-sub">{{ data(v.pago_em) }} · {{ rotuloPlano(v.plano) }} · pagou {{ brl(v.valor_pago_centavos) }}</span>
          </div>
          <div class="ind-linha-dir">
            <strong :class="v.comissao_centavos ? 'val-earn' : ''">{{ brl(v.comissao_centavos) }}</strong>
            <span class="ind-sub">{{ REPASSE[v.repasse] }}</span>
          </div>
        </div>
        <p class="ind-texto">
          Os mesmos valores aparecem em Finanças → Minhas finanças, na lente do grupo Feirinha Top, junto com os repasses.
        </p>
      </n-card>
    </template>

    <n-empty v-else-if="painel && painel.disponivel && !painel.membro" description="Esta aba é de quem faz parte do grupo da Feirinha e vende a assinatura." style="margin-top: 40px;" />
    <n-empty v-else description="As indicações não estão disponíveis agora." style="margin-top: 40px;" />
  </div>
</template>

<script setup lang="ts">
/**
 * Aba "Indicações" (D71, 2026-10-24): o painel de quem vende a Feirinha.
 * Cupom e link para copiar, preços, clientes (só nome, plano e situação) e o
 * registro de cada mensalidade paga com a comissão e o repasse — lido das
 * mesmas vendas internas que Finanças mostra (GET /auth/afiliacao/painel).
 */
import { ref, computed, onMounted } from 'vue'
import { NCard, NButton, NSpin, NEmpty, NTag, NCollapse, NCollapseItem, useMessage } from 'naive-ui'
import TituloSticky from '../components/TituloSticky.vue'
import { api } from '../utils/api'
import { copyText } from '../utils/clipboard'

interface Preco { plano: string; rotulo: string; tabela_centavos: number; cupom_centavos: number }
interface Cliente { tipo: 'pessoa' | 'grupo'; nome: string; desde: string | null; com_cupom: boolean; situacao: string; plano: string | null }
interface Venda { assinatura_id: string; cliente: string; plano: string; pago_em: string; valor_pago_centavos: number; comissao_centavos: number; repasse: 'sem_comissao' | 'a_receber' | 'pago' | 'confirmado' }
interface Painel {
  disponivel: boolean; membro?: boolean
  versao?: string; texto?: string; aceito?: boolean; aceito_versao_anterior?: string | null; slug?: string | null
  cupom?: { id: string; codigo: string; ativo: boolean } | null
  grupo_id?: string; percent_grupo_atual?: number | null
  clientes: Cliente[]; vendas: Venda[]; precos: Preco[]
  totais: { clientes_pagando: number; comissao_total_centavos: number; a_receber_centavos: number; recebido_centavos: number }
}

const SITUACAO: Record<string, string> = { ativa: 'pagando', vencida: 'parou de pagar', nenhuma: 'ainda não assinou', cortesia: 'cortesia' }
const REPASSE: Record<Venda['repasse'], string> = { sem_comissao: 'sem comissão', a_receber: 'a receber', pago: 'repassado', confirmado: 'recebido' }

const message = useMessage()
const carregando = ref(true)
const aceitando = ref(false)
const painel = ref<Painel | null>(null)

const link = computed(() => painel.value?.slug ? `${window.location.origin}/?v=@${painel.value.slug}` : '')
const whatsapp = computed(() => {
  const codigo = painel.value?.cupom?.codigo?.toUpperCase() ?? ''
  const texto = `Conhece a Feirinha Top? É um app para organizar a produção, as finanças e as vendas. Com o meu cupom ${codigo} a assinatura sai mais barata, para sempre: ${link.value}`
  return `https://wa.me/?text=${encodeURIComponent(texto)}`
})

function brl(c: number): string {
  return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function data(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR')
}
function rotuloPlano(plano: string): string {
  return painel.value?.precos.find((p) => p.plano === plano)?.rotulo ?? plano
}
/** A parte da vendedora sobre o preço com cupom, pela parte do grupo de hoje. */
function parteVendedora(cupomCentavos: number): string {
  const pg = painel.value?.percent_grupo_atual
  if (pg == null) return '—'
  return brl(Math.round(cupomCentavos * (100 - pg) / 100))
}

async function carregar() {
  carregando.value = true
  try {
    const res = await api.get('/auth/afiliacao/painel')
    painel.value = res.ok ? await res.json() : null
    if (!res.ok) message.error('Não foi possível carregar as indicações')
  } catch {
    message.error('Erro de conexão')
  } finally {
    carregando.value = false
  }
}

async function aceitar() {
  if (!painel.value?.grupo_id) return
  aceitando.value = true
  try {
    const res = await api.post(`/auth/grupos/${painel.value.grupo_id}/afiliacao/aceite`)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(body?.error ?? 'Não foi possível aceitar'); return }
    message.success('Contrato aceito — o seu cupom está pronto')
    await carregar()
  } catch {
    message.error('Erro de conexão')
  } finally {
    aceitando.value = false
  }
}

async function copiar(texto: string, ok: string) {
  if (!texto) return
  if (await copyText(texto)) message.success(ok)
  else message.error('Não foi possível copiar — selecione e copie')
}

onMounted(carregar)
</script>

<style scoped>
.indicacoes { max-width: 640px; margin: 0 auto; padding: 0 16px 80px; }
.ind-card { margin-top: 14px; }
.ind-rotulo { font-size: 0.82rem; opacity: 0.7; margin-bottom: 6px; }
.ind-cupom-codigo {
  font-size: 1.8rem; font-weight: 700; letter-spacing: 0.08em; text-align: center;
  padding: 10px; border: 2px dashed #70c0e8; border-radius: 10px; margin: 6px 0 12px;
  overflow-wrap: anywhere;
}
.ind-acoes { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 10px 0; }
.ind-texto { font-size: 0.85rem; opacity: 0.8; margin: 8px 0 0; }
.ind-link { overflow-wrap: anywhere; text-align: center; font-variant-numeric: tabular-nums; }
.ind-aviso { font-size: 0.85rem; color: #f2c97d; margin: 0 0 8px; }
.ind-contrato-texto { white-space: pre-wrap; font-family: inherit; font-size: 0.82rem; max-height: 320px; overflow: auto; }
.ind-tabela { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.ind-tabela th { text-align: left; font-weight: 500; opacity: 0.7; padding: 4px 4px 6px 0; }
.ind-tabela td { padding: 5px 4px 5px 0; border-top: 1px solid rgba(255, 255, 255, 0.06); }
.ind-tabela .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
.ind-totais { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 14px; }
.ind-total { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 10px 4px; border: 1px solid rgba(255, 255, 255, 0.09); border-radius: 10px; text-align: center; }
.ind-total-cap { font-size: 0.75rem; opacity: 0.7; }
.ind-total strong { font-variant-numeric: tabular-nums; }
.ind-linha { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid rgba(255, 255, 255, 0.06); }
.ind-linha-main { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
.ind-linha-dir { display: flex; flex-direction: column; align-items: flex-end; flex: none; font-variant-numeric: tabular-nums; }
.ind-sub { font-size: 0.78rem; opacity: 0.7; }
.val-earn { color: #63e2b7; }
</style>
