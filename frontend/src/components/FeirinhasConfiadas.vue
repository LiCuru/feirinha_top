<template>
  <!--
    Federação (D116, 2026-12-05) — aba "Feirinhas" do /moderacao.

    A lista de confiança: outras instalações da Feirinha cujos anúncios
    aparecem no Mercado daqui. Esta feirinha BUSCA o catálogo público de cada
    uma a cada meia hora; ninguém de fora envia nada para cá. A venda nunca
    acontece aqui: o toque no anúncio leva à feirinha de origem.

    Cortar = fica na lista, deixa de ser buscada, nada dela aparece.
    Tirar  = sai da lista e os anúncios copiados são apagados.
  -->
  <div class="feirinhas">
    <n-spin v-if="loading" />
    <template v-else>
      <n-alert v-if="ligada" type="info" :show-icon="false" data-test="federacao-ligada">
        <strong>Federação ligada.</strong> Os anúncios das feirinhas desta lista
        aparecem no Mercado daqui, na mesma ordem dos de casa. Pedido, Pix e
        comprovante ficam na feirinha de quem vende.
      </n-alert>
      <n-alert v-else type="warning" :show-icon="false" data-test="federacao-desligada">
        <strong>Federação desligada neste servidor.</strong> A lista pode ser
        montada, mas nada é buscado nem mostrado enquanto o servidor não tiver
        FEDERACAO=true.
      </n-alert>

      <n-card size="small" title="Adicionar uma feirinha">
        <p class="sub">
          Inclua só quem você conhece: um anúncio de lá aparece aqui com a cara
          da sua feirinha. O endereço é o do site (o que a pessoa digita para
          abrir), sem nada depois da barra.
        </p>
        <div class="campos">
          <n-input v-model:value="nome" placeholder="Nome que aparece no cartão (ex.: Feirinha do Norte)" maxlength="80" :disabled="salvando" data-test="feirinha-nome" />
          <n-input v-model:value="urlSite" placeholder="https://feirinha.exemplo.org" :input-props="{ autocomplete: 'off', autocapitalize: 'off', spellcheck: false }" :disabled="salvando" data-test="feirinha-url" />
          <n-input v-model:value="urlCatalogo" placeholder="Endereço do catálogo (só se for diferente do padrão)" :input-props="{ autocomplete: 'off', autocapitalize: 'off', spellcheck: false }" :disabled="salvando" data-test="feirinha-catalogo" />
          <div class="linha">
            <span class="sub">Teto de anúncios</span>
            <n-input-number v-model:value="teto" :min="1" :max="2000" :disabled="salvando" style="width: 130px" data-test="feirinha-teto" />
            <n-button type="info" ghost size="small" :loading="salvando" :disabled="!nome.trim() || !urlSite.trim()" data-test="feirinha-salvar" @click="adicionar">Adicionar</n-button>
          </div>
        </div>
        <p class="sub">
          Sem o endereço do catálogo, vale o padrão: o do site seguido de
          <code>/federacao/catalogo</code>. O teto limita quantos anúncios dela
          entram aqui.
        </p>
      </n-card>

      <div class="lista-titulo">Feirinhas na lista ({{ feirinhas.length }})</div>
      <n-empty v-if="feirinhas.length === 0" description="Nenhuma feirinha na lista" />
      <div v-else class="lista">
        <n-card v-for="f in feirinhas" :key="f.id" size="small" :class="{ cortada: !f.ativa }" data-test="feirinha-item">
          <div class="item-nome">{{ f.nome }}</div>
          <div class="sub endereco">{{ f.url_site }}</div>
          <div class="sub" data-test="feirinha-estado">{{ estado(f) }}</div>
          <div v-if="f.ultimo_erro" class="erro" data-test="feirinha-erro">Última tentativa falhou: {{ f.ultimo_erro }}</div>
          <div v-if="!f.ativa && f.cortada_motivo" class="sub">Motivo do corte: {{ f.cortada_motivo }}</div>

          <div class="linha acoes">
            <span class="sub">Teto</span>
            <n-input-number v-model:value="tetos[f.id]" :min="1" :max="2000" size="small" style="width: 110px" />
            <n-button type="info" ghost size="small" :disabled="tetos[f.id] === f.teto_anuncios || tetos[f.id] == null" :loading="ocupada === `teto:${f.id}`" data-test="feirinha-teto-salvar" @click="salvarTeto(f)">Salvar</n-button>
          </div>
          <div class="linha acoes">
            <n-button type="info" ghost size="small" v-if="f.ativa" :loading="ocupada === `buscar:${f.id}`" :disabled="!ligada" data-test="feirinha-buscar" @click="buscar(f)">Buscar agora</n-button>
            <n-button type="error" ghost size="small" v-if="f.ativa" data-test="feirinha-cortar" @click="abrirCorte(f)">Cortar</n-button>
            <n-button type="info" ghost size="small" v-else :loading="ocupada === `religar:${f.id}`" data-test="feirinha-religar" @click="religar(f)">Religar</n-button>
            <n-popconfirm positive-text="Tirar da lista" :positive-button-props="{ type: 'error', ghost: true }" :negative-button-props="{ type: 'info', ghost: true }" negative-text="Voltar" @positive-click="remover(f)">
              <template #trigger>
                <n-button type="error" ghost size="small" :loading="ocupada === `remover:${f.id}`" data-test="feirinha-remover">Tirar da lista</n-button>
              </template>
              Os anúncios copiados desta feirinha são apagados daqui. Para só
              parar de mostrar, use "Cortar".
            </n-popconfirm>
          </div>

          <!-- Anúncios desta feirinha que a moderação escondeu (pelo cartão,
               no Mercado). Aqui é onde se mostra de novo. -->
          <template v-if="f.anuncios_ocultos > 0 || ocultos[f.id]">
            <n-button text size="small" type="info" class="acoes" :loading="ocupada === `ocultos:${f.id}`" data-test="feirinha-ver-ocultos" @click="verOcultos(f)">
              {{ ocultos[f.id] ? 'Fechar os escondidos' : `Ver os ${f.anuncios_ocultos} escondido(s)` }}
            </n-button>
            <div v-if="ocultos[f.id]" class="ocultos">
              <n-empty v-if="ocultos[f.id]!.length === 0" size="small" description="Nenhum anúncio escondido" />
              <div v-for="o in ocultos[f.id]" :key="o.id" class="oculto" data-test="feirinha-oculto">
                <div class="item-texto">
                  <div class="item-nome">{{ o.titulo }}</div>
                  <div class="sub">{{ o.vendedor_nome }} · escondido em {{ quando(o.oculto_em) }}</div>
                  <div v-if="o.oculto_motivo" class="sub">Motivo: {{ o.oculto_motivo }}</div>
                </div>
                <n-button type="info" ghost size="small" :loading="ocupada === `mostrar:${o.id}`" data-test="feirinha-mostrar" @click="mostrar(f, o.id)">Mostrar de novo</n-button>
              </div>
            </div>
          </template>
        </n-card>
      </div>
    </template>

    <n-modal v-model:show="corteAberto" preset="card" title="Cortar esta feirinha" style="max-width: 460px" :mask-closable="!cortando">
      <p class="sub">
        Os anúncios de <strong>{{ corteAlvo?.nome }}</strong> somem do Mercado
        daqui na hora e ela deixa de ser buscada. Ela continua na lista, e você
        pode religar depois.
      </p>
      <n-input v-model:value="corteMotivo" type="textarea" placeholder="Por que está cortando (fica registrado)" maxlength="300" show-count :autosize="{ minRows: 2, maxRows: 5 }" data-test="corte-motivo" />
      <template #footer>
        <div class="linha fim">
          <n-button type="info" ghost size="small" :disabled="cortando" @click="corteAberto = false">Voltar</n-button>
          <n-button type="error" ghost size="small" :loading="cortando" :disabled="corteMotivo.trim().length < 3" data-test="corte-confirmar" @click="cortar">Cortar</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'

