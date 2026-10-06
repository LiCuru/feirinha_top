<template>
  <!--
    Pin de localização do comprador, no topo da vitrine.

    Dois estados:
      • sem pin  → convite ("De onde você compra?") com o botão de usar a
        localização do aparelho e, ao lado, o seletor manual de município.
        OBRIGATÓRIO: a vitrine não mostra produtos enquanto a cidade não
        for definida — por isso o convite não tem "agora não".
      • com pin  → chip discreto com a cidade e um "trocar".

    O pin existe porque entrega local e RETIRADA NO LOCAL só valem dentro da
    área que o vendedor/grupo atende — sem saber a cidade do comprador a
    vitrine não pode afirmar que um anúncio chega até ele.
  -->
  <div class="local-pin">
    <!-- `!trocando` no v-if: sem ele o ramo com pin sempre vence e o painel de
         troca (v-else-if) nunca chega a aparecer — o "trocar" não fazia nada. -->
    <div v-if="loc.temPin && !trocando" class="pin-ativo">
      <span class="pin-nota">produtos em</span>
      <span class="pin-cidade">📍 {{ loc.rotulo }}</span>
      <!-- Mesmo desenho do "Usar minha localização" (small, preenchido), em
           azul `info` — o azul de ação do app (Compartilhar). -->
      <n-button size="small" type="info" ghost class="pin-trocar botao-invertido" @click="abrirTroca">trocar</n-button>
    </div>

    <n-alert v-else type="default" :show-icon="false" class="pin-convite">
      <div class="convite-topo">
        <strong>De onde você compra?</strong>
        <!-- Só há saída quando um pin já existe (voltar ao chip). Sem pin não
             há como dispensar: a vitrine depende da cidade para funcionar. -->
        <n-button v-if="trocando && loc.temPin" text size="tiny" @click="trocando = false">cancelar</n-button>
      </div>
      <p class="convite-texto">
        Entrega e retirada no local dependem da região: cada vendedor
        atende as cidades que declarou. Defina sua cidade para ver os produtos
        que realmente chegam até você.
      </p>
      <div class="convite-acoes">
        <n-button size="small" type="info" ghost class="botao-invertido" :loading="loc.detectando" @click="usarDevice">
          Usar minha localização
        </n-button>
        <n-select
          class="convite-select"
          :value="null"
          filterable
          remote
          clearable
          size="small"
          :loading="buscando"
          :options="sugestoes"
          placeholder="ou escolha sua cidade…"
          @search="buscar"
          @update:value="escolherManual"
        />
      </div>
      <p v-if="erro" class="convite-erro">{{ erro }}</p>
      <!-- Alternativas quando o aparelho não entrega a localização (navegador
           embutido do Instagram/Facebook, permissão negada, sem sinal): a
           cidade dos endereços salvos e a sugestão pela rede. São botões —
           nada pina sozinho, a pessoa confirma. -->
      <div v-if="alternativas.length" class="convite-alternativas">
        <!-- Nome da cidade sugerida no mesmo azul `info` (botão secundário:
             texto azul, fundo leve). -->
        <n-button
          v-for="a in alternativas"
          :key="a.chave"
          size="small"
          type="info"
          ghost
          class="botao-invertido"
          @click="escolherAlternativa(a)"
        >
          📍 {{ a.nome }}/{{ a.uf }} <span class="alt-nota">· {{ a.nota }}</span>
        </n-button>
      </div>
    </n-alert>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NAlert, NSelect } from 'naive-ui'
import { api } from '../utils/api'
import { useLocalizacaoComprador } from '../stores/LocalizacaoCompradorStore'
import { useAuthStore } from '../stores/AuthStore'

const emit = defineEmits<{ (e: 'mudou'): void }>()

const loc = useLocalizacaoComprador()
const authStore = useAuthStore()
// Base de municípios: a mesma do ZARC, logado; deslogado, a versão pública
// (/geo/municipios — sem login, com limitador por IP).
const urlMunicipios = (q: string) =>
  authStore.isAuthenticated
    ? `/auth/zarc/municipios?q=${encodeURIComponent(q)}`
    : `/geo/municipios?q=${encodeURIComponent(q)}`
const trocando = ref(false)
const erro = ref<string | null>(null)
const buscando = ref(false)
const sugestoes = ref<{ label: string; value: string }[]>([])

interface Alternativa { chave: string; nome: string; uf: string; geocodigo: string | null; origem: 'endereco' | 'rede'; nota: string }
const alternativas = ref<Alternativa[]>([])

function abrirTroca() {
  trocando.value = true
  erro.value = null
  alternativas.value = []
}

async function usarDevice() {
  erro.value = await loc.detectarPorDevice()
  if (!erro.value) {
    trocando.value = false
    emit('mudou')
    return
  }
  await carregarAlternativas()
}

/** Geocódigo IBGE de (cidade, UF) pela mesma busca do seletor; null se não casar. */
async function geocodigoDe(nome: string, uf: string): Promise<string | null> {
  try {
    const r = await api.get(urlMunicipios(nome))
    if (!r.ok) return null
    const rows = (await r.json()) as { geocodigo: string; nome: string; uf: string }[]
    const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    return (Array.isArray(rows) ? rows : []).find((m) => norm(m.nome) === norm(nome) && m.uf.toUpperCase() === uf.toUpperCase())?.geocodigo ?? null
  } catch { return null }
}

/**
 * Depois de o aparelho falhar: cidades dos endereços salvos (zero
 * dependência externa — funciona em qualquer navegador) e, se o servidor
 * conseguir, a sugestão pela rede. Repetidas são unificadas.
 */
