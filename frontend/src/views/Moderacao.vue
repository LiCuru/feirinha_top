<template>
  <div class="moderacao-page">
    <!--
      Title + help button teleported into TopMenu's #topmenu-actions-slot,
      same way Mercado.vue teleports its sub-tab strip. The slot is a flex:1
      zone in TopMenu's iconsRow, to the left of the cart/chat/notifications
      icons — putting the Moderação title there reclaims the space the bell
      row was leaving empty on this page and brings the page chrome in line
      with Mercado's pattern.
    -->
    <Teleport to="#topmenu-actions-slot">
      <div class="moderacao-titulo-slot">
        <span class="moderacao-titulo-text">Moderação</span>
        <n-button text class="ajuda-btn" title="O que é Moderação?" @click="showAjudaModal = true">
          <n-icon :size="18">
            <svg viewBox="0 0 24 24">
              <path fill="currentColor" d="M11,18H13V16H11V18M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,6A4,4 0 0,0 8,10H10A2,2 0 0,1 12,8A2,2 0 0,1 14,10C14,12 11,11.75 11,15H13C13,12.75 16,12.5 16,10A4,4 0 0,0 12,6Z" />
            </svg>
          </n-icon>
        </n-button>
      </div>
    </Teleport>

    <div class="container nav-container">
      <!--
        Nested navbar (Sementes crioulas / Denúncias) — centered and padded
        to match Mercado.vue's `.mercado-subtabs` look (per-tab horizontal
        padding trimmed, underline flush with the row baseline). `justify-content
        space-evenly` mirrors Mercado's centering pattern.
      -->
      <n-tabs
        v-model:value="aba"
        type="line"
        animated
        justify-content="space-evenly"
        class="moderacao-subtabs"
      >
        <n-tab-pane name="vendedores"   :tab="vendedoresTabLabel" />
        <n-tab-pane name="grupos"       :tab="gruposTabLabel" />
        <n-tab-pane name="autorizacoes" :tab="autorizacoesTabLabel" />
        <n-tab-pane name="denuncias"    :tab="denunciasTabLabel" />
      </n-tabs>
    </div>

    <!-- ══════════════ VENDEDORES (aprovação manual — Tier 0) ══════════════ -->
    <template v-if="aba === 'vendedores'">
      <div class="container">
        <n-spin v-if="loadingVend" />
        <n-empty
          v-else-if="vendedoresFiltrados.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma solicitação pendente' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card
            v-for="a in vendedoresFiltrados"
            :key="a.id"
            class="item-card"
            size="small"
            :bordered="true"
          >
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  {{ a.usuario?.nome ?? a.usuario?.username_slug ?? 'Usuário' }}
                  <span class="item-handle" v-if="a.usuario?.username_slug">@{{ a.usuario.username_slug }}</span>
                </div>
                <div class="item-sub">{{ formatDate(a.submitted_at) }}</div>
              </div>
              <n-tag :type="statusTagType(a.status)">{{ a.status }}</n-tag>
            </div>

            <p v-if="a.observacao" class="item-observacao">
              <strong>Observação:</strong> {{ a.observacao }}
            </p>

            <div v-if="a.documentos.length > 0" class="documentos">
              <div class="documentos-label">Documentos enviados:</div>
              <div class="documentos-grid">
                <div
                  v-for="d in a.documentos"
                  :key="d.id"
                  class="documento-thumb"
                  :title="d.descricao ?? ''"
                  @click="abrirImagem(d.imagem_url, d.descricao)"
                >
                  <img v-if="d.imagem_url" :src="d.imagem_url" :alt="d.descricao ?? 'documento'" />
                  <span v-else>📄</span>
                  <div v-if="d.descricao" class="documento-legenda">{{ d.descricao }}</div>
                </div>
              </div>
            </div>

            <div v-if="modo === 'pendente' && a.status === 'pendente'" class="acoes">
              <n-button type="primary" :loading="busy === a.id" @click="aprovarVendedor(a.id)">
                Aprovar
              </n-button>
              <n-button :loading="busy === a.id" @click="abrirRejeicaoVendedor(a)">
                Rejeitar
              </n-button>
            </div>
            <template v-else>
              <div v-if="a.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ a.reviewer.nome ?? a.reviewer.username_slug ?? '—' }}</strong>
                em {{ a.reviewed_at ? formatDate(a.reviewed_at) : '—' }}
              </div>
              <div v-if="a.rejection_reason" class="rejection">
                <strong>Motivo:</strong> {{ a.rejection_reason }}
              </div>
              <div class="acoes">
                <n-button v-if="a.status === 'aprovada'" type="error" tertiary :loading="busy === a.id" @click="abrirRevogacaoVendedor(a)">
                  Revogar autorização
                </n-button>
                <!-- LGPD: após decidir, apagar os documentos; o veredito fica. -->
                <n-button v-if="a.status !== 'pendente' && a.documentos.length > 0" tertiary :loading="busy === a.id" @click="purgarDocumentos(a.id)">
                  Apagar documentos (LGPD)
                </n-button>
              </div>
            </template>
          </n-card>
        </div>
      </div>
    </template>

    <!-- ══════════════ GRUPOS (autorização de venda do grupo) ══════════════
         O DONO do grupo solicita; aprovar aqui libera anúncios grupo-branded
         (quem anuncia continua precisando da própria aprovação pessoal). -->
    <template v-if="aba === 'grupos'">
      <div class="container">
        <n-spin v-if="loadingGrupos" />
        <n-empty
          v-else-if="gruposFiltrados.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma solicitação pendente' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card
            v-for="a in gruposFiltrados"
            :key="a.id"
            class="item-card"
            size="small"
            :bordered="true"
          >
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  {{ a.grupo?.nome ?? 'Grupo' }}
                  <span class="item-handle" v-if="a.grupo?.username_slug">@{{ a.grupo.username_slug }}</span>
                </div>
                <div class="item-sub">
                  Solicitado por {{ a.solicitante?.nome ?? a.solicitante?.username_slug ?? '—' }}
                  · {{ formatDate(a.submitted_at) }}
                </div>
              </div>
              <n-tag :type="statusTagType(a.status)">{{ a.status }}</n-tag>
            </div>

            <p v-if="a.observacao" class="item-observacao">
              <strong>Observação:</strong> {{ a.observacao }}
            </p>

            <div v-if="modo === 'pendente' && a.status === 'pendente'" class="acoes">
              <n-button type="primary" :loading="busy === a.id" @click="aprovarGrupo(a.id)">
                Aprovar
              </n-button>
              <n-button :loading="busy === a.id" @click="abrirRejeicaoGrupo(a)">
                Rejeitar
              </n-button>
            </div>
            <template v-else>
              <div v-if="a.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ a.reviewer.nome ?? a.reviewer.username_slug ?? '—' }}</strong>
                em {{ a.reviewed_at ? formatDate(a.reviewed_at) : '—' }}
              </div>
              <div v-if="a.rejection_reason" class="rejection">
                <strong>Motivo:</strong> {{ a.rejection_reason }}
              </div>
              <div class="acoes">
                <n-button v-if="a.status === 'aprovada'" type="error" tertiary :loading="busy === a.id" @click="abrirRevogacaoGrupo(a)">
                  Revogar autorização
                </n-button>
              </div>
            </template>
          </n-card>
        </div>
      </div>
    </template>

    <!-- ══════════════ SEMENTES CRIOULAS ══════════════ -->
    <template v-if="aba === 'autorizacoes'">
      <div class="container">
        <n-spin v-if="loadingAut" />
        <n-empty
          v-else-if="autorizacoesFiltradas.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma solicitação pendente' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card
            v-for="a in autorizacoesFiltradas"
            :key="a.id"
            class="item-card"
            size="small"
            :bordered="true"
          >
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  {{ a.usuario?.nome ?? a.usuario?.username_slug ?? 'Usuário' }}
                  <span class="item-handle" v-if="a.usuario?.username_slug">@{{ a.usuario.username_slug }}</span>
                </div>
                <div class="item-sub">
                  {{ formatDate(a.submitted_at) }} · categoria:
                  <n-tag size="small" :type="categoriaTagType(a.categoria)">
                    {{ categoriaLabel(a.categoria) }}
                  </n-tag>
                </div>
              </div>
              <n-tag :type="statusTagType(a.status)">{{ a.status }}</n-tag>
            </div>

            <p v-if="a.observacao" class="item-observacao">
              <strong>Observação:</strong> {{ a.observacao }}
            </p>

            <div v-if="a.documentos.length > 0" class="documentos">
              <div class="documentos-label">Documentos enviados:</div>
              <div class="documentos-grid">
                <div
                  v-for="d in a.documentos"
                  :key="d.id"
                  class="documento-thumb"
                  :title="d.descricao ?? ''"
                  @click="abrirImagem(d.imagem_url, d.descricao)"
                >
                  <img v-if="d.imagem_url" :src="d.imagem_url" :alt="d.descricao ?? 'documento'" />
                  <span v-else>📄</span>
                  <div v-if="d.descricao" class="documento-legenda">{{ d.descricao }}</div>
                </div>
              </div>
            </div>

            <!-- Modo "Aprovar": actions only on pending rows. -->
            <div v-if="modo === 'pendente' && a.status === 'pendente'" class="acoes">
              <n-button type="primary" :loading="busy === a.id" @click="aprovar(a.id)">
                Aprovar
              </n-button>
              <n-button :loading="busy === a.id" @click="abrirRejeicao(a)">
                Rejeitar
              </n-button>
            </div>
            <!-- Modo "Histórico": show who reviewed + when + (for approved) Revoke. -->
            <template v-else>
              <div v-if="a.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ a.reviewer.nome ?? a.reviewer.username_slug ?? '—' }}</strong>
                em {{ a.reviewed_at ? formatDate(a.reviewed_at) : '—' }}
              </div>
              <div v-if="a.rejection_reason" class="rejection">
                <strong>Motivo:</strong> {{ a.rejection_reason }}
              </div>
              <div v-if="a.status === 'aprovada'" class="acoes">
                <n-button type="error" tertiary :loading="busy === a.id" @click="abrirRevogacao(a)">
                  Revogar autorização
                </n-button>
              </div>
            </template>
          </n-card>
        </div>
      </div>
    </template>

    <!-- ══════════════ DENÚNCIAS ══════════════ -->
    <template v-else-if="aba === 'denuncias'">
      <div class="container">
        <n-spin v-if="loadingDen" />
        <n-empty
          v-else-if="denunciasFiltradas.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma denúncia pendente' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card
            v-for="d in denunciasFiltradas"
            :key="d.id"
            class="item-card"
            size="small"
            :bordered="true"
          >
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  Denúncia contra produto
                  <n-button text size="tiny" @click="abrirProduto(d.produto_id)">
                    ({{ d.produto_id.slice(0, 8) }}…)
                  </n-button>
                </div>
                <div class="item-sub">
                  {{ formatDate(d.created_at) }} · por
                  {{ d.denunciante?.nome ?? d.denunciante?.username_slug ?? '—' }}
                </div>
              </div>
              <div class="header-tags">
                <n-tag :type="motivoTagType(d.motivo)">{{ motivoLabel(d.motivo) }}</n-tag>
                <n-tag v-if="modo === 'historico'" :type="denunciaStatusTagType(d.status)">{{ d.status }}</n-tag>
              </div>
            </div>

            <p v-if="d.detalhe" class="item-observacao">
              <strong>Detalhamento:</strong> {{ d.detalhe }}
            </p>

            <div v-if="modo === 'pendente' && d.status === 'pendente'" class="acoes">
              <n-button
                type="error"
                :loading="busy === d.id"
                @click="reviewDenuncia(d.id, 'procedente', 'remover_produto')"
              >
                Procedente — Remover produto
              </n-button>
              <n-button
                type="warning"
                :loading="busy === d.id"
                @click="reviewDenuncia(d.id, 'procedente', 'avisar_vendedor')"
              >
                Procedente — Avisar vendedor
              </n-button>
              <n-button
                :loading="busy === d.id"
                @click="reviewDenuncia(d.id, 'improcedente', 'nenhuma')"
              >
                Improcedente
              </n-button>
            </div>
            <template v-else-if="modo === 'historico' && d.status !== 'pendente'">
              <div v-if="d.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ d.reviewer.nome ?? d.reviewer.username_slug ?? '—' }}</strong>
                em {{ d.reviewed_at ? formatDate(d.reviewed_at) : '—' }}
                <span v-if="d.action_taken">· ação: <strong>{{ actionLabel(d.action_taken) }}</strong></span>
              </div>
            </template>
          </n-card>
        </div>
      </div>
    </template>

    <!--
      Bottom menu — same shape and CSS class names as Mercado.vue's bottom
      action bar (vertical icon-on-top / label-below stack, primary-color
      active state, 2px top line via ::before). Acts as a mode switcher
      between the *pending* queue ("Aprovar") and the *history* view
      ("Ver histórico"). Stays the same regardless of which tab (Sementes
      crioulas / Denúncias) is active — the `modo` toggle applies to both.
    -->
    <Teleport to="#app-bottom-slot">
    <div class="bottom-action-bar">
      <button
        class="bottom-action-btn"
        :class="{ active: modo === 'pendente' }"
        @click="setModo('pendente')"
      >
        <n-icon :size="20">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z" />
          </svg>
        </n-icon>
        <span>Aprovar</span>
      </button>
      <button
        class="bottom-action-btn"
        :class="{ active: modo === 'historico' }"
        @click="setModo('historico')"
      >
        <n-icon :size="20">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3" />
          </svg>
        </n-icon>
        <span>Ver histórico</span>
      </button>
    </div>
    </Teleport>

    <!-- Reject / revoke reason modal -->
    <n-modal v-model:show="showReasonModal" preset="card" :title="reasonTitle" style="width: 92vw; max-width: 460px;">
      <n-input
        v-model:value="reasonText"
        type="textarea"
        :rows="4"
        :maxlength="2000"
        show-count
        placeholder="Explique o motivo (visível para o usuário)"
      />
      <n-space justify="end" style="margin-top: 16px;">
        <n-button @click="showReasonModal = false">Cancelar</n-button>
        <n-button type="error" :loading="busy === reasonTarget?.id" :disabled="!reasonText.trim()" @click="confirmReason">
          Confirmar
        </n-button>
      </n-space>
    </n-modal>

    <!-- Image preview modal -->
    <n-modal v-model:show="showImgModal" preset="card" :title="imgCaption || 'Documento'" style="width: 92vw; max-width: 720px;">
      <img v-if="imgUrl" :src="imgUrl" style="max-width: 100%; max-height: 70vh; display: block; margin: 0 auto;" />
    </n-modal>

    <!-- Ajuda modal (replaces the inline intro paragraph) -->
    <n-modal v-model:show="showAjudaModal" preset="card" title="Sobre a Moderação" style="width: 92vw; max-width: 520px;">
      <p class="ajuda-paragrafo">
        Esta é a fila de revisão da plataforma. Aqui você encontra:
      </p>
      <ul class="ajuda-lista">
        <li>
          <strong>Sementes crioulas</strong> — solicitações de autorização para venda
          de sementes amparadas pela <strong>Lei nº 11.326/2006</strong>
          (agricultura familiar) e pelo <strong>Decreto nº 10.586/2020</strong>.
          O solicitante anexa documentos comprovando sua categoria
          (Assentado / Indígena / Quilombola / outro). Aprove apenas após
          conferir os documentos.
        </li>
        <li>
          <strong>Denúncias</strong> — relatos de usuários contra produtos por
          conteúdo ofensivo ou por venda ilegal de sementes
          (<strong>Lei nº 10.711/2003</strong>). Decida se a denúncia é
          procedente e a ação a ser tomada (remover produto, avisar vendedor
          ou nenhuma ação).
        </li>
      </ul>
      <p class="ajuda-paragrafo">
        Use o menu inferior para alternar entre os itens pendentes
        (<strong>Aprovar</strong>) e o histórico das decisões já tomadas
        (<strong>Ver histórico</strong>).
      </p>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useMessage } from 'naive-ui'