interface Feirinha {
  id: string
  nome: string
  url_site: string
  url_catalogo: string
  teto_anuncios: number
  ativa: boolean
  cortada_motivo: string | null
  ultima_busca_em: string | null
  ultimo_sucesso_em: string | null
  ultimo_erro: string | null
  ultima_contagem: number | null
  anuncios_no_ar: number
  anuncios_ocultos: number
  no_ar: boolean
}

const message = useMessage()
const loading = ref(true)
const ligada = ref(false)
const feirinhas = ref<Feirinha[]>([])
const tetos = ref<Record<string, number | null>>({})
const nome = ref('')
const urlSite = ref('')
const urlCatalogo = ref('')
const teto = ref<number | null>(200)
const salvando = ref(false)
const ocupada = ref<string | null>(null)
const corteAberto = ref(false)
// Voltar do celular fecha o modal de corte em vez de sair da Moderação.
useBackButtonClose(corteAberto)
const corteAlvo = ref<Feirinha | null>(null)
const corteMotivo = ref('')
const cortando = ref(false)
interface Oculto { id: string; titulo: string; vendedor_nome: string; oculto_em: string | null; oculto_motivo: string | null }
/** Escondidos de cada feirinha; a chave só existe enquanto a lista está aberta. */
const ocultos = ref<Record<string, Oculto[] | undefined>>({})

