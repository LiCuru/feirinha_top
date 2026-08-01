<template>
  <!--
    Pin de localização do comprador, no topo da vitrine.

    Dois estados:
      • sem pin  → convite ("De onde você compra?") com o botão de usar a
        localização do aparelho e, ao lado, o seletor manual de município.
        Dispensável: quem fecha continua navegando, só com os selos de
        entrega marcados como "a confirmar".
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
      <n-button size="tiny" secondary round class="pin-trocar" @click="abrirTroca">trocar</n-button>
    </div>

    <n-alert v-else-if="loc.deveConvidar || trocando" type="default" :show-icon="false" class="pin-convite">
      <div class="convite-topo">
        <strong>De onde você compra?</strong>
        <!-- Com pin já definido a saída é voltar ao chip; sem pin, dispensar. -->
        <n-button v-if="trocando && loc.temPin" text size="tiny" @click="trocando = false">cancelar</n-button>
        <n-button v-else-if="!trocando" text size="tiny" @click="loc.dispensar()">agora não</n-button>
      </div>
      <p class="convite-texto">
        Entrega local e retirada no local dependem da região: cada vendedor
        atende as cidades que declarou. Com sua cidade definida a feirinha só
        promete o que realmente chega até você.
      </p>
      <div class="convite-acoes">
        <n-button size="small" type="primary" :loading="loc.detectando" @click="usarDevice">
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
    </n-alert>

    <div v-else class="pin-ausente">
      <span class="pin-nota">Sem localização definida — entrega e retirada aparecem como “a confirmar”.</span>
      <n-button text size="tiny" @click="abrirTroca">definir cidade</n-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NAlert, NSelect } from 'naive-ui'
import { api } from '../utils/api'
import { useLocalizacaoComprador } from '../stores/LocalizacaoCompradorStore'

const emit = defineEmits<{ (e: 'mudou'): void }>()

const loc = useLocalizacaoComprador()
const trocando = ref(false)
const erro = ref<string | null>(null)
const buscando = ref(false)
const sugestoes = ref<{ label: string; value: string }[]>([])

function abrirTroca() {
  trocando.value = true
  erro.value = null
}

async function usarDevice() {
  erro.value = await loc.detectarPorDevice()
  if (!erro.value) {
    trocando.value = false
    emit('mudou')
  }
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
      const r = await api.get(`/auth/zarc/municipios?q=${encodeURIComponent(query)}`)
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
  emit('mudou')
}
</script>

<style scoped>
.local-pin {
  margin-bottom: 8px;
}
.pin-ativo,
.pin-ausente {
  display: flex;
  align-items: center;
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
/* O "trocar" era um link de texto e passava despercebido ao lado da cidade.
   Como chip contornado ele lê como ação sem competir com o nome do município. */
.pin-trocar {
  margin-left: 2px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background-color: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.82);
}
.pin-trocar:hover {
  border-color: rgba(255, 255, 255, 0.42);
  background-color: rgba(255, 255, 255, 0.16);
  color: #fff;
}
.convite-topo {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.convite-topo strong {
  color: rgba(255, 255, 255, 0.92);
}
.convite-texto {
  margin: 4px 0 8px;
  font-size: 0.82rem;
  line-height: 1.35;
  color: rgba(255, 255, 255, 0.7);
}
.convite-acoes {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
/* O seletor divide a linha com o botão no desktop e cai para baixo no
   celular, em vez de espremer os dois. */
.convite-select {
  flex: 1 1 200px;
  min-width: 180px;
}
/* Vermelho claro: o #d03050 do tema fica ilegível sobre o fundo escuro. */
.convite-erro {
  margin: 8px 0 0;
  font-size: 0.8rem;
  color: #ff9a9a;
}
</style>
