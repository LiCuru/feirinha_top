<template>
  <!--
    Página da corrida (2026-11-30, D114). PÚBLICA: é o link que quem vende
    envia ao grupo de WhatsApp dos motoboys; motoboy não tem conta. Antes do
    aceite mostra só bairros, distância e valor. O primeiro que aceitar (nome
    + WhatsApp) passa a ver os endereços e os contatos; a "chave" do aceite
    fica guardada neste aparelho, e é ela que reabre os detalhes.
  -->
  <div class="corrida-container">
    <div class="corrida-stack">
      <img src="/logo.png" :alt="NOME_DA_FEIRINHA" class="site-logo" />
      <n-card class="corrida-card" title="Entrega por motoboy" size="large">
        <div v-if="fase === 'carregando'" class="center"><n-spin size="large" /></div>

        <div v-else-if="fase === 'erro'" class="center" data-test="corrida-erro">
          <n-result status="warning" title="Corrida indisponível" :description="erro" />
        </div>

        <div v-else-if="situacao === 'encerrada'" class="center" data-test="corrida-encerrada">
          <n-result status="info" title="Corrida encerrada" description="Esta entrega já foi concluída ou cancelada." />
        </div>

        <div v-else-if="situacao === 'aceita'" class="center" data-test="corrida-aceita">
          <n-result status="info" title="Corrida já aceita" description="Outro motoboy aceitou esta corrida. Se foi você, abra o link no mesmo aparelho e navegador em que aceitou." />
        </div>

        <div v-else-if="resumo" class="bloco">
          <div class="linha"><span class="rot">Retirada</span><span data-test="corrida-retirada">{{ resumo.loja ? `${resumo.loja}, ` : '' }}{{ pontoEmTexto(resumo.retirada) }}</span></div>
          <div class="linha"><span class="rot">Entrega</span><span data-test="corrida-entrega">{{ pontoEmTexto(resumo.entrega) }}</span></div>
          <div v-if="resumo.distancia_km != null" class="linha"><span class="rot">Distância</span><span>{{ km(resumo.distancia_km) }}</span></div>
          <div class="linha"><span class="rot">Volumes</span><span>{{ resumo.volumes }}</span></div>
          <div class="linha valor"><span class="rot">Valor da corrida</span><strong data-test="corrida-valor">{{ brl(resumo.valor) }}</strong></div>

          <!-- Aberta: aceitar. -->
          <template v-if="situacao === 'aberta'">
            <p class="nota">Quem paga a corrida é quem vende, direto a você. O endereço completo e os contatos aparecem depois do aceite.</p>
            <n-input v-model:value="nome" placeholder="Seu nome" maxlength="80" :disabled="ocupado" data-test="corrida-nome" />
            <n-input v-model:value="whatsapp" placeholder="Seu WhatsApp com DDD" :input-props="{ inputmode: 'tel', autocomplete: 'tel' }" maxlength="20" :disabled="ocupado" data-test="corrida-whatsapp" @keydown.enter.prevent="aceitar" />
            <p class="nota">Seu nome e WhatsApp ficam registrados no pedido e são mostrados a quem vende; quem comprou vê só o seu nome. <router-link to="/privacidade">Política de Privacidade</router-link>.</p>
            <n-button type="primary" size="large" block :loading="ocupado" :disabled="!podeAceitar" data-test="corrida-aceitar" @click="aceitar">Aceitar corrida</n-button>
          </template>

          <!-- Sua: endereços e contatos. -->
          <template v-else-if="situacao === 'sua' && detalhes">
            <n-alert type="success" :show-icon="false" data-test="corrida-sua">A corrida é sua. Guarde esta página: ela só abre neste aparelho.</n-alert>
            <div v-for="p in pontos" :key="p.titulo" class="ponto" :data-test="`corrida-${p.chave}`">
              <div class="ponto-titulo">{{ p.titulo }}</div>
              <div v-if="p.dados.nome">{{ p.dados.nome }}</div>
              <template v-if="p.dados.endereco">
                <div>{{ [p.dados.endereco.logradouro, p.dados.endereco.complemento].filter(Boolean).join(', ') }}</div>
                <div>{{ [p.dados.endereco.bairro, `${p.dados.endereco.cidade ?? ''}/${p.dados.endereco.uf ?? ''}`, p.dados.endereco.cep].filter(Boolean).join(' · ') }}</div>
                <a :href="linkMapa(p.dados.endereco)" target="_blank" rel="noopener noreferrer" class="acao">Abrir no mapa ↗</a>
              </template>
              <a v-if="p.dados.whatsapp" :href="linkWhatsapp(p.dados.whatsapp)" target="_blank" rel="noopener noreferrer" class="acao">Conversar no WhatsApp ↗</a>
            </div>
            <div class="ponto">
              <div class="ponto-titulo">O que vai</div>
              <div v-for="(i, n) in detalhes.itens" :key="n">{{ i.quantidade }} × {{ i.titulo ?? 'Produto' }}</div>
            </div>
          </template>
        </div>
      </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { NAlert, NButton, NCard, NInput, NResult, NSpin } from 'naive-ui'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { linkWhatsapp } from '../utils/contatoFormat'