import { useRouter } from 'vue-router'
import { api } from '../utils/api'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface DocumentoRef { id: string; descricao: string | null; imagem_url: string | null; uploaded_at: string }
interface Autorizacao {
  id: string
  usuario: UserRef | null
  categoria: 'assentado' | 'indigena' | 'quilombola' | 'outro' | null
  status: 'pendente' | 'aprovada' | 'rejeitada' | 'revogada'
  observacao: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewer: UserRef | null
  rejection_reason: string | null
  documentos: DocumentoRef[]
}
// Vendedor (Tier 0) — mesmo shape da Autorizacao de sementes, sem categoria.
interface VendedorAutorizacao {
  id: string
  usuario: UserRef | null
  status: 'pendente' | 'aprovada' | 'rejeitada' | 'revogada'
  observacao: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewer: UserRef | null
  rejection_reason: string | null
  documentos: DocumentoRef[]
}
interface GrupoAutorizacao {
  id: string
  grupo: { id: string; nome: string | null; username_slug?: string | null } | null
  solicitante: UserRef | null
  status: 'pendente' | 'aprovada' | 'rejeitada' | 'revogada'
  observacao: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewer: UserRef | null
  rejection_reason: string | null
}
interface Denuncia {
  id: string
  produto_id: string
  denunciante: UserRef | null
  motivo: 'ofensivo' | 'sementes_ilegais' | 'outro'
  detalhe: string | null
  created_at: string
  status: 'pendente' | 'procedente' | 'improcedente'
  reviewer: UserRef | null
  reviewed_at: string | null
  action_taken: string | null
}

