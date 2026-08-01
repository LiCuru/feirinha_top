<template>
  <!--
    Onboarding de vendedor em tiers — aberto pelo Mercado quando o usuário
    tenta anunciar sem ter o cadastro aprovado (Tier 0), e reutilizável de
    qualquer lugar via v-model:show.

      Tier 0 (anunciar)  : CPF válido + termos assinados + aprovação manual
                           (documentos revisados pela moderação)
      Tier 1 (receber)   : chave Pix configurada
      Tier 2 (categorias): autorizações específicas (ex.: sementes crioulas)
  -->
  <n-modal
    :show="show"
    preset="card"
    title="Quero vender na feirinha"
    style="width: 92vw; max-width: 560px;"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <n-spin v-if="loading" style="width: 100%;" />
    <template v-else-if="tier">
      <!-- ── Checklist ── -->
      <div class="tier-bloco">
        <div class="tier-titulo">
          <n-tag :type="tier.anunciar.liberado ? 'success' : 'warning'" size="small">1</n-tag>
          Anunciar produtos
          <span class="tier-ok" v-if="tier.anunciar.liberado">✓ liberado</span>
        </div>
        <ul class="tier-lista">
          <li :class="{ ok: tier.anunciar.requisitos.cpf_valido }">
            CPF válido no perfil
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.termos_assinados }">
            Termos de uso e política de privacidade assinados
          </li>
          <!-- O endereço define a REGIÃO ATENDIDA: entrega local e retirada no
               local só valem no município do vendedor (mais as cidades que ele
               declarar). Sem ele o anúncio não alcançaria comprador nenhum. -->
          <li :class="{ ok: tier.anunciar.requisitos.endereco_definido }">
            Endereço com cidade e UF no perfil — define a região que você atende
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.aprovado_como_vendedor }">
            Cadastro de vendedor aprovado pela moderação
            <n-tag v-if="solicitacaoStatus" size="tiny" :type="solicitacaoTagType">
              {{ solicitacaoStatus }}
            </n-tag>
          </li>
          <li :class="{ ok: tier.anunciar.requisitos.whatsapp_cadastrado }" class="opcional">
            WhatsApp cadastrado (recomendado — contato com compradores)
          </li>
        </ul>
        <!-- Único requisito do Tier 0 que o vendedor resolve sozinho e na hora:
             leva direto ao perfil em vez de só apontar o que falta. -->
        <n-alert
          v-if="!tier.anunciar.requisitos.endereco_definido"
          type="warning"
          :show-icon="false"
          style="margin-top: 8px;"
        >
          Falta seu endereço. É ele que diz em qual município você entrega e
          aceita retirada — sem isso o anúncio não chega a nenhum comprador.
          <n-button size="tiny" secondary style="margin-top: 6px;" @click="irParaPerfil">
            Cadastrar endereço no perfil
          </n-button>
        </n-alert>
      </div>

      <div class="tier-bloco">
        <div class="tier-titulo">
          <n-tag :type="tier.receber.liberado ? 'success' : 'warning'" size="small">2</n-tag>
          Receber pagamentos
          <span class="tier-ok" v-if="tier.receber.liberado">✓ liberado</span>
        </div>
        <ul class="tier-lista">
          <li :class="{ ok: tier.receber.pix_configurado }">Chave Pix configurada</li>
        </ul>
        <!-- Os campos de recebimento e de entrega saíram deste modal: agora
             moram em "Dados financeiros" e "Entregas e/ou retiradas", no
             perfil. Aqui fica só o estado + o atalho. -->
        <n-button size="tiny" secondary style="margin-top: 6px;" @click="irParaPerfil">
          {{ tier.receber.pix_configurado ? 'Revisar dados financeiros' : 'Cadastrar chave Pix no perfil' }}
        </n-button>
      </div>

      <div class="tier-bloco">
        <div class="tier-titulo">
          <n-tag type="info" size="small">3</n-tag>
          Categorias restritas
        </div>
        <ul class="tier-lista">
          <li :class="{ ok: tier.categorias.sementes_crioulas }" class="opcional">
            Sementes crioulas — autorização específica (solicitada na tela de anúncio)
          </li>
        </ul>
      </div>

      <!-- ── Solicitação de aprovação (Tier 0) ── -->
      <template v-if="!tier.anunciar.requisitos.aprovado_como_vendedor && solicitacaoStatus !== 'pendente'">
        <n-divider style="margin: 12px 0;" />
        <div class="campo-label">Solicitar aprovação como vendedor</div>
        <p class="modal-sub">
          Anexe uma foto do seu CPF (ou documento com CPF) e o que mais ajudar a
          moderação a confirmar quem você é. Após a revisão, os documentos são
          apagados — fica apenas o resultado.
        </p>
        <!--
          A moderação precisa falar com uma pessoa de verdade para concluir a
          análise; sem WhatsApp e sem nome no perfil o pedido trava na fila.
        -->
        <n-alert type="info" :show-icon="false" style="margin-bottom: 8px;">
          Confira seus dados de contato antes de enviar — nome, WhatsApp e
          endereço atualizados no perfil. É por eles que a moderação entra em
          contato para concluir a análise.
          <n-button size="tiny" secondary style="margin-top: 6px;" @click="irParaPerfil">
            Revisar meus dados
          </n-button>
        </n-alert>
        <div class="docs-upload">
          <div
            v-for="(d, i) in docs"
            :key="i"
            class="doc-thumb"
            :style="{ backgroundImage: `url(${d.preview})` }"
          >
            <button class="doc-remove" type="button" @click="docs.splice(i, 1)">×</button>
          </div>
          <label class="doc-add">
            <input type="file" accept="image/*" hidden :disabled="uploadingDoc" @change="onPickDocumento" />
            <span v-if="uploadingDoc">…</span>
            <span v-else>+ doc</span>
          </label>
        </div>
        <n-input
          v-model:value="observacao"
          type="textarea"
          :rows="2"
          :maxlength="2000"
          placeholder="Observação (opcional): o que pretende vender, de onde vem a produção…"
          style="margin: 8px 0;"
        />
        <n-button
          type="primary"
          block
          :loading="enviando"
          :disabled="docs.length === 0"
          @click="enviarSolicitacao"
        >
          Enviar para revisão
        </n-button>
      </template>
      <n-alert v-else-if="solicitacaoStatus === 'pendente'" type="info" style="margin-top: 8px;">
        Sua solicitação está na fila da moderação. Você será notificado quando for revisada.
      </n-alert>
      <n-alert v-if="rejectionReason" type="warning" style="margin-top: 8px;">
        <strong>Última revisão:</strong> {{ rejectionReason }}
      </n-alert>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