import { brl, km, pontoEmTexto, type CorridaResumo } from '../utils/motoboy'

interface EnderecoCompleto { logradouro: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null; cep: string | null }
interface PontoDetalhe { nome: string | null; whatsapp: string | null; endereco: EnderecoCompleto | null }
interface Detalhes { retirada: PontoDetalhe; entrega: PontoDetalhe; itens: { titulo: string | null; quantidade: number }[] }
type Situacao = 'aberta' | 'sua' | 'aceita' | 'encerrada'

const route = useRoute()
const ref_ = computed(() => String(route.params.ref ?? ''))
// A chave de quem aceitou, por pedido, só neste aparelho.
const guardaChave = computed(() => `corrida:${ref_.value.split('.')[0]}`)

const fase = ref<'carregando' | 'pronta' | 'erro'>('carregando')
const erro = ref('')
const situacao = ref<Situacao | null>(null)
const resumo = ref<CorridaResumo | null>(null)
const detalhes = ref<Detalhes | null>(null)
const nome = ref('')
const whatsapp = ref('')
const ocupado = ref(false)

const podeAceitar = computed(() => nome.value.trim().length >= 2 && whatsapp.value.replace(/\D/g, '').length >= 10)
const pontos = computed(() => detalhes.value
  ? [
      { chave: 'ponto-retirada', titulo: 'Retirar em', dados: detalhes.value.retirada },
      { chave: 'ponto-entrega', titulo: 'Entregar para', dados: detalhes.value.entrega },
    ]
  : [])

function lerChave(): string | null {
  try { return localStorage.getItem(guardaChave.value) } catch { return null }
}

function linkMapa(e: EnderecoCompleto): string {
  const q = [e.logradouro, e.complemento, e.bairro, e.cidade, e.uf, e.cep].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}

async function chamar(caminho: string, corpo: Record<string, unknown>) {
  const r = await fetch(`${ENDERECO_DE_REDE_DA_API}/corrida/${encodeURIComponent(ref_.value)}/${caminho}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  })
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) }
}

function aplicar(b: { situacao: Situacao; resumo?: CorridaResumo; detalhes?: Detalhes }) {
  situacao.value = b.situacao
  resumo.value = b.resumo ?? null
  detalhes.value = b.detalhes ?? null
  fase.value = 'pronta'
}

async function carregar() {
  try {
    const r = await chamar('ver', { chave: lerChave() })
    if (r.ok) { aplicar(r.body); return }
    erro.value = r.status === 404 || r.status === 400
      ? 'Este link não vale mais. A chamada pode ter sido cancelada ou refeita por quem vende.'
      : r.body?.error ?? 'Não foi possível abrir a corrida.'
  } catch { erro.value = 'Sem conexão. Tente de novo.' }
  fase.value = 'erro'
}

async function aceitar() {
  if (ocupado.value || !podeAceitar.value) return
  ocupado.value = true
  try {
    const r = await chamar('aceitar', { nome: nome.value.trim(), whatsapp: whatsapp.value.trim() })
    if (r.ok) {
      try { localStorage.setItem(guardaChave.value, r.body.chave) } catch { /* sem armazenamento: vale até fechar a página */ }
      aplicar(r.body)
    } else if (r.status === 409) {
      await carregar()
    } else {
      erro.value = r.body?.error ?? r.body?.details?.[0] ?? 'Não foi possível aceitar a corrida.'
      fase.value = 'erro'
    }
  } catch { erro.value = 'Sem conexão. Tente de novo.'; fase.value = 'erro' }
  finally { ocupado.value = false }
}

onMounted(carregar)
</script>

<style scoped>
.corrida-container { min-height: 100vh; display: flex; align-items: flex-start; justify-content: center; padding: 24px 16px; }
.corrida-stack { display: flex; flex-direction: column; align-items: center; gap: 16px; width: 100%; max-width: 480px; }
.site-logo { width: 80px; }
.corrida-card { width: 100%; }
.center { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
.bloco { display: flex; flex-direction: column; gap: 10px; }
.linha { display: flex; justify-content: space-between; gap: 12px; }
.linha span:last-child, .linha strong { text-align: right; }
.rot { opacity: 0.7; flex-shrink: 0; }
.valor { font-size: 1.1rem; }
.nota { font-size: 0.85rem; opacity: 0.75; margin: 0; }
.ponto { display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.12); }
.ponto-titulo { font-weight: 600; }
.acao { color: #70c0e8; text-decoration: underline; }
</style>
