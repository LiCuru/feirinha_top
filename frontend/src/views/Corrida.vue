<template>
  <!--
    Página da corrida (2026-11-30, D114; refeita na D125, 2026-12-11). É o
    link que quem vende envia ao grupo de WhatsApp dos motoboys.

    Abrir é público: quem só tem o link vê bairros, distância e valor. PEDIR a
    corrida exige conta com documento de identidade aprovado pela moderação.
    Quem pede não vê endereço: quem vende confirma (ou recusa) o entregador, e
    só então os endereços e contatos abrem, para ele e só para ele. A corrida
    é da conta, não do aparelho: abre em qualquer aparelho em que ele estiver
    logado.

    Depois de entregar, o entregador toca em "Avisar que entreguei". O aviso
    não dá a baixa do pedido: manda uma notificação a quem vende, que confere
    e registra a entrega.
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
          <n-result status="info" title="Corrida já tem entregador" description="Quem vende confirmou outro entregador. Se foi você, entre na conta com que pediu a corrida." />
          <router-link v-if="!logada" :to="{ name: 'login', query: { redirect: route.fullPath } }" class="acao" data-test="corrida-entrar">Entrar na minha conta</router-link>
        </div>

        <div v-else-if="situacao === 'reservada'" class="center" data-test="corrida-reservada">
          <n-result status="info" title="Outro entregador pediu esta corrida" description="Quem vende ainda vai confirmar. Se não confirmar, a corrida volta a ficar aberta neste mesmo link." />
          <n-button size="small" type="info" ghost :loading="ocupado" @click="recarregar">Atualizar</n-button>
          <router-link v-if="!logada" :to="{ name: 'login', query: { redirect: route.fullPath } }" class="acao">Fui eu: entrar na minha conta</router-link>
        </div>

        <div v-else-if="resumo" class="bloco">
          <div class="linha"><span class="rot">Retirada</span><span data-test="corrida-retirada">{{ resumo.loja ? `${resumo.loja}, ` : '' }}{{ pontoEmTexto(resumo.retirada) }}</span></div>
          <div class="linha"><span class="rot">Entrega</span><span data-test="corrida-entrega">{{ pontoEmTexto(resumo.entrega) }}</span></div>
          <div v-if="resumo.distancia_km != null" class="linha"><span class="rot">Distância</span><span>{{ km(resumo.distancia_km) }}</span></div>
          <div class="linha"><span class="rot">Volumes</span><span>{{ resumo.volumes }}</span></div>
          <div class="linha valor"><span class="rot">Valor da corrida</span><strong data-test="corrida-valor">{{ brl(resumo.valor) }}</strong></div>

          <!-- Aberta: pedir (quem já pode) ou o caminho para poder. -->
          <template v-if="situacao === 'aberta'">
            <p class="nota">Quem paga a corrida é quem vende, direto a você. O endereço completo e os contatos aparecem depois que quem vende confirmar você.</p>
            <template v-if="voce?.pode">
              <div class="linha"><span class="rot">Seu nome</span><span data-test="corrida-nome">{{ voce.nome }}</span></div>
              <n-input v-model:value="whatsapp" placeholder="Seu WhatsApp com DDD" :input-props="{ inputmode: 'tel', autocomplete: 'tel' }" maxlength="20" :disabled="ocupado" data-test="corrida-whatsapp" @keydown.enter.prevent="pedir" />
              <p class="nota">Seu nome e WhatsApp são mostrados a quem vende; quem comprou vê só o seu nome. <router-link to="/privacidade">Política de Privacidade</router-link>.</p>
              <n-button type="primary" size="large" block :loading="ocupado" :disabled="!podePedir" data-test="corrida-pedir" @click="pedir">Quero esta corrida</n-button>
              <p v-if="erroAcao" class="nota erro" data-test="corrida-pedir-erro">{{ erroAcao }}</p>
            </template>
            <PassosDoEntregador v-else :logada="logada" :voce="voce" :voltar="route.fullPath" @mudou="recarregar" @concluido="irAoInicio" />
          </template>

          <!-- Pediu: espera quem vende. -->
          <template v-else-if="situacao === 'aguardando'">
            <n-alert type="info" :show-icon="false" data-test="corrida-aguardando">
              Você pediu esta corrida. Quem vende vai confirmar; você recebe um aviso, e os endereços aparecem aqui.
            </n-alert>
            <n-button size="small" type="info" ghost :loading="ocupado" data-test="corrida-atualizar" @click="recarregar">Atualizar</n-button>
          </template>

          <!-- Sua: endereços e contatos. -->
          <template v-else-if="situacao === 'sua' && detalhes">
            <n-alert type="success" :show-icon="false" data-test="corrida-sua">A corrida é sua. Esta página abre em qualquer aparelho em que você estiver na sua conta.</n-alert>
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
            <!-- Avisar que entregou: uma vez só. Quem dá a baixa é quem vende. -->
            <div class="ponto">
              <div class="ponto-titulo">Depois de entregar</div>
              <n-alert v-if="avisouEm" type="success" :show-icon="false" data-test="corrida-avisou">
                Aviso enviado às {{ horaDoAviso(avisouEm) }}. Quem vende confirma a entrega no site.
              </n-alert>
              <template v-else>
                <p class="nota">Toque só depois de deixar o pedido com quem comprou. Quem vende recebe o aviso e confirma a entrega.</p>
                <n-button type="primary" size="large" block :loading="ocupado" data-test="corrida-avisar-entrega" @click="avisarEntrega">Avisar que entreguei</n-button>
                <p v-if="erroAcao" class="nota erro" data-test="corrida-avisar-erro">{{ erroAcao }}</p>
              </template>
            </div>
          </template>
        </div>
      </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { INICIO } from '../router'
