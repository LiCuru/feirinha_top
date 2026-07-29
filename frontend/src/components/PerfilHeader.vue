<template>
  <!--
    Identity header — avatar + nome + @slug with the bio underneath, laid out
    exactly like UserProfile's seller header so a person, a grupo's settings
    page and a grupo's public storefront all read as the same thing.

    `editavel` adds a pencil per field: nome/slug/bio edit INLINE (the pencil
    swaps the text for an input with Salvar/Cancelar), the avatar pencil opens
    a file picker. The component owns only the drafts — validation and the API
    calls stay with the parent via the `salvar` / `trocar-avatar` /
    `remover-avatar` events, because each host saves to a different endpoint.

    `comContatos` adds the contact block: WhatsApp numbers (clickable wa.me
    links), social profiles and ONE display address, each added through a modal
    with a público/privado toggle (turning público asks for confirmation, since
    it publishes the data on the public profile). All modals close on the
    mobile back button.
  -->
  <div class="ph-root">
    <div class="ph-header">
      <div
        class="ph-avatar-wrap"
        :class="{ 'ph-avatar-clicavel': editavel && !salvando }"
        @click="abrirSeletor"
      >
        <n-avatar v-if="avatarUrl" round :size="48" :src="avatarUrl" object-fit="cover" />
        <n-avatar v-else round :size="48">{{ iniciais }}</n-avatar>
        <template v-if="editavel">
          <input
            ref="arquivoInput"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            style="display: none;"
            @change="onArquivoEscolhido"
          />
          <span class="ph-badge ph-badge-trocar" title="Trocar imagem">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </span>
          <!-- @click.stop so opening the confirm doesn't also open the file picker. -->
          <n-popconfirm
            v-if="podeRemoverAvatar && avatarUrl"
            positive-text="Remover"
            negative-text="Cancelar"
            :positive-button-props="{ type: 'error' }"
            @positive-click="emit('remover-avatar')"
          >
            <template #trigger>
              <button class="ph-badge ph-badge-remover" type="button" title="Remover imagem" :disabled="salvando" @click.stop>
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" /></svg>
              </button>
            </template>
            Remover a imagem?
          </n-popconfirm>
        </template>
      </div>

      <div class="ph-textos">
        <!-- Nome -->
        <div v-if="editando !== 'nome'" class="ph-linha">
          <span class="ph-nome">{{ nome || '(sem nome)' }}</span>
          <button v-if="editavel" class="ph-editar" type="button" title="Editar nome" :disabled="salvando" @click="comecarEdicao('nome')">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </button>
        </div>
        <div v-else class="ph-editor">
          <n-input v-model:value="rascunho" size="small" maxlength="255" placeholder="Nome" :disabled="salvando" @keyup.enter="confirmarEdicao" />
          <n-button size="small" type="primary" :disabled="salvando" @click="confirmarEdicao">Salvar</n-button>
          <n-button size="small" quaternary :disabled="salvando" @click="cancelarEdicao">Cancelar</n-button>
        </div>

        <!-- @slug — hidden entirely on read-only headers without one. -->
        <div v-if="editando !== 'slug' && (slug || editavel)" class="ph-linha">
          <span v-if="slug" class="ph-slug">@{{ slug }}</span>
          <span v-else class="ph-slug ph-vazio">definir @</span>
          <button v-if="editavel" class="ph-editar" type="button" title="Editar @" :disabled="salvando" @click="comecarEdicao('slug')">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
          </button>
        </div>
        <template v-else-if="editando === 'slug'">
          <div class="ph-editor">
            <n-input v-model:value="rascunho" size="small" maxlength="100" placeholder="meu-slug" :disabled="salvando" @keyup.enter="confirmarEdicao">
              <template #prefix>@</template>
            </n-input>
            <n-button size="small" type="primary" :disabled="salvando" @click="confirmarEdicao">Salvar</n-button>
            <n-button size="small" quaternary :disabled="salvando" @click="cancelarEdicao">Cancelar</n-button>
          </div>
          <div v-if="slugHint" class="ph-hint">{{ slugHint }}</div>
        </template>
      </div>
    </div>

    <!-- Bio -->
    <div v-if="editando !== 'bio'" class="ph-bio-linha">
      <p v-if="bio" class="ph-bio">{{ bio }}</p>
      <p v-else-if="editavel" class="ph-bio ph-vazio">Adicionar descrição…</p>
      <button v-if="editavel" class="ph-editar" type="button" title="Editar descrição" :disabled="salvando" @click="comecarEdicao('bio')">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" /></svg>
      </button>
    </div>
    <div v-else class="ph-editor ph-editor-bio">
      <n-input v-model:value="rascunho" type="textarea" :autosize="{ minRows: 2, maxRows: 8 }" maxlength="2000" placeholder="Descrição" :disabled="salvando" />
      <div class="ph-editor-acoes">
        <n-button size="small" type="primary" :disabled="salvando" @click="confirmarEdicao">Salvar</n-button>
        <n-button size="small" quaternary :disabled="salvando" @click="cancelarEdicao">Cancelar</n-button>
      </div>
    </div>

    <!-- ══════════ Contatos (WhatsApp · redes sociais · endereço) ══════════ -->
    <template v-if="comContatos">
      <div v-if="whatsapps.length || redesSociais.length || enderecosVisiveis.length" class="ph-contatos">
        <!-- WhatsApp — each number opens a wa.me conversation. -->
        <a
          v-for="w in whatsapps"
          :key="'w-' + w.id"
          class="ph-contato ph-contato-link"
          :href="linkWhatsapp(w.numero)"
          target="_blank"
          rel="noopener"
        >
          <span class="ph-contato-icone"><svg viewBox="0 0 24 24" fill="currentColor"><path :d="WHATSAPP_PATH" /></svg></span>
          <span class="ph-contato-texto">{{ formatarTelefone(w.numero) }}</span>
          <n-tag v-if="editavel && contatosPublicaveis" size="tiny" :bordered="false" :type="w.publico ? 'success' : 'default'">
            {{ w.publico ? 'público' : 'privado' }}
          </n-tag>
          <button v-if="editavel" class="ph-editar" type="button" title="Remover" :disabled="salvando" @click.prevent.stop="emit('remover-whatsapp', w.id)">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" /></svg>
          </button>
        </a>

        <!-- Redes sociais — linked when the text looks like a URL. -->
        <component
          :is="linkSocial(s.perfil) ? 'a' : 'div'"
          v-for="s in redesSociais"
          :key="'s-' + s.id"
          class="ph-contato"
          :class="{ 'ph-contato-link': !!linkSocial(s.perfil) }"
          :href="linkSocial(s.perfil) ?? undefined"
          :target="linkSocial(s.perfil) ? '_blank' : undefined"
          rel="noopener"
        >
          <span class="ph-contato-icone"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z" /></svg></span>
          <span class="ph-contato-texto">{{ s.perfil }}</span>
          <n-tag v-if="editavel && contatosPublicaveis" size="tiny" :bordered="false" :type="s.publico ? 'success' : 'default'">
            {{ s.publico ? 'público' : 'privado' }}
          </n-tag>
          <button v-if="editavel" class="ph-editar" type="button" title="Remover" :disabled="salvando" @click.prevent.stop="emit('remover-social', s.id)">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" /></svg>
          </button>
        </component>

        <!--
          Endereços — read-only shows only the chosen display address; editable
          lists them all, with the pin picking which one the header shows.
        -->
        <div v-for="e in enderecosVisiveis" :key="'e-' + e.id" class="ph-contato">
          <span class="ph-contato-icone"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z" /></svg></span>
          <span class="ph-contato-texto">{{ e.texto }}</span>
          <n-tag v-if="editavel && contatosPublicaveis" size="tiny" :bordered="false" :type="e.publico ? 'success' : 'default'">
            {{ e.publico ? 'público' : 'privado' }}
          </n-tag>
          <button
            v-if="editavel && contatosPublicaveis"
            class="ph-editar ph-estrela"
            :class="{ ativa: e.principal }"
            type="button"
            :title="e.principal ? 'Exibido no perfil' : 'Exibir este endereço no perfil'"
            :disabled="salvando || e.principal"
            @click="emit('endereco-principal', e.id)"
          >
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,17.27L18.18,21L16.54,13.97L22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27Z" /></svg>
          </button>
          <button v-if="editavel" class="ph-editar" type="button" title="Remover" :disabled="salvando" @click="emit('remover-endereco', e.id)">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" /></svg>
          </button>
        </div>
      </div>

      <!-- Add buttons — same chrome as the bottom action bar. -->
      <div v-if="editavel" class="ph-contato-botoes">
        <button class="ph-add-btn" type="button" :disabled="salvando" @click="abrirModal('whatsapp')">
          + <svg viewBox="0 0 24 24" fill="currentColor"><path :d="WHATSAPP_PATH" /></svg>
        </button>
        <button class="ph-add-btn" type="button" :disabled="salvando" @click="abrirModal('social')">+ rede social</button>
        <button class="ph-add-btn" type="button" :disabled="salvando" @click="abrirModal('endereco')">+ Endereço</button>
      </div>
    </template>

    <!-- ══════════ Modais de adição ══════════ -->
    <n-modal v-model:show="showModalWhatsapp" preset="card" title="Adicionar WhatsApp" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="ph-modal-form">
        <n-input v-model:value="wForm.numero" placeholder="Ex: (11) 91234-5678" maxlength="20" :disabled="salvando" @keyup.enter="submeterWhatsapp" />
        <div v-if="contatosPublicaveis" class="ph-toggle-linha">
          <n-switch :value="wForm.publico" :disabled="salvando" @update:value="(v: boolean) => onTogglePublico('whatsapp', v)">
            <template #checked>Público</template>
            <template #unchecked>Privado</template>
          </n-switch>
          <span class="ph-hint">{{ wForm.publico ? 'Visível no perfil público' : 'Dado privado' }}</span>
        </div>
        <div class="ph-editor-acoes">
          <n-button size="small" quaternary :disabled="salvando" @click="showModalWhatsapp = false">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando || !whatsappValido" @click="submeterWhatsapp">Adicionar</n-button>
        </div>
      </div>
    </n-modal>

    <n-modal v-model:show="showModalSocial" preset="card" title="Adicionar rede social" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="ph-modal-form">
        <n-input v-model:value="sForm.perfil" placeholder="URL ou @usuario" maxlength="255" :disabled="salvando" @keyup.enter="submeterSocial" />
        <div v-if="contatosPublicaveis" class="ph-toggle-linha">
          <n-switch :value="sForm.publico" :disabled="salvando" @update:value="(v: boolean) => onTogglePublico('social', v)">
            <template #checked>Público</template>
            <template #unchecked>Privado</template>
          </n-switch>
          <span class="ph-hint">{{ sForm.publico ? 'Visível no perfil público' : 'Dado privado' }}</span>
        </div>
        <div class="ph-editor-acoes">
          <n-button size="small" quaternary :disabled="salvando" @click="showModalSocial = false">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando || !sForm.perfil.trim()" @click="submeterSocial">Adicionar</n-button>
        </div>
      </div>
    </n-modal>

    <n-modal v-model:show="showModalEndereco" preset="card" title="Adicionar endereço" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="ph-modal-form">
        <n-input v-model:value="eForm.cep" placeholder="CEP (apenas números)" maxlength="9" :disabled="salvando || buscandoCep" @blur="onCepBlur" />
        <div v-if="eForm.preview" class="ph-hint">{{ eForm.preview }}</div>
        <n-input v-model:value="eForm.complemento" placeholder="Complemento (opcional)" maxlength="255" :disabled="salvando" />
        <n-input v-model:value="eForm.nome" placeholder="Apelido do endereço (opcional)" maxlength="255" :disabled="salvando" />
        <n-input v-model:value="eForm.horario" placeholder="Dias e horários — ex: Sáb, 6h às 12h (opcional)" maxlength="255" :disabled="salvando" />
        <div v-if="contatosPublicaveis" class="ph-toggle-linha">
          <n-switch :value="eForm.publico" :disabled="salvando" @update:value="(v: boolean) => onTogglePublico('endereco', v)">
            <template #checked>Público</template>
            <template #unchecked>Privado</template>
          </n-switch>
          <span class="ph-hint">{{ eForm.publico ? 'Visível no perfil público' : 'Dado privado' }}</span>
        </div>
        <div class="ph-editor-acoes">
          <n-button size="small" quaternary :disabled="salvando" @click="showModalEndereco = false">Cancelar</n-button>
          <n-button size="small" type="primary" :disabled="salvando || buscandoCep || !eForm.preview" @click="submeterEndereco">Adicionar</n-button>
        </div>
      </div>
    </n-modal>

    <!--
      Turning a contact público publishes it — confirm before the switch takes.
      Cancel/close leaves the toggle on Privado (the switch only flips on
      positive-click, never optimistically).
    -->
    <n-modal
      v-model:show="confirmPublicoOpen"
      preset="dialog"
      type="warning"
      title="Tornar público?"
      content="Este dado ficará visível para qualquer pessoa que abrir o perfil público. Confirmar?"
      positive-text="Tornar público"
      negative-text="Cancelar"
      @positive-click="confirmarPublico"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'