interface TierStatus {
  anunciar: {
    liberado: boolean
    aprovacao_exigida: boolean
    requisitos: {
      cpf_valido: boolean
      termos_assinados: boolean
      whatsapp_cadastrado: boolean
      aprovado_como_vendedor: boolean
      endereco_definido: boolean
    }
    solicitacao: { id: string; status: string; submitted_at: string; rejection_reason: string | null } | null
  }
  receber: { liberado: boolean; pix_configurado: boolean }
  categorias: { sementes_crioulas: boolean }
}

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ (e: 'update:show', v: boolean): void; (e: 'liberado'): void }>()

const message = useMessage()
const authStore = useAuthStore()
const router = useRouter()

// Botão voltar (Android / gesto) fecha o modal em vez de sair da tela — o
// mesmo tratamento que os modais do Mercado recebem.
const aberto = computed<boolean>({
  get: () => props.show,
  set: (v) => emit('update:show', v),
})
useBackButtonClose(aberto)

/** Fecha o onboarding e leva ao perfil, onde o endereço é cadastrado. */
function irParaPerfil() {
  emit('update:show', false)
  void router.push({ name: 'perfil' })
}

const loading = ref(false)
const tier = ref<TierStatus | null>(null)

const solicitacaoStatus = computed(() => tier.value?.anunciar.solicitacao?.status ?? null)
const rejectionReason = computed(() => tier.value?.anunciar.solicitacao?.rejection_reason ?? null)
const solicitacaoTagType = computed(() => {
  const s = solicitacaoStatus.value
  if (s === 'aprovada') return 'success'
  if (s === 'pendente') return 'warning'
  return 'error'
})

