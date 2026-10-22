<script setup lang="ts">
// "Perfil do grupo" — the grupo's profile view, hosted by AtualizarGrupo.vue
// and reached via the Perfil tab (under the lens) and its top sub-tab strip
// (Produtos | Membros | Configurações). It is
// the grupo's storefront as a member sees it: the SAME page a buyer reaches by
// tapping the grupo's name on a product card (GrupoPublico — header, share
// line, the grupo's shelf, the members), except the header is editable here
// (photo, name, @slug, description, contacts, horários) for whoever can
// manage the grupo. Products / Membros is picked by the host's sub-tab strip.
import { ref, computed, onMounted, watch } from 'vue'
import { sincronizarContextoDoGrupo } from '../stores/GrupoContexto'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import PerfilHeader from './PerfilHeader.vue'
import ProdutoCard from './ProdutoCard.vue'
import TituloSticky from './TituloSticky.vue'
import BotaoCompartilhar from './BotaoCompartilhar.vue'
import VisitasVitrineLinha from './VisitasVitrineLinha.vue'
import { compartilharLink } from '../utils/compartilhar'
import { useGrupoContatos } from '../utils/useGrupoContatos'
import { useGrupoHorarios } from '../utils/useGrupoHorarios'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

interface GrupoInfo {
  id: string
  nome: string | null
  username_slug: string | null
  bio: string | null
  /** Creator, root admin, or holder of a perfil/gerenciar grant — may edit. */
  can_manage: boolean
  horario_pedidos_inicio?: string | null
  horario_pedidos_fim?: string | null
  horario_pedidos_dias?: string | null
  horario_entregas_inicio?: string | null
  horario_entregas_fim?: string | null
  horario_entregas_dias?: string | null
  /** D48: repasse atrasado tira os anúncios do grupo da vitrine. */
  vendas_suspensas?: boolean
}
interface MembroPerfil {
  id: string
  email: string
  nome: string | null
  username_slug: string | null
  avatar_url: string | null
  bio: string | null
  is_creator: boolean
}

/** Qual metade da vitrine mostrar — a barra inferior do host (AtualizarGrupo) escolhe. */
const props = withDefaults(defineProps<{ aba?: 'produtos' | 'membros' }>(), { aba: 'produtos' })

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()

const grupoId = computed(() => String(route.params.grupoId))

// Contact block (WhatsApp / redes sociais / endereço) — shared with the grupo's
// settings screen, which shows the same header for the same grupo.
const contatos = useGrupoContatos(grupoId)
// Horários (pedidos/entregas) — same sharing story as the contacts.
const horarios = useGrupoHorarios(grupoId)

const grupo = ref<GrupoInfo | null>(null)
const logoUrl = ref<string | null>(null)
const membros = ref<MembroPerfil[]>([])
const produtos = ref<any[]>([])
const loading = ref(true)

const nomeGrupo = computed(() => grupo.value?.nome ?? grupo.value?.username_slug ?? 'Grupo')
const slugGrupo = computed(() => grupo.value?.username_slug ?? null)

// ── Vitrine: os mesmos cards e rotas da página pública do grupo ──
function verProduto(id: string) { router.push({ name: 'produto', params: { id } }) }
function goToVendedor(v: { username_slug?: string | null } | null) {
  if (v?.username_slug) router.push({ name: 'user-profile', params: { slug: v.username_slug } })
}
function onVerProvenancia(payload: { kind: 'producao'; id: string }) {
  router.push({ name: 'atividade-detail', params: { atividadeId: payload.id } })
}
/** Link público da vitrine (/g/@) — o mesmo que a página pública compartilha. Sem @, não há link. */
async function compartilhar() {
  if (!slugGrupo.value) return
  const url = `${window.location.origin}/g/${encodeURIComponent(slugGrupo.value)}`
  const r = await compartilharLink({ titulo: nomeGrupo.value, url })
  if (r === 'copiado') message.success('Link copiado! É só colar no WhatsApp.')
  else if (r === 'falhou') message.info(url, { duration: 10000 })
}
/** A prateleira do grupo pelo id (o grupo pode ainda não ter @) — só anúncios aprovados e com estoque, como na vitrine. */
async function carregarProdutos() {
  try {
    const res = await api.get(`/auth/produtos?grupo_id=${encodeURIComponent(grupoId.value)}&page_size=60`)
    const data = res.ok ? await res.json() : { items: [] }
    produtos.value = Array.isArray(data?.items) ? data.items : []
  } catch {
    produtos.value = []
  }
}