const message = useMessage()
const router = useRouter()

// Top-level tab — which moderation queue.
const aba = ref<'vendedores' | 'grupos' | 'autorizacoes' | 'denuncias'>('vendedores')
// Bottom-bar mode — Aprovar (pending queue) vs. Ver histórico (decided rows).
const modo = ref<'pendente' | 'historico'>('pendente')

const autorizacoes = ref<Autorizacao[]>([])
const vendedores = ref<VendedorAutorizacao[]>([])
const gruposAut = ref<GrupoAutorizacao[]>([])
const denuncias = ref<Denuncia[]>([])
const loadingAut = ref(false)
const loadingVend = ref(false)
const loadingGrupos = ref(false)
const loadingDen = ref(false)
const busy = ref<string | null>(null)

// "Aprovar" mode shows pending; "Ver histórico" shows everything that's been
// reviewed (any non-pending status). Filtering is client-side after fetching
// the appropriate slice from the backend.
const autorizacoesFiltradas = computed(() =>
  modo.value === 'pendente'
    ? autorizacoes.value.filter((a) => a.status === 'pendente')
    : autorizacoes.value.filter((a) => a.status !== 'pendente'),
)
const denunciasFiltradas = computed(() =>
  modo.value === 'pendente'
    ? denuncias.value.filter((d) => d.status === 'pendente')
    : denuncias.value.filter((d) => d.status !== 'pendente'),
)
const vendedoresFiltrados = computed(() =>
  modo.value === 'pendente'
    ? vendedores.value.filter((a) => a.status === 'pendente')
    : vendedores.value.filter((a) => a.status !== 'pendente'),
)
const gruposFiltrados = computed(() =>
  modo.value === 'pendente'
    ? gruposAut.value.filter((a) => a.status === 'pendente')
    : gruposAut.value.filter((a) => a.status !== 'pendente'),
)

