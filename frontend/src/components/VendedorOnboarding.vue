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
      </div>

      <div class="tier-bloco">
        <div class="tier-titulo">
          <n-tag :type="tier.receber.liberado ? 'success' : 'warning'" size="small">2</n-tag>
          Receber pagamentos
          <span class="tier-ok" v-if="tier.receber.liberado">✓ liberado</span>
        </div>
        <ul class="tier-lista">
          <li :class="{ ok: tier.receber.pix_configurado }">Chave Pix configurada</li>
          <li :class="{ ok: tier.receber.efi_conta_configurada }" class="opcional">
            Conta Efí (opcional — repasse automático no split)
          </li>
        </ul>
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

      <!-- ── Dados de recebimento (CPF + Pix + conta Efí) ── -->
      <n-divider style="margin: 12px 0;" />
      <div class="campo-label">Dados de recebimento</div>
      <n-space vertical size="small" style="margin-bottom: 12px;">
        <n-input v-model:value="receb.cpf" placeholder="CPF (somente números)" maxlength="14" />
        <n-space>
          <n-select
            v-model:value="receb.pix_key_type"
            :options="pixTypeOptions"
            placeholder="Tipo de chave Pix"
            clearable
            style="width: 170px;"
          />
          <n-input v-model:value="receb.pix_key" placeholder="Chave Pix" maxlength="255" style="flex: 1; min-width: 180px;" />
        </n-space>
        <n-input v-model:value="receb.efi_conta" placeholder="Conta Efí (opcional)" maxlength="25" />
        <n-button size="small" :loading="salvandoReceb" @click="salvarRecebimento">
          Salvar dados de recebimento
        </n-button>
      </n-space>

      <!-- ── Entrega (taxa local fixa + Correios) ── -->
      <n-divider style="margin: 12px 0;" />
      <div class="campo-label">Como você entrega</div>
      <n-space vertical size="small" style="margin-bottom: 12px;">
        <n-space align="center">
          <n-checkbox v-model:checked="entrega.local_ativa">Faço entrega local</n-checkbox>
          <n-input-number
            v-if="entrega.local_ativa"
            v-model:value="entrega.local_valor"
            :min="0"
            :step="0.5"
            placeholder="0 = grátis"
            style="width: 150px;"
          >
            <template #prefix>R$</template>
          </n-input-number>
        </n-space>
        <template v-if="entrega.local_ativa">
          <p class="modal-sub" style="margin: 0;">
            Cidades onde você entrega — além do seu próprio município (do seu
            endereço). O comprador só vê a entrega local se estiver numa delas.
          </p>
          <EntregaCidadesPicker v-model="entrega.cidades" />
        </template>
        <n-checkbox v-model:checked="entrega.correios">
          Despacho pelos Correios (só produtos marcados como não perecíveis)
        </n-checkbox>
        <!--
          Retirada: frete 0, e vale na MESMA área da entrega local (seu
          município + as cidades acima) — é a região que você atende, levando
          ou recebendo. Cobre perecíveis de quem está nessa região.
        -->
        <n-checkbox v-model:checked="entrega.retirada">
          Aceito retirada no local (o comprador busca no meu endereço)
        </n-checkbox>
        <p v-if="entrega.retirada" class="modal-sub" style="margin: 0;">
          Sem frete, para compradores do seu município e das cidades que você
          atende. Seu endereço aparece para o comprador na hora de escolher a
          entrega — cadastre-o no perfil se ainda não tiver.
        </p>
        <n-button size="small" :loading="salvandoEntrega" @click="salvarEntrega">
          Salvar configuração de entrega
        </n-button>
      </n-space>

      <!-- ── Solicitação de aprovação (Tier 0) ── -->
      <template v-if="!tier.anunciar.requisitos.aprovado_como_vendedor && solicitacaoStatus !== 'pendente'">
        <n-divider style="margin: 12px 0;" />
        <div class="campo-label">Solicitar aprovação como vendedor</div>
        <p class="modal-sub">
          Anexe uma foto do seu CPF (ou documento com CPF) e o que mais ajudar a
          moderação a confirmar quem você é. Após a revisão, os documentos são
          apagados — fica apenas o resultado.
        </p>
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
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import EntregaCidadesPicker, { type EntregaCidade } from './EntregaCidadesPicker.vue'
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
    }
    solicitacao: { id: string; status: string; submitted_at: string; rejection_reason: string | null } | null
  }
  receber: { liberado: boolean; pix_configurado: boolean; efi_conta_configurada: boolean }
  categorias: { sementes_crioulas: boolean }
}

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ (e: 'update:show', v: boolean): void; (e: 'liberado'): void }>()