import { NAlert, NButton, NCard, NInput, NResult, NSpin } from 'naive-ui'
import { api } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import { on as onRealtime } from '../utils/realtime'
import { linkWhatsapp } from '../utils/contatoFormat'
import PassosDoEntregador from '../components/PassosDoEntregador.vue'
import { brl, km, pontoEmTexto, horaDoAviso, type CorridaResumo, type Entregador } from '../utils/motoboy'

interface EnderecoCompleto { logradouro: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null; cep: string | null }
interface PontoDetalhe { nome: string | null; whatsapp: string | null; endereco: EnderecoCompleto | null }
interface Detalhes { retirada: PontoDetalhe; entrega: PontoDetalhe; itens: { titulo: string | null; quantidade: number }[] }
type Situacao = 'aberta' | 'aguardando' | 'reservada' | 'sua' | 'aceita' | 'encerrada'
interface Resposta { situacao: Situacao; resumo?: CorridaResumo; detalhes?: Detalhes; avisou_entrega_em?: string | null; voce?: Entregador | null }

const route = useRoute()
const router = useRouter()
// Fechou o modal "dados enviados" (cadastro feito a partir do link de uma
// corrida): tela inicial. A corrida só poderá ser pedida depois da aprovação.
function irAoInicio() { void router.push(INICIO) }
const authStore = useAuthStore()
const ref_ = computed(() => String(route.params.ref ?? ''))
const logada = computed(() => authStore.isAuthenticated)

const fase = ref<'carregando' | 'pronta' | 'erro'>('carregando')
const erro = ref('')
const situacao = ref<Situacao | null>(null)
const resumo = ref<CorridaResumo | null>(null)
const detalhes = ref<Detalhes | null>(null)
// Quem está logado, visto como entregador (só vem na corrida aberta).
const voce = ref<Entregador | null>(null)
const whatsapp = ref('')
const ocupado = ref(false)
// Quando este entregador avisou que entregou (null = ainda não avisou).
const avisouEm = ref<string | null>(null)
const erroAcao = ref('')

const podePedir = computed(() => whatsapp.value.replace(/\D/g, '').length >= 10)
const pontos = computed(() => detalhes.value
  ? [
      { chave: 'ponto-retirada', titulo: 'Retirar em', dados: detalhes.value.retirada },
      { chave: 'ponto-entrega', titulo: 'Entregar para', dados: detalhes.value.entrega },
    ]
  : [])

function linkMapa(e: EnderecoCompleto): string {
  const q = [e.logradouro, e.complemento, e.bairro, e.cidade, e.uf, e.cep].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}

// Pelo `api` (e não um fetch solto) para a sessão de quem está logado ir junto.
async function chamar(caminho: string, corpo: Record<string, unknown> = {}) {
  const r = await api.post(`/corrida/${encodeURIComponent(ref_.value)}/${caminho}`, corpo)
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) }
}

function aplicar(b: Resposta) {
  situacao.value = b.situacao
  resumo.value = b.resumo ?? null
  detalhes.value = b.detalhes ?? null
  avisouEm.value = b.avisou_entrega_em ?? null
  voce.value = b.voce ?? null
  // O WhatsApp da conta já vem no campo; o que a pessoa digitou não é trocado.
  if (b.voce?.whatsapp && !whatsapp.value.trim()) whatsapp.value = b.voce.whatsapp.replace(/^\+?55(?=\d{10,11}$)/, '')
  fase.value = 'pronta'
}

async function carregar() {
  try {
    const r = await chamar('ver')
    if (r.ok) { aplicar(r.body); return }
    erro.value = r.status === 404 || r.status === 400
      ? 'Este link não vale mais. A chamada pode ter sido cancelada ou refeita por quem vende.'
      : r.body?.error ?? 'Não foi possível abrir a corrida.'
  } catch { erro.value = 'Sem conexão. Tente de novo.' }
  fase.value = 'erro'
}

async function recarregar() {
  if (ocupado.value) return
  ocupado.value = true
  try { await carregar() } finally { ocupado.value = false }
}

// Uma ação do entregador (pedir, avisar). 409 = a corrida mudou de mãos ou
// encerrou; 404 = a chamada foi cancelada: recarregar mostra a situação de agora.
async function agir(caminho: string, corpo: Record<string, unknown>, falha: string) {
  if (ocupado.value) return
  ocupado.value = true
  erroAcao.value = ''
  try {
    const r = await chamar(caminho, corpo)
    if (r.ok) aplicar(r.body)
    else if (r.status === 409 || r.status === 404) await carregar()
    else erroAcao.value = r.body?.error ?? r.body?.details?.[0] ?? falha
  } catch { erroAcao.value = 'Sem conexão. Tente de novo.' }
  finally { ocupado.value = false }
}

function pedir() {
  if (!podePedir.value) return
  void agir('pedir', { whatsapp: whatsapp.value.trim() }, 'Não foi possível pedir a corrida.')
}

function avisarEntrega() {
  void agir('avisar-entrega', {}, 'Não foi possível enviar o aviso. Tente de novo.')
}

// A confirmação (ou a recusa) de quem vende chega pelo sino em tempo real.
let offRealtime: (() => void) | null = null
onMounted(() => {
  void carregar()
  offRealtime = onRealtime('notificacao', (n: any) => {
    if (typeof n?.tipo === 'string' && n.tipo.startsWith('corrida_')) void carregar()
  })
})
onBeforeUnmount(() => { offRealtime?.() })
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
.nota.erro { color: #e88080; opacity: 1; }
.ponto { display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.12); }
.ponto-titulo { font-weight: 600; }
.acao { color: #70c0e8; text-decoration: underline; }
</style>