type Campo = 'nome' | 'slug' | 'bio'
type TipoContato = 'whatsapp' | 'social' | 'endereco'

interface ContatoWhatsapp { id: string; numero: string; publico: boolean }
interface ContatoSocial { id: string; perfil: string; publico: boolean }
interface ContatoEndereco { id: string; texto: string; publico: boolean; principal: boolean }

// Official WhatsApp glyph (same path AtualizarPerfil's heading used).
const WHATSAPP_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z'

const props = withDefaults(defineProps<{
  avatarUrl?: string | null
  nome?: string | null
  slug?: string | null
  bio?: string | null
  editavel?: boolean
  /** True while the parent is persisting any field — disables the pencils. */
  salvando?: boolean
  podeRemoverAvatar?: boolean
  /** Shown under the slug editor (format rules differ per host). */
  slugHint?: string | null
  /** Enables the contact block (WhatsApp / redes sociais / endereço). */
  comContatos?: boolean
  /**
   * Whether this host's contacts carry a público/privado flag and a "display
   * this one" address.
   *
   * True for a grupo, whose contact surfaces are published. False for a
   * person's own profile: the API shares the request schemas, so `publico` is
   * accepted there and then IGNORED, and there is no
   * `/auth/profile/enderecos/:id/principal` route at all. Rendering those
   * controls anyway would give a privacy switch that silently does nothing and
   * a star that 404s.
   */
  contatosPublicaveis?: boolean
  whatsapps?: ContatoWhatsapp[]
  redesSociais?: ContatoSocial[]
  enderecos?: ContatoEndereco[]
  /** CEP → formatted preview (or null on miss); the parent owns the endpoint. */
  buscarCep?: ((cep: string) => Promise<string | null>) | null
}>(), {
  avatarUrl: null,
  nome: null,
  slug: null,
  bio: null,
  editavel: false,
  salvando: false,
  podeRemoverAvatar: false,
  slugHint: null,
  comContatos: false,
  contatosPublicaveis: true,
  whatsapps: () => [],
  redesSociais: () => [],
  enderecos: () => [],
  buscarCep: null,
})