const message = useMessage()
const authStore = useAuthStore()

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

const pixTypeOptions = [
  { label: 'CPF', value: 'cpf' },
  { label: 'CNPJ', value: 'cnpj' },
  { label: 'Email', value: 'email' },
  { label: 'Telefone', value: 'telefone' },
  { label: 'Aleatória', value: 'aleatoria' },
]

const receb = ref({ cpf: '', pix_key: '', pix_key_type: null as string | null, efi_conta: '' })
const salvandoReceb = ref(false)

// Entrega: local_ativa=false grava entrega_local_valor null (não oferece).
// `cidades` = onde o vendedor entrega além do próprio município (replace-all).
const entrega = ref({
  local_ativa: true,
  local_valor: 0 as number | null,
  correios: false,
  retirada: false,
  cidades: [] as EntregaCidade[],
})
const salvandoEntrega = ref(false)

async function salvarEntrega() {
  salvandoEntrega.value = true
  try {
    const r = await api.put('/auth/profile/entrega', {
      entrega_local_valor: entrega.value.local_ativa ? (entrega.value.local_valor ?? 0) : null,
      envio_correios: entrega.value.correios,
      retirada_local: entrega.value.retirada,
      entrega_cidades: entrega.value.cidades,
    })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Falha ao salvar entrega'); return }
    message.success('Configuração de entrega salva')
  } catch { message.error('Erro de conexão') }
  finally { salvandoEntrega.value = false }
}

const docs = ref<{ imagem_id: string; descricao: string; preview: string }[]>([])
const observacao = ref('')
const uploadingDoc = ref(false)
const enviando = ref(false)

async function carregar() {
  loading.value = true
  try {
    const [tierRes, perfilRes] = await Promise.all([
      api.get('/auth/vendedor/tier'),
      api.get('/auth/profile/full'),
    ])
    if (tierRes.ok) {
      tier.value = await tierRes.json()
      if (tier.value?.anunciar.liberado) emit('liberado')
    } else message.error('Falha ao carregar seu status de vendedor')
    if (perfilRes.ok) {
      const p = await perfilRes.json()
      receb.value = {
        cpf: p.cpf ?? '',
        pix_key: p.pix_key ?? '',
        pix_key_type: p.pix_key_type ?? null,
        efi_conta: p.efi_conta ?? '',
      }
      entrega.value = {
        local_ativa: p.entrega_local_valor != null,
        local_valor: p.entrega_local_valor != null ? Number(p.entrega_local_valor) : 0,
        correios: Boolean(p.envio_correios),
        retirada: Boolean(p.retirada_local),
        cidades: Array.isArray(p.entrega_cidades) ? p.entrega_cidades : [],
      }
    }
  } catch { message.error('Erro de conexão') }
  finally { loading.value = false }
}

async function salvarRecebimento() {
  salvandoReceb.value = true
  try {
    const r = await api.put('/auth/profile/recebimento', {
      cpf: receb.value.cpf.trim() || null,
      pix_key: receb.value.pix_key.trim() || null,
      pix_key_type: receb.value.pix_key_type || null,
      efi_conta: receb.value.efi_conta.trim() || null,
    })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Falha ao salvar'); return }
    message.success('Dados de recebimento salvos')
    await carregar()
  } catch { message.error('Erro de conexão') }
  finally { salvandoReceb.value = false }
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