// Tab labels — pending counts in Aprovar mode; total history counts when
// the history view is active (so the moderator can see at a glance how
// much each queue has accumulated).
const autorizacoesTabLabel = computed(() => {
  const n = modo.value === 'pendente'
    ? autorizacoes.value.filter((a) => a.status === 'pendente').length
    : autorizacoes.value.filter((a) => a.status !== 'pendente').length
  return `Sementes crioulas (${n})`
})
const denunciasTabLabel = computed(() => {
  const n = modo.value === 'pendente'
    ? denuncias.value.filter((d) => d.status === 'pendente').length
    : denuncias.value.filter((d) => d.status !== 'pendente').length
  return `Denúncias (${n})`
})
const vendedoresTabLabel = computed(() => {
  const n = modo.value === 'pendente'
    ? vendedores.value.filter((a) => a.status === 'pendente').length
    : vendedores.value.filter((a) => a.status !== 'pendente').length
  return `Vendedores (${n})`
})
const gruposTabLabel = computed(() => {
  const n = modo.value === 'pendente'
    ? gruposAut.value.filter((a) => a.status === 'pendente').length
    : gruposAut.value.filter((a) => a.status !== 'pendente').length
  return `Grupos (${n})`
})

async function loadAutorizacoes() {
  loadingAut.value = true
  try {
    // No status filter — service returns the full slice ordered by
    // submitted_at desc; we slice client-side via the `autorizacoesFiltradas`
    // computed. Keeps the moderator from having to refetch when toggling
    // between Aprovar and Ver histórico.
    const r = await api.get('/auth/sementes/autorizacao')
    if (r.ok) autorizacoes.value = await r.json()
    else message.error('Falha ao carregar solicitações')
  } catch { message.error('Erro de conexão') }
  finally { loadingAut.value = false }
}