function quando(iso: string | null): string {
  if (!iso) return 'nunca'
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** Uma linha em palavras simples: o que está acontecendo com esta feirinha agora. */
function estado(f: Feirinha): string {
  if (!f.ativa) return 'Cortada: não é buscada e nada dela aparece'
  if (!f.ultima_busca_em) return 'Ainda não foi buscada'
  if (!f.no_ar) return `Fora do ar aqui: a última busca boa foi ${quando(f.ultimo_sucesso_em)}`
  const n = f.anuncios_no_ar
  const ocultos = f.anuncios_ocultos > 0 ? ` · ${f.anuncios_ocultos} escondido(s) por você` : ''
  return `${n} ${n === 1 ? 'anúncio' : 'anúncios'} no ar · buscada em ${quando(f.ultimo_sucesso_em)}${ocultos}`
}

async function carregar(silencioso = false) {
  if (!silencioso) loading.value = true
  try {
    const r = await api.get('/auth/moderacao/feirinhas')
    if (r.ok) {
      const d = await r.json()
      ligada.value = d?.federacao === true
      feirinhas.value = Array.isArray(d?.feirinhas) ? d.feirinhas : []
      tetos.value = Object.fromEntries(feirinhas.value.map((f) => [f.id, f.teto_anuncios]))
    } else message.error('Falha ao carregar a lista de feirinhas')
  } catch { message.error('Erro de conexão') }
  finally { loading.value = false }
}

/** Uma chamada com o mesmo tratamento de erro; devolve o corpo, ou null se falhou. */
async function chamar(chave: string, fazer: () => Promise<Response>, falha: string): Promise<any | null> {
  ocupada.value = chave
  try {
    const r = await fazer()
    const body = r.status === 204 ? {} : await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? body?.details?.[0] ?? falha); return null }
    return body
  } catch { message.error('Erro de conexão'); return null }
  finally { ocupada.value = null }
}

async function adicionar() {
  if (salvando.value) return
  salvando.value = true
  try {
    const corpo: Record<string, unknown> = { nome: nome.value.trim(), url_site: urlSite.value.trim(), teto_anuncios: teto.value ?? 200 }
    if (urlCatalogo.value.trim()) corpo.url_catalogo = urlCatalogo.value.trim()
    const r = await api.post('/auth/moderacao/feirinhas', corpo)
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? body?.details?.[0] ?? 'Não foi possível adicionar'); return }
    message.success('Feirinha adicionada. Toque em "Buscar agora" para trazer os anúncios.')
    nome.value = ''; urlSite.value = ''; urlCatalogo.value = ''; teto.value = 200
    await carregar(true)
  } catch { message.error('Erro de conexão') }
  finally { salvando.value = false }
}

async function salvarTeto(f: Feirinha) {
  const ok = await chamar(`teto:${f.id}`, () => api.patch(`/auth/moderacao/feirinhas/${f.id}`, { teto_anuncios: tetos.value[f.id] }), 'Não foi possível salvar o teto')
  if (ok) { message.success('Teto salvo; vale a partir da próxima busca'); await carregar(true) }
}