function nomeMembro(m: MembroPerfil): string { return m.nome ?? m.username_slug ?? m.email }
function initialsMembro(m: MembroPerfil): string {
  const name = m.nome ?? m.username_slug ?? m.email
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?'
}
function verMembro(m: MembroPerfil) {
  if (m.username_slug) router.push({ name: 'user-profile', params: { slug: m.username_slug } })
}

// Nome ou logo mudaram aqui: a tarja "Atuando como" acompanha quando a lente
// está neste grupo.
watch(() => [grupo.value?.nome ?? null, logoUrl.value] as const, ([nome, logo]) => {
  if (grupo.value) sincronizarContextoDoGrupo(grupo.value.id, { nome, logo_url: logo })
})

async function load() {
  loading.value = true
  try {
    const [gRes, logoRes, mRes] = await Promise.all([
      api.get(`/auth/grupos/${grupoId.value}`),
      api.get(`/auth/grupos/${grupoId.value}/logo`),
      api.get(`/auth/grupos/${grupoId.value}/members`),
    ])
    if (!gRes.ok) { message.error('Erro ao carregar o grupo'); return }
    grupo.value = await gRes.json()
    if (grupo.value) horarios.aplicarDoGrupo(grupo.value)
    if (logoRes.ok) {
      const logoData = await logoRes.json().catch(() => ({}))
      logoUrl.value = logoData?.logo_url ?? null
    }
    if (mRes.ok) membros.value = await mRes.json()
    // Only managers get the contact editor, but the values are shown to every
    // member, so they load either way.
    void contatos.carregar()
    void carregarProdutos()
  } catch {
    message.error('Erro de conexão')
  } finally {
    loading.value = false
  }
}

watch(grupoId, load)
onMounted(load)

// ── Identity editing (can_manage only; the API re-enforces via assertCanManage)
// PerfilHeader owns the per-field drafts and emits one saved field at a time;
// each goes to its own endpoint — the same routes AtualizarGrupo's settings
// screen posts to, so permissions and validation stay in one place server-side.
const identidadeSalvandoCampo = ref(false)
const identidadeSaving = computed(() =>
  identidadeSalvandoCampo.value || contatos.salvando.value || horarios.salvando.value,
)

async function onSalvarIdentidade({ campo, valor }: { campo: 'nome' | 'slug' | 'bio'; valor: string }) {
  if (!grupo.value) return
  if (campo === 'nome' && valor.trim().length < 2) {
    message.warning('Nome deve ter ao menos 2 caracteres')
    return
  }
  identidadeSalvandoCampo.value = true
  try {
    const r = campo === 'nome'
      ? await api.put(`/auth/grupos/${grupoId.value}/nome`, { nome: valor.trim() })
      : campo === 'slug'
        ? await api.put(`/auth/grupos/${grupoId.value}`, { slug: valor.trim().toLowerCase() || null })
        : await api.put(`/auth/grupos/${grupoId.value}/bio`, { bio: valor.trim() })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(d?.error ?? d?.details?.[0] ?? 'Erro ao salvar'); return }
    message.success('Perfil atualizado')
    await load()
  } catch {
    message.error('Erro de conexão')
  } finally {
    identidadeSalvandoCampo.value = false
  }
}