const docs = ref<{ imagem_id: string; descricao: string; preview: string }[]>([])
const observacao = ref('')
const uploadingDoc = ref(false)
const enviando = ref(false)

async function carregar() {
  loading.value = true
  try {
    // Só o tier: recebimento e entrega são editados no perfil, não aqui.
    const tierRes = await api.get('/auth/vendedor/tier')
    if (tierRes.ok) {
      tier.value = await tierRes.json()
      if (tier.value?.anunciar.liberado) emit('liberado')
    } else message.error('Falha ao carregar seu status de vendedor')
  } catch { message.error('Erro de conexão') }
  finally { loading.value = false }
}

// Mesmo pipeline de upload que o Mercado usa para fotos de produto e a fila
// de sementes usa para documentos (POST /imagens).
async function onPickDocumento(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    message.error('Documento muito grande (máximo 5MB)')
    input.value = ''
    return
  }
  uploadingDoc.value = true
  try {
    const form = new FormData()
    form.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent: di.user_agent, device_type: di.device_type,
          screen_resolution: di.screen_resolution,
          screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
        }),
      },
      body: form,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) {
      message.error(data?.error ?? 'Falha ao enviar documento')
      return
    }
    docs.value.push({ imagem_id: data.imagem.id, descricao: file.name, preview: data.imagem.imagem_url ?? '' })
  } catch { message.error('Erro ao enviar documento') }
  finally { uploadingDoc.value = false; input.value = '' }
}

async function enviarSolicitacao() {
  if (docs.value.length === 0) return
  enviando.value = true
  try {
    const r = await api.post('/auth/vendedor/autorizacao', {
      documentos: docs.value.map((d) => ({ imagem_id: d.imagem_id, descricao: d.descricao })),
      observacao: observacao.value.trim() || null,
    })
    if (r.ok) {
      message.success('Solicitação enviada — aguarde a revisão da moderação.')
      docs.value = []
      observacao.value = ''
      await carregar()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao enviar solicitação')
    }
  } catch { message.error('Erro de conexão') }
  finally { enviando.value = false }
}

watch(() => props.show, (v) => { if (v) void carregar() }, { immediate: false })
</script>

<style scoped lang="sass">
.tier-bloco
  margin-bottom: 10px

.tier-titulo
  display: flex
  align-items: center
  gap: 8px
  font-weight: 700
  margin-bottom: 4px

.tier-ok
  font-size: 0.78rem
  color: #63e2b7

.tier-lista
  list-style: none
  margin: 0
  padding-left: 30px

  li
    font-size: 0.85rem
    opacity: 0.75
    &::before
      content: '○ '
    &.ok
      opacity: 1
      &::before
        content: '✓ '
        color: #63e2b7
    &.opcional
      font-style: italic

.campo-label
  font-weight: 700
  margin-bottom: 6px

.modal-sub
  font-size: 0.8rem
  opacity: 0.7
  margin: 0 0 8px

.docs-upload
  display: flex
  flex-wrap: wrap
  gap: 8px

.doc-thumb
  width: 64px
  height: 64px
  border-radius: 6px
  background-size: cover
  background-position: center
  position: relative

.doc-remove
  position: absolute
  top: -6px
  right: -6px
  width: 20px
  height: 20px
  border-radius: 50%
  border: none
  background: rgba(0, 0, 0, 0.7)
  color: #fff
  cursor: pointer
  line-height: 1

.doc-add
  width: 64px
  height: 64px
  border: 1px dashed rgba(128, 128, 128, 0.6)
  border-radius: 6px
  display: flex
  align-items: center
  justify-content: center
  cursor: pointer
  font-size: 0.8rem
  opacity: 0.8
</style>