const emit = defineEmits<{
  (e: 'salvar', payload: { campo: Campo; valor: string }): void
  (e: 'trocar-avatar', file: File): void
  (e: 'remover-avatar'): void
  (e: 'adicionar-whatsapp', payload: { numero: string; publico: boolean }): void
  (e: 'remover-whatsapp', id: string): void
  (e: 'adicionar-social', payload: { perfil: string; publico: boolean }): void
  (e: 'remover-social', id: string): void
  (e: 'adicionar-endereco', payload: { cep: string; complemento: string; nome: string; horario: string; publico: boolean }): void
  (e: 'remover-endereco', id: string): void
  (e: 'endereco-principal', id: string): void
}>()

const arquivoInput = ref<HTMLInputElement | null>(null)
const editando = ref<Campo | null>(null)
const rascunho = ref('')

const iniciais = computed(() => {
  const n = props.nome ?? props.slug ?? ''
  if (!n) return '?'
  const parts = n.trim().split(/\s+/).filter(Boolean)
  const primeira = parts[0]?.[0] ?? ''
  const ultima = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return (primeira + ultima).toUpperCase() || '?'
})

function comecarEdicao(campo: Campo) {
  rascunho.value = campo === 'nome' ? (props.nome ?? '') : campo === 'slug' ? (props.slug ?? '') : (props.bio ?? '')
  editando.value = campo
}
function cancelarEdicao() { editando.value = null }
function confirmarEdicao() {
  if (!editando.value) return
  emit('salvar', { campo: editando.value, valor: rascunho.value })
  // Close optimistically: the header renders the PROPS, so a successful save
  // shows the new value and a failed one falls back to the old — either way
  // there is no stale draft to reconcile.
  editando.value = null
}