async function handleTrocarLogo(file: File) {
  if (file.size > 10 * 1024 * 1024) { message.error('Imagem muito grande (máximo 10MB)'); return }
  identidadeSalvandoCampo.value = true
  try {
    const formData = new FormData()
    formData.append('file', file, file.name)
    const deviceInfo = getDeviceInfo()
    const uploadRes = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent:         deviceInfo.user_agent,
          device_type:        deviceInfo.device_type,
          screen_resolution:  deviceInfo.screen_resolution,
          screen_color_depth: deviceInfo.screen_color_depth,
          pixel_ratio:        deviceInfo.pixel_ratio,
        }),
      },
      body: formData,
    })
    const uploadData = await uploadRes.json().catch(() => ({}))
    if (!uploadRes.ok) { message.error(uploadData?.error ?? 'Falha ao enviar imagem'); return }
    const imagemId = uploadData?.imagem?.id
    if (!imagemId) { message.error('Resposta inesperada do servidor de imagens'); return }
    const linkRes = await api.put(`/auth/grupos/${grupoId.value}/logo`, { imagem_id: imagemId })
    const linkData = await linkRes.json().catch(() => ({}))
    if (!linkRes.ok) { message.error(linkData?.error ?? 'Falha ao definir logo'); return }
    logoUrl.value = uploadData.imagem.imagem_url
    message.success('Logo atualizado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    identidadeSalvandoCampo.value = false
  }
}