async function loadVendedores() {
  loadingVend.value = true
  try {
    const r = await api.get('/auth/vendedor/autorizacao')
    if (r.ok) vendedores.value = await r.json()
    else message.error('Falha ao carregar solicitações de vendedores')
  } catch { message.error('Erro de conexão') }
  finally { loadingVend.value = false }
}

async function loadGrupos() {
  loadingGrupos.value = true
  try {
    const r = await api.get('/auth/grupo-vendedor/autorizacao')
    if (r.ok) gruposAut.value = await r.json()
    else message.error('Falha ao carregar solicitações de grupos')
  } catch { message.error('Erro de conexão') }
  finally { loadingGrupos.value = false }
}

async function aprovarGrupo(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/grupo-vendedor/autorizacao/${id}/aprovar`)
    if (r.ok) { message.success('Venda pelo grupo aprovada'); await loadGrupos() }
    else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao aprovar')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

async function aprovarVendedor(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/vendedor/autorizacao/${id}/aprovar`)
    if (r.ok) { message.success('Vendedor aprovado'); await loadVendedores() }
    else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao aprovar')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

async function purgarDocumentos(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/vendedor/autorizacao/${id}/purgar-documentos`)
    if (r.ok) { message.success('Documentos apagados'); await loadVendedores() }
    else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao apagar documentos')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

async function loadDenuncias() {
  loadingDen.value = true
  try {
    const r = await api.get('/auth/denuncias')
    if (r.ok) denuncias.value = await r.json()
    else message.error('Falha ao carregar denúncias')
  } catch { message.error('Erro de conexão') }
  finally { loadingDen.value = false }
}

async function aprovar(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/sementes/autorizacao/${id}/aprovar`)
    if (r.ok) { message.success('Autorização aprovada'); await loadAutorizacoes() }
    else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao aprovar')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