async function carregarAlternativas() {
  const vistas = new Set<string>()
  const lista: Alternativa[] = []
  const add = (a: Alternativa) => {
    const k = `${a.nome.toLowerCase()}|${a.uf.toUpperCase()}`
    if (vistas.has(k)) return
    vistas.add(k)
    lista.push(a)
  }
  // Endereços salvos só existem com conta; deslogado, resta a sugestão pela rede.
  const [enderecos, rede] = await Promise.all([
    authStore.isAuthenticated
      ? api.get('/auth/profile/enderecos').then(async (r) => (r.ok ? ((await r.json()) as { localidade: string | null; uf: string | null }[]) : [])).catch(() => [])
      : Promise.resolve([] as { localidade: string | null; uf: string | null }[]),
    loc.sugerirPorRede(),
  ])
  for (const e of Array.isArray(enderecos) ? enderecos : []) {
    if (e?.localidade && e?.uf) add({ chave: `end-${e.localidade}-${e.uf}`, nome: e.localidade, uf: e.uf, geocodigo: null, origem: 'endereco', nota: 'do meu endereço' })
  }
  if (rede) add({ chave: 'rede', nome: rede.nome, uf: rede.uf, geocodigo: rede.geocodigo, origem: 'rede', nota: 'pela sua conexão' })
  // Endereço salvo não traz o geocódigo IBGE: resolve pela base de municípios
  // para o pin casar com a área do vendedor pelo código, não só pelo nome.
  await Promise.all(lista.filter((a) => !a.geocodigo).map(async (a) => { a.geocodigo = await geocodigoDe(a.nome, a.uf) }))
  alternativas.value = lista
}

function escolherAlternativa(a: Alternativa) {
  loc.definirManual({ nome: a.nome, uf: a.uf.toUpperCase(), geocodigo: a.geocodigo }, a.origem)
  trocando.value = false
  erro.value = null
  alternativas.value = []
  emit('mudou')
}

// Mesma base de municípios (IBGE) que o vendedor usa para declarar as cidades
// que atende — os dois lados casam por geocódigo.
let timer: ReturnType<typeof setTimeout> | null = null
function buscar(q: string) {
  if (timer) clearTimeout(timer)
  const query = q.trim()
  if (query.length < 2) { sugestoes.value = []; return }
  timer = setTimeout(async () => {
    buscando.value = true
    try {
      const r = await api.get(urlMunicipios(query))
      if (r.ok) {
        const rows = (await r.json()) as { geocodigo: string; nome: string; uf: string }[]
        sugestoes.value = (Array.isArray(rows) ? rows : []).map((m) => ({
          label: `${m.nome}/${m.uf}`,
          value: `${m.nome}/${m.uf}|${m.geocodigo}`,
        }))
      }
    } catch { /* base indisponível — resta a localização do aparelho */ }
    finally { buscando.value = false }
  }, 250)
}

function escolherManual(v: string | null) {
  if (!v) return
  const [rotulo, ibge] = v.split('|')
  const m = rotulo?.match(/^(.{2,})\/([A-Za-z]{2})$/)
  if (!m?.[1] || !m[2]) return
  loc.definirManual({ nome: m[1].trim(), uf: m[2].toUpperCase(), geocodigo: ibge || null })
  trocando.value = false
  erro.value = null
  alternativas.value = []
  emit('mudou')
}
</script>

<style scoped>
.local-pin {
  margin-bottom: 8px;
}
/* Tudo centralizado: o chip com pin e, no convite, título, texto, ações e
   alternativas — o picker é o primeiro bloco da vitrine e lê como cabeçalho. */
.pin-ativo {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 0.82rem;
}
/* Tema escuro global (App.vue usa o darkTheme do naive-ui): o texto vem em
   branco com opacidade, como no resto do Mercado. As variáveis --n-text-color-*
   só existem DENTRO de componentes naive, e estes blocos são divs soltas —
   por isso a cor é declarada direto em vez de herdada. */
.pin-cidade {
  font-weight: 600;
  color: rgba(255, 255, 255, 0.92);
}
.pin-nota {
  color: rgba(255, 255, 255, 0.6);
}
/* Botões do picker no mesmo esquema do "Entrar para comprar": fundo preto
   (o da página, forçado para não herdar o fundo do n-alert), letras e borda
   no azul `info` (ghost), largura do próprio texto. */
.botao-invertido {
  width: max-content;
  background-color: rgb(24, 24, 28);
}
.pin-trocar {
  margin-left: 2px;
}
.convite-topo {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
}
.convite-topo strong {
  color: rgba(255, 255, 255, 0.92);
}
.convite-texto {
  margin: 4px 0 8px;
  text-align: center;
  font-size: 0.82rem;
  line-height: 1.35;
  color: rgba(255, 255, 255, 0.7);
}
.convite-acoes {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}
/* O seletor divide a linha com o botão no desktop e cai para baixo no
   celular, em vez de espremer os dois. */
.convite-select {
  flex: 1 1 200px;
  min-width: 180px;
}
.convite-alternativas {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-top: 8px;
}
.alt-nota {
  opacity: 0.65;
  font-weight: 400;
  margin-left: 4px;
}
/* Vermelho claro: o #d03050 do tema fica ilegível sobre o fundo escuro. */
.convite-erro {
  margin: 8px 0 0;
  text-align: center;
  font-size: 0.8rem;
  color: #ff9a9a;
}
</style>