async function handleClearLogo() {
  identidadeSalvandoCampo.value = true
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/logo`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao remover logo'); return }
    logoUrl.value = null
    message.success('Logo removido')
  } catch {
    message.error('Erro de conexão')
  } finally {
    identidadeSalvandoCampo.value = false
  }
}
</script>

<template>
  <div class="grupo-perfil">
    <n-spin v-if="loading" style="display: flex; justify-content: center; padding: 40px;" />
    <n-empty v-else-if="!grupo" description="Grupo não encontrado" style="margin-top: 30px;" />
    <template v-else>
      <TituloSticky :texto="nomeGrupo" icone="grupos" />
      <!--
        Identity header — the SAME component a person's profile uses
        (PerfilHeader), so viewing and editing a grupo works exactly like
        viewing and editing yourself: avatar with its trocar/remover badges,
        and a pencil per field that swaps the text for an input in place.
        The public page (GrupoPublico) draws this very header read-only.
      -->
      <div class="container">
        <PerfilHeader
          :avatar-url="logoUrl"
          :nome="grupo.nome"
          :slug="grupo.username_slug"
          :bio="grupo.bio"
          :editavel="grupo.can_manage"
          :salvando="identidadeSaving"
          :pode-remover-avatar="true"
          slug-hint="Apenas letras minúsculas, números e hifens. Mínimo 2 caracteres."
          com-contatos
          com-endereco-principal
          :whatsapps="contatos.whatsappsHeader.value"
          :redes-sociais="contatos.sociaisHeader.value"
          :enderecos="contatos.enderecosHeader.value"
          :buscar-cep="contatos.buscarCepHeader"
          com-horarios
          :horario-pedidos="horarios.horarioPedidos.value"
          :horario-entregas="horarios.horarioEntregas.value"
          @salvar="onSalvarIdentidade"
          @trocar-avatar="handleTrocarLogo"
          @remover-avatar="handleClearLogo"
          @adicionar-whatsapp="contatos.handleAddWhatsapp"
          @remover-whatsapp="contatos.handleRemoveWhatsapp"
          @adicionar-social="contatos.handleAddSocial"
          @remover-social="contatos.handleRemoveSocial"
          @adicionar-endereco="contatos.handleAddEndereco"
          @remover-endereco="contatos.handleRemoveEndereco"
          @endereco-principal="contatos.handleSetEnderecoPrincipal"
          @salvar-horario="horarios.salvarHorario"
        />
        <!-- Mesma linha da página pública: visitas (quem gere) à esquerda,
             Compartilhar à direita. As duas precisam do @ do grupo — sem @
             não existe link público ainda, e a linha diz isso. -->
        <div class="grupo-acoes">
          <template v-if="slugGrupo">
            <VisitasVitrineLinha v-if="grupo.can_manage" tipo="grupo" :slug="slugGrupo" />
            <BotaoCompartilhar titulo="Compartilhar a vitrine do grupo" @click="compartilhar" />
          </template>
          <span v-else class="grupo-sem-slug" data-test="sem-slug">
            Defina o @ do grupo para a vitrine ter um link para compartilhar.
          </span>
        </div>
      </div>

      <!-- Anúncios do grupo — os mesmos cards da página pública (com o
           controle de quantidade, como lá para quem está logado). -->
      <div v-if="props.aba === 'produtos'" class="container grupo-secao" data-test="secao-produtos">
        <h2 class="grupo-subtitulo">Anúncios do grupo</h2>
        <n-empty
          v-if="produtos.length === 0"
          :description="grupo.vendas_suspensas
            ? 'Os anúncios deste grupo estão suspensos no momento'
            : 'Este grupo ainda não tem anúncios'"
        />
        <div v-else class="grupo-produtos">
          <ProdutoCard
            v-for="p in produtos"
            :key="p.id"
            :produto="p"
            :data-produto-id="p.id"
            :show-avaliar="false"
            :show-reviews="false"
            :show-denounce="false"
            :grupo-da-pagina="slugGrupo"
            show-compartilhar
            @ver-produto="verProduto"
            @ver-provenancia="onVerProvenancia"
            @go-vendedor="goToVendedor"
            @go-grupo="() => {}"
          />
        </div>
      </div>

      <!-- Membros — same full-width cards as the logged-out Usuários directory. -->
      <div v-else class="container grupo-secao" data-test="secao-membros">
        <h2 class="grupo-subtitulo">Membros</h2>
        <n-empty v-if="membros.length === 0" description="Nenhum membro" />
        <div v-else class="membro-lista">
          <div v-for="m in membros" :key="m.id" class="membro-card" @click="verMembro(m)">
            <n-avatar v-if="m.avatar_url" round :size="80" :src="m.avatar_url" object-fit="cover" />
            <n-avatar v-else round :size="80">{{ initialsMembro(m) }}</n-avatar>
            <div class="membro-info">
              <div class="membro-nome" :class="{ 'is-link': !!m.username_slug }">
                {{ nomeMembro(m) }}
                <n-tag v-if="m.is_creator" type="success" size="small" style="margin-left: 6px;">Criador</n-tag>
              </div>
              <div v-if="m.username_slug" class="membro-slug">@{{ m.username_slug }}</div>
              <p v-if="m.bio" class="membro-bio">{{ m.bio }}</p>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="sass">
$tablet: 640px
$desktop: 900px

.grupo-perfil
  padding-top: 20px

.container
  width: 100%
  max-width: 720px
  margin: 0 auto 20px
  padding: 0 14px
  box-sizing: border-box

// Header — mirrors UserProfile's .seller-header proportions.
// Values mirror UserProfile's `.seller-*` header so a grupo's profile and a
// person's read as the same object at a glance. The markup was already the same
// anatomy (avatar · nome · @slug · trailing action, bio underneath); only these
// numbers had drifted — tighter gap, no top padding, heavier and brighter name.
// Header styling lives in PerfilHeader now — this view no longer draws its
// own avatar/nome/slug/bio, nor the edit card that replaced them.

// Linha do Compartilhar — igual à página pública: visitas à esquerda (quando
// há), Compartilhar sempre preso à direita.
.grupo-acoes
  display: flex
  align-items: center
  justify-content: flex-end
  gap: 10px
  padding: 0 4px
  margin-top: 8px
  > :last-child
    margin-left: auto

.grupo-sem-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.55)

.grupo-secao
  margin-top: 8px

.grupo-subtitulo
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.1rem
  margin-bottom: 12px

// Mesma coluna da página pública: cards de produto e de membro na mesma largura.
.grupo-produtos
  width: 100%
  max-width: 600px
  margin: 0 auto
  display: flex
  flex-direction: column
  gap: 16px

// Member cards — same look as PublicUsuarios' one-per-line cards.
.membro-lista
  max-width: 600px
  margin: 0 auto

  display: flex
  flex-direction: column
  gap: 14px

.membro-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 10px
  padding: 16px
  display: flex
  align-items: center
  gap: 16px
  cursor: pointer
  :deep(.n-avatar)
    flex-shrink: 0
  &:hover .membro-nome
    text-decoration: underline

.membro-info
  display: flex
  flex-direction: column
  gap: 4px
  min-width: 0

.membro-nome
  font-weight: 600
  font-size: 1.05rem
  color: rgba(255, 255, 255, 0.9)
  // O card abre o perfil do membro: nome na cor de link quando há perfil.
  &.is-link
    color: var(--cor-link)

.membro-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

.membro-bio
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.6)
  margin: 4px 0 0
  display: -webkit-box
  -webkit-line-clamp: 2
  -webkit-box-orient: vertical
  overflow: hidden
</style>