function abrirSeletor() {
  if (props.editavel && !props.salvando) arquivoInput.value?.click()
}
function onArquivoEscolhido(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) emit('trocar-avatar', file)
  // Reset so picking the same file again still fires change.
  input.value = ''
}

// ── Contatos ────────────────────────────────────────────────────────────────
/** Read-only headers show only the address chosen for display. */
const enderecosVisiveis = computed(() =>
  props.editavel ? props.enderecos : props.enderecos.filter((e) => e.principal),
)

function formatarTelefone(digits: string): string {
  const d = (digits ?? '').replace(/\D/g, '')
  if (d.length === 13) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`
  if (d.length === 12) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return digits
}
/** wa.me needs the country code — local BR numbers (10-11 digits) get 55. */
function linkWhatsapp(numero: string): string {
  const d = (numero ?? '').replace(/\D/g, '')
  return `https://wa.me/${d.length <= 11 ? '55' + d : d}`
}
/** Social entries that look like URLs become links; handles stay plain text. */
function linkSocial(perfil: string): string | null {
  const t = (perfil ?? '').trim()
  if (/^https?:\/\//i.test(t)) return t
  if (/^[\w.-]+\.[a-z]{2,}([/?#].*)?$/i.test(t)) return `https://${t}`
  return null
}

// Modal state — one boolean per modal so each closes on the mobile back button
// (useBackButtonClose keeps a stack: the confirm closes before the add modal).
const showModalWhatsapp = ref(false)
const showModalSocial = ref(false)
const showModalEndereco = ref(false)
useBackButtonClose(showModalWhatsapp)
useBackButtonClose(showModalSocial)
useBackButtonClose(showModalEndereco)

const wForm = ref({ numero: '', publico: false })
const sForm = ref({ perfil: '', publico: false })
const eForm = ref({ cep: '', complemento: '', nome: '', horario: '', publico: false, preview: null as string | null })
const buscandoCep = ref(false)

function abrirModal(tipo: TipoContato) {
  if (tipo === 'whatsapp') { wForm.value = { numero: '', publico: false }; showModalWhatsapp.value = true }
  else if (tipo === 'social') { sForm.value = { perfil: '', publico: false }; showModalSocial.value = true }
  else { eForm.value = { cep: '', complemento: '', nome: '', horario: '', publico: false, preview: null }; showModalEndereco.value = true }
}

// Público confirmation — the switch flips only on positive-click.
const confirmandoPublico = ref<TipoContato | null>(null)
const confirmPublicoOpen = computed<boolean>({
  get: () => confirmandoPublico.value !== null,
  set: (v) => { if (!v) confirmandoPublico.value = null },
})
useBackButtonClose(confirmPublicoOpen)

function onTogglePublico(tipo: TipoContato, valor: boolean) {
  if (!valor) {
    if (tipo === 'whatsapp') wForm.value.publico = false
    else if (tipo === 'social') sForm.value.publico = false
    else eForm.value.publico = false
    return
  }
  confirmandoPublico.value = tipo
}
function confirmarPublico() {
  const tipo = confirmandoPublico.value
  confirmandoPublico.value = null
  if (tipo === 'whatsapp') wForm.value.publico = true
  else if (tipo === 'social') sForm.value.publico = true
  else if (tipo === 'endereco') eForm.value.publico = true
}

const whatsappValido = computed(() => {
  const d = wForm.value.numero.replace(/\D/g, '')
  return d.length >= 10 && d.length <= 13
})

async function onCepBlur() {
  const digits = eForm.value.cep.replace(/\D/g, '')
  if (digits.length !== 8 || !props.buscarCep) { eForm.value.preview = null; return }
  buscandoCep.value = true
  try {
    eForm.value.preview = await props.buscarCep(digits)
  } finally {
    buscandoCep.value = false
  }
}

// Submits close optimistically (same contract as the field edits): the parent
// persists, toasts, and refreshes the arrays this component renders.
function submeterWhatsapp() {
  if (!whatsappValido.value) return
  emit('adicionar-whatsapp', { numero: wForm.value.numero.trim(), publico: wForm.value.publico })
  showModalWhatsapp.value = false
}
function submeterSocial() {
  const perfil = sForm.value.perfil.trim()
  if (!perfil) return
  emit('adicionar-social', { perfil, publico: sForm.value.publico })
  showModalSocial.value = false
}
function submeterEndereco() {
  if (!eForm.value.preview) return
  emit('adicionar-endereco', {
    cep: eForm.value.cep.replace(/\D/g, ''),
    complemento: eForm.value.complemento.trim(),
    nome: eForm.value.nome.trim(),
    horario: eForm.value.horario.trim(),
    publico: eForm.value.publico,
  })
  showModalEndereco.value = false
}
</script>

<style scoped lang="sass">
// Sizes and colours mirror UserProfile's .seller-header / .seller-nome /
// .seller-handle / .seller-bio, so the three hosts and the public profile
// stay visually interchangeable.
.ph-root
  width: 100%
  max-width: 600px
  margin: 0 auto
  padding: 0 16px
  box-sizing: border-box

.ph-header
  display: flex
  align-items: center
  gap: 14px
  padding: 8px 4px 0

.ph-avatar-wrap
  position: relative
  flex: none

.ph-avatar-clicavel
  cursor: pointer

.ph-badge
  position: absolute
  display: flex
  align-items: center
  justify-content: center
  width: 20px
  height: 20px
  border-radius: 50%
  background-color: rgb(24, 24, 28)
  border: 1px solid rgba(255, 255, 255, 0.25)
  color: rgba(255, 255, 255, 0.8)
  padding: 0
  cursor: pointer

  svg
    width: 12px
    height: 12px

.ph-badge-trocar
  bottom: -2px
  right: -2px

.ph-badge-remover
  top: -2px
  right: -2px

  &:hover
    color: #e88080

.ph-textos
  display: flex
  flex-direction: column
  min-width: 0
  flex: 1

.ph-linha
  display: flex
  align-items: center
  gap: 6px
  min-width: 0

.ph-nome
  font-size: 1.1rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.82)
  overflow-wrap: anywhere

.ph-slug
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.5)
  margin-top: 2px
  overflow-wrap: anywhere

.ph-vazio
  font-style: italic
  color: rgba(255, 255, 255, 0.35)

.ph-editar
  background: none
  border: none
  padding: 2px
  display: flex
  align-items: center
  color: rgba(255, 255, 255, 0.45)
  cursor: pointer

  svg
    width: 14px
    height: 14px

  &:hover
    color: #fff

  &:disabled
    opacity: 0.4
    cursor: default

.ph-editor
  display: flex
  align-items: center
  gap: 6px
  margin: 2px 0

.ph-editor-bio
  flex-direction: column
  align-items: stretch
  padding: 4px 4px 0

.ph-editor-acoes
  display: flex
  justify-content: flex-end
  gap: 8px

.ph-hint
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.5)
  margin-bottom: 4px

.ph-bio-linha
  display: flex
  align-items: flex-start
  gap: 6px
  padding: 0 4px

.ph-bio
  flex: 1
  min-width: 0
  margin: 4px 0 0
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.9rem
  line-height: 1.4
  white-space: pre-wrap  // preserve the line breaks the author typed
  overflow-wrap: anywhere

// ── Contatos ────────────────────────────────────────────────────────────────
.ph-contatos
  display: flex
  flex-direction: column
  gap: 6px
  margin-top: 10px
  padding: 0 4px

.ph-contato
  display: flex
  align-items: center
  gap: 8px
  min-width: 0
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  text-decoration: none

.ph-contato-link
  cursor: pointer

  &:hover .ph-contato-texto
    color: #fff
    text-decoration: underline

.ph-contato-icone
  display: flex
  flex: none
  color: rgba(255, 255, 255, 0.55)

  svg
    width: 16px
    height: 16px

.ph-contato-texto
  min-width: 0
  overflow-wrap: anywhere

// Pin/star that picks the header's display address — active matches the
// bottom bar's green accent.
.ph-estrela.ativa
  color: #7fe7c4
  opacity: 1

// "+ whatsapp / + rede social / + Endereço" — same chrome as the
// bottom-action-bar buttons (AtualizarGrupo): dark band, hairline border,
// muted-white text that lights up on hover.
.ph-contato-botoes
  display: flex
  flex-wrap: wrap
  gap: 8px
  margin-top: 10px
  padding: 0 4px

.ph-add-btn
  display: inline-flex
  align-items: center
  gap: 6px
  padding: 6px 12px
  border-radius: 8px
  background-color: rgb(24, 24, 28)
  border: 1px solid rgba(255, 255, 255, 0.1)
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.8rem
  font-family: inherit
  cursor: pointer
  transition: background-color 0.15s, color 0.15s

  svg
    width: 16px
    height: 16px

  &:hover
    background-color: rgba(255, 255, 255, 0.06)
    color: #fff

  &:active
    background-color: rgba(255, 255, 255, 0.1)

  &:disabled
    opacity: 0.5
    cursor: default

.ph-modal-form
  display: flex
  flex-direction: column
  gap: 12px

.ph-toggle-linha
  display: flex
  align-items: center
  gap: 10px
</style>