async function buscar(f: Feirinha) {
  const r = await chamar(`buscar:${f.id}`, () => api.post(`/auth/moderacao/feirinhas/${f.id}/buscar`, {}), 'Não foi possível buscar')
  if (!r) return
  if (r.ok) {
    const extras = [r.descartados ? `${r.descartados} fora do formato` : '', r.alem_do_teto ? `${r.alem_do_teto} além do teto` : ''].filter(Boolean).join(', ')
    message.success(`${r.anuncios} ${r.anuncios === 1 ? 'anúncio trazido' : 'anúncios trazidos'}${extras ? ` (${extras})` : ''}`)
  } else message.error(r.erro ?? 'A busca falhou')
  await carregar(true)
}

function abrirCorte(f: Feirinha) { corteAlvo.value = f; corteMotivo.value = ''; corteAberto.value = true }
async function cortar() {
  if (!corteAlvo.value || cortando.value) return
  cortando.value = true
  const ok = await chamar(`cortar:${corteAlvo.value.id}`, () => api.post(`/auth/moderacao/feirinhas/${corteAlvo.value!.id}/cortar`, { motivo: corteMotivo.value.trim() }), 'Não foi possível cortar')
  cortando.value = false
  if (ok) { corteAberto.value = false; message.success('Feirinha cortada'); await carregar(true) }
}

async function religar(f: Feirinha) {
  const ok = await chamar(`religar:${f.id}`, () => api.post(`/auth/moderacao/feirinhas/${f.id}/religar`, {}), 'Não foi possível religar')
  if (ok) { message.success('Feirinha religada; os anúncios voltam na próxima busca'); await carregar(true) }
}

async function remover(f: Feirinha) {
  const ok = await chamar(`remover:${f.id}`, () => api.delete(`/auth/moderacao/feirinhas/${f.id}`), 'Não foi possível tirar da lista')
  if (ok) { message.success('Feirinha tirada da lista'); await carregar(true) }
}

async function verOcultos(f: Feirinha) {
  if (ocultos.value[f.id]) { ocultos.value = { ...ocultos.value, [f.id]: undefined }; return }
  const r = await chamar(`ocultos:${f.id}`, () => api.get(`/auth/moderacao/feirinhas/${f.id}/ocultos`), 'Não foi possível carregar os escondidos')
  if (r) ocultos.value = { ...ocultos.value, [f.id]: Array.isArray(r) ? r : [] }
}

async function mostrar(f: Feirinha, anuncioId: string) {
  const ok = await chamar(`mostrar:${anuncioId}`, () => api.post(`/auth/moderacao/anuncios-de-fora/${anuncioId}/mostrar`, {}), 'Não foi possível mostrar de novo')
  if (!ok) return
  message.success('O anúncio volta ao Mercado')
  ocultos.value = { ...ocultos.value, [f.id]: (ocultos.value[f.id] ?? []).filter((o) => o.id !== anuncioId) }
  await carregar(true)
}

onMounted(() => carregar())
</script>

<style scoped lang="sass">
.feirinhas
  display: flex
  flex-direction: column
  gap: 10px
  width: 100%

.campos
  display: flex
  flex-direction: column
  gap: 8px

.linha
  display: flex
  gap: 8px
  align-items: center
  flex-wrap: wrap

.acoes
  margin-top: 8px

.fim
  justify-content: flex-end

.sub
  font-size: 0.82rem
  opacity: 0.75
  margin: 4px 0

.endereco
  overflow-wrap: anywhere

.erro
  font-size: 0.82rem
  color: #d03050
  margin: 4px 0
  overflow-wrap: anywhere

.lista-titulo
  font-weight: 700
  margin-top: 6px

.lista
  display: flex
  flex-direction: column
  gap: 8px

.cortada
  opacity: 0.8

.ocultos
  display: flex
  flex-direction: column
  gap: 8px
  margin-top: 8px

.oculto
  display: flex
  justify-content: space-between
  align-items: center
  gap: 10px
  flex-wrap: wrap
  padding-top: 8px
  border-top: 1px solid rgba(255, 255, 255, 0.08)

.item-texto
  min-width: 0
  flex: 1 1 200px

.item-nome
  font-weight: 600
  overflow-wrap: anywhere
</style>