// ── Reject / revoke reason flow ─────────────────────────────────────────────
// Shared by the two authorization queues (sementes / vendedores) — the
// `reasonQueue` picks which endpoint family the confirm posts to.
const showReasonModal = ref(false)
const reasonText = ref('')
const reasonTarget = ref<Autorizacao | VendedorAutorizacao | GrupoAutorizacao | null>(null)
const reasonMode = ref<'rejeitar' | 'revogar'>('rejeitar')
const reasonQueue = ref<'sementes' | 'vendedor' | 'grupo'>('sementes')
const reasonTitle = computed(() =>
  reasonMode.value === 'rejeitar' ? 'Rejeitar solicitação' : 'Revogar autorização',
)
function abrirRejeicao(a: Autorizacao) {
  reasonTarget.value = a
  reasonMode.value = 'rejeitar'
  reasonQueue.value = 'sementes'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRevogacao(a: Autorizacao) {
  reasonTarget.value = a
  reasonMode.value = 'revogar'
  reasonQueue.value = 'sementes'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRejeicaoVendedor(a: VendedorAutorizacao) {
  reasonTarget.value = a
  reasonMode.value = 'rejeitar'
  reasonQueue.value = 'vendedor'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRevogacaoVendedor(a: VendedorAutorizacao) {
  reasonTarget.value = a
  reasonMode.value = 'revogar'
  reasonQueue.value = 'vendedor'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRejeicaoGrupo(a: GrupoAutorizacao) {
  reasonTarget.value = a
  reasonMode.value = 'rejeitar'
  reasonQueue.value = 'grupo'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRevogacaoGrupo(a: GrupoAutorizacao) {
  reasonTarget.value = a
  reasonMode.value = 'revogar'
  reasonQueue.value = 'grupo'
  reasonText.value = ''
  showReasonModal.value = true
}
async function confirmReason() {
  if (!reasonTarget.value) return
  const id = reasonTarget.value.id
  const path = reasonMode.value === 'rejeitar' ? 'rejeitar' : 'revogar'
  const base = reasonQueue.value === 'vendedor'
    ? '/auth/vendedor/autorizacao'
    : reasonQueue.value === 'grupo'
      ? '/auth/grupo-vendedor/autorizacao'
      : '/auth/sementes/autorizacao'
  busy.value = id
  try {
    const r = await api.post(`${base}/${id}/${path}`, { reason: reasonText.value.trim() })
    if (r.ok) {
      message.success(reasonMode.value === 'rejeitar' ? 'Solicitação rejeitada' : 'Autorização revogada')
      showReasonModal.value = false
      if (reasonQueue.value === 'vendedor') await loadVendedores()
      else if (reasonQueue.value === 'grupo') await loadGrupos()
      else await loadAutorizacoes()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha na operação')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

async function reviewDenuncia(id: string, status: 'procedente' | 'improcedente', action: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/denuncias/${id}/review`, { status, action_taken: action })
    if (r.ok) { message.success('Denúncia revisada'); await loadDenuncias() }
    else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao revisar')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

function abrirProduto(produtoId: string) {
  router.push({ name: 'mercado', query: { produto: produtoId } })
}

function setModo(m: 'pendente' | 'historico') {
  modo.value = m
}

// ── Image preview ───────────────────────────────────────────────────────────
const showImgModal = ref(false)
const imgUrl = ref<string | null>(null)
const imgCaption = ref<string | null>(null)
function abrirImagem(url: string | null, caption: string | null) {
  if (!url) return
  imgUrl.value = url
  imgCaption.value = caption
  showImgModal.value = true
}

// ── Ajuda modal ─────────────────────────────────────────────────────────────
const showAjudaModal = ref(false)

// ── Display helpers ────────────────────────────────────────────────────────
function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR')
}
function categoriaLabel(c: string | null): string {
  if (c === 'assentado') return 'Assentado (INCRA)'
  if (c === 'indigena') return 'Indígena'
  if (c === 'quilombola') return 'Quilombola'
  if (c === 'outro') return 'Outro'
  return '—'
}
function categoriaTagType(c: string | null): 'success' | 'warning' | 'info' | 'default' {
  if (c === 'assentado' || c === 'indigena' || c === 'quilombola') return 'success'
  if (c === 'outro') return 'info'
  return 'default'
}
function statusTagType(s: string): 'warning' | 'success' | 'error' | 'default' {
  if (s === 'pendente') return 'warning'
  if (s === 'aprovada') return 'success'
  if (s === 'rejeitada' || s === 'revogada') return 'error'
  return 'default'
}
function motivoLabel(m: string): string {
  if (m === 'ofensivo') return 'Ofensivo'
  if (m === 'sementes_ilegais') return 'Venda ilegal de sementes'
  return 'Outro'
}
function motivoTagType(m: string): 'error' | 'warning' | 'default' {
  if (m === 'sementes_ilegais') return 'error'
  if (m === 'ofensivo') return 'warning'
  return 'default'
}
function denunciaStatusTagType(s: string): 'success' | 'error' | 'warning' | 'default' {
  if (s === 'procedente') return 'error'
  if (s === 'improcedente') return 'success'
  if (s === 'pendente') return 'warning'
  return 'default'
}
function actionLabel(a: string): string {
  if (a === 'remover_produto') return 'Produto removido'
  if (a === 'banir_usuario') return 'Usuário banido'
  if (a === 'avisar_vendedor') return 'Vendedor avisado'
  if (a === 'nenhuma') return 'Nenhuma'
  return a
}

watch(aba, () => { /* tab swap is local-only — no refetch */ })

onMounted(() => {
  loadVendedores()
  loadGrupos()
  loadAutorizacoes()
  loadDenuncias()
})

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showAjudaModal)
useBackButtonClose(showImgModal)
useBackButtonClose(showReasonModal)
</script>

<style scoped lang="sass">
$tablet: 640px

.moderacao-page
  // Same top padding Mercado uses to clear TopMenu's iconsRow chrome.
  padding-top: 1.25rem
  padding-bottom: 20px

// Teleported "Moderação ?" pair that lives inside TopMenu's
// `.topmenu-actions-slot` (a `flex: 1` zone to the left of the cart/chat/
// notif icons). Sized to read as a section label, not a page-title h1 —
// the bar is ~40px tall and shares space with three icons, so the text is
// trimmed to fit. "?" sits to its right with subtle hover color.
.moderacao-titulo-slot
  display: flex
  align-items: center
  gap: 6px
  // The slot itself is centered horizontally relative to the leftover
  // flex space (everything after the icons). `padding-left` gives a small
  // gutter from the left edge of the bar so the text doesn't crowd the
  // tab strip above.
  padding-left: 10px
  min-width: 0
  overflow: hidden

.moderacao-titulo-text
  color: white
  font-weight: bold
  font-size: 0.95rem
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.ajuda-btn
  color: rgba(255, 255, 255, 0.6)
  flex-shrink: 0
  &:hover
    color: rgba(255, 255, 255, 0.9)

.container
  display: flex
  flex-direction: column
  align-items: center
  width: 100%

.nav-container
  // Center the n-tabs strip and constrain it to the same widths the
  // page-level container uses, so the underline indicator doesn't run
  // edge-to-edge on a wide screen.
  width: 100%
  max-width: 720px
  margin: 0 auto

// Sementes crioulas / Denúncias nested navbar — matches Mercado's
// `.mercado-subtabs` look: trimmed per-tab horizontal padding so the
// underline indicator sits flush with the page rhythm, no extra bottom
// padding on the nav row.
.moderacao-subtabs
  width: 100%
  :deep(.n-tabs-nav)
    padding-bottom: 0
    justify-content: center
  :deep(.n-tabs-tab)
    padding-left: 6px
    padding-right: 6px
    font-size: 0.9rem

.lista
  display: flex
  flex-direction: column
  gap: 12px
  width: 100%
  max-width: 720px
  margin: 12px auto 0

.item-card
  background-color: rgba(255, 255, 255, 0.04)

.item-header
  display: flex
  justify-content: space-between
  align-items: flex-start
  gap: 12px
  margin-bottom: 8px

.header-tags
  display: flex
  flex-direction: column
  align-items: flex-end
  gap: 4px

.item-titulo
  font-weight: 600
  font-size: 0.95rem

.item-handle
  font-weight: normal
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.6)
  margin-left: 6px

.item-sub
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  margin-top: 4px
  display: flex
  align-items: center
  gap: 6px
  flex-wrap: wrap

.item-observacao
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  margin: 8px 0 12px
  line-height: 1.5

.item-revisor
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.65)
  margin-top: 6px
  line-height: 1.5

.documentos
  margin-top: 8px
  margin-bottom: 12px

.documentos-label
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

.documentos-grid
  display: grid
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr))
  gap: 8px

.documento-thumb
  position: relative
  background-color: rgba(255, 255, 255, 0.05)
  border-radius: 4px
  overflow: hidden
  height: 96px
  cursor: pointer
  display: flex
  align-items: center
  justify-content: center
  font-size: 2rem
  &:hover
    background-color: rgba(255, 255, 255, 0.08)
  img
    width: 100%
    height: 100%
    object-fit: cover

.documento-legenda
  position: absolute
  bottom: 0
  left: 0
  right: 0
  background-color: rgba(0, 0, 0, 0.5)
  color: white
  font-size: 0.65rem
  padding: 2px 4px
  text-align: center
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.acoes
  display: flex
  gap: 8px
  flex-wrap: wrap
  margin-top: 12px

.rejection
  font-size: 0.82rem
  color: rgba(255, 100, 100, 0.85)
  margin-top: 8px

// Spacer that pushes the last list item above the bottom bar so the bar
// never overlays content. Sized for `.bottom-action-bar` height (64px) +
// some breathing room. Mirrors Mercado's `.mercado-filler`.
.moderacao-filler
  height: 84px

// Ajuda modal (replaces the inline intro paragraph).
.ajuda-paragrafo
  font-size: 0.9rem
  line-height: 1.55
  color: rgba(255, 255, 255, 0.85)
  margin: 0 0 12px

.ajuda-lista
  margin: 0 0 12px
  padding-left: 22px
  font-size: 0.9rem
  line-height: 1.55
  color: rgba(255, 255, 255, 0.85)
  li
    margin-bottom: 10px

// ── Bottom action bar — same shape as Mercado's `.bottom-action-bar` ──────
.bottom-action-bar
  width: 100%
  background-color: rgb(24, 24, 28)
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  display: flex
  justify-content: space-evenly
  align-items: stretch
  height: 64px
  @media (min-width: $tablet)
    max-width: 45rem
    margin: 0 auto

// Bottom-bar button — same vertical icon-on-top / label-below stack
// Mercado uses, with the same 2px ::before top-line that fades to the
// primary green on the active state.
.bottom-action-btn
  position: relative
  flex: 1
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 3px
  background: none
  border: none
  cursor: pointer
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.72rem
  font-family: inherit
  padding: 0
  transition: background-color 0.15s, color 0.15s

  &::before
    content: ''
    position: absolute
    top: 0
    left: 0
    right: 0
    height: 2px
    background-color: transparent
    transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.06)
    color: #fff

  &:active
    background-color: rgba(255, 255, 255, 0.1)

  &.active
    color: #7fe7c4

    &::before
      background-color: #7fe7c4
</style>
