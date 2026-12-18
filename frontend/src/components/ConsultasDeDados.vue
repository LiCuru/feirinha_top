<template>
  <!--
    Registro de consultas a dados pessoais e documentos pela moderação (D139,
    2026-12-14). Só leitura: quem consultou, o quê, de quem e quando. As linhas
    são gravadas pelo servidor na hora da consulta; aqui ninguém edita nada.
  -->
  <div class="cd" data-test="consultas-de-dados">
    <p class="cd-explica">
      Cada vez que alguém da moderação abre os dados de uma pessoa ("Ver dados") ou um documento,
      fica uma linha aqui, dizendo de quem eram. Abrir os dados da mesma pessoa de novo conta uma
      vez a cada 5 minutos; documento aberto conta sempre.
    </p>
    <div class="cd-filtros">
      <n-select
        v-model:value="por"
        :options="opcoesDeQuem"
        placeholder="Quem consultou"
        clearable
        size="small"
        class="cd-select"
        data-test="cd-por"
        @update:value="carregar"
      />
      <n-select v-model:value="dias" :options="OPCOES_DE_DIAS" size="small" class="cd-select" data-test="cd-dias" @update:value="carregar" />
      <n-button size="small" type="info" ghost :loading="carregando" data-test="cd-atualizar" @click="carregar">Atualizar</n-button>
    </div>
    <n-alert v-if="erro" type="error" :show-icon="false" data-test="cd-erro">{{ erro }}</n-alert>
    <n-spin :show="carregando">
      <p v-if="!carregando && !erro && consultas.length === 0" class="cd-vazio" data-test="cd-vazio">Nenhuma consulta registrada neste período.</p>
      <div v-for="c in consultas" :key="c.id" class="cd-linha" data-test="cd-linha">
        <div class="cd-topo">
          <span class="cd-quando">{{ formatar(c.em) }}</span>
          <n-tag size="small" :type="c.tipo === 'documento' ? 'warning' : 'default'">{{ c.tipo === 'documento' ? 'Documento aberto' : 'Dados consultados' }}</n-tag>
        </div>
        <!-- Os nomes abrem os dados daquela conta (D141); abrir também fica registrado. -->
        <div>
          <strong>Quem consultou:</strong>
          <a v-if="c.por" href="#" class="cd-nome" data-test="cd-por-link" @click.prevent="abrirPessoa(c.por)">{{ nomeDe(c.por) }}</a>
          <span v-else>conta apagada</span>
        </div>
        <div v-if="c.de_quem">
          <strong>De quem:</strong>
          <a href="#" class="cd-nome" data-test="cd-de-quem-link" @click.prevent="abrirPessoa(c.de_quem)">{{ nomeDe(c.de_quem) }}</a>
        </div>
        <div v-if="c.o_que" class="cd-oque">{{ c.o_que }}</div>
      </div>
    </n-spin>

    <n-modal v-model:show="mostrarPessoa" preset="card" :title="pessoa ? nomeDe(pessoa.usuario) : 'Dados da conta'" style="width: 92vw; max-width: 420px;" data-test="cd-pessoa">
      <n-spin :show="carregandoPessoa">
        <n-alert v-if="erroPessoa" type="error" :show-icon="false" data-test="cd-pessoa-erro">{{ erroPessoa }}</n-alert>
        <div v-else-if="pessoa" class="cd-pessoa">
          <div class="cd-campo"><span>Nome</span><span>{{ pessoa.usuario.nome?.trim() || 'não informado' }}</span></div>
          <div class="cd-campo">
            <span>@</span>
            <router-link v-if="pessoa.usuario.username_slug" class="cd-nome" :to="{ name: 'user-profile', params: { slug: pessoa.usuario.username_slug } }" target="_blank">@{{ pessoa.usuario.username_slug }}</router-link>
            <span v-else>ainda sem @</span>
          </div>
          <div class="cd-campo"><span>E-mail</span><span data-test="cd-pessoa-email">{{ pessoa.email }}</span></div>
          <div class="cd-campo"><span>CPF</span><span data-test="cd-pessoa-cpf">{{ pessoa.cpf ? formatarCpf(pessoa.cpf) : 'não informado' }}</span></div>
          <div class="cd-campo"><span>WhatsApp</span><span>{{ pessoa.whatsapp ? formatarTelefone(pessoa.whatsapp) : 'não informado' }}</span></div>
          <div class="cd-campo"><span>Cidade</span><span>{{ pessoa.cidade ? (pessoa.uf ? `${pessoa.cidade} / ${pessoa.uf}` : pessoa.cidade) : 'não informada' }}</span></div>
          <div class="cd-campo"><span>Conta criada em</span><span>{{ formatar(pessoa.conta_criada_em) }}</span></div>
          <div class="cd-campo"><span>Identidade</span><span>{{ ROTULO_IDENTIDADE[pessoa.identidade] ?? pessoa.identidade }}</span></div>
          <div class="cd-campo"><span>Acessos de administração</span><span data-test="cd-pessoa-acessos">{{ pessoa.acessos.length ? pessoa.acessos.join(', ') : 'nenhum' }}</span></div>
          <p class="cd-explica" style="margin: 12px 0 0;">Esta consulta também ficou registrada no seu nome.</p>
        </div>
      </n-spin>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { NAlert, NButton, NModal, NSelect, NSpin, NTag } from 'naive-ui'
import { api } from '../utils/api'
import { formatarCpf } from '../utils/documentosFiscais'
import { formatarTelefone } from '../utils/contatoFormat'
import { useBackButtonClose } from '../utils/backButtonClose'

interface Pessoa { id: string; nome: string | null; username_slug?: string | null }
interface Consulta { id: string; em: string; tipo: 'documento' | 'dados'; o_que: string | null; por: Pessoa | null; de_quem: Pessoa | null }

const OPCOES_DE_DIAS = [
  { label: 'Últimos 7 dias', value: 7 }, { label: 'Últimos 30 dias', value: 30 },
  { label: 'Últimos 90 dias', value: 90 }, { label: 'Último ano', value: 365 },
]

const consultas = ref<Consulta[]>([])
const quemConsultou = ref<Pessoa[]>([])
const por = ref<string | null>(null)
const dias = ref(30)
const carregando = ref(false)
const erro = ref<string | null>(null)

function nomeDe(p: Pessoa | null): string {
  if (!p) return 'conta apagada'
  return p.nome?.trim() || (p.username_slug ? `@${p.username_slug}` : 'conta sem nome')
}
const opcoesDeQuem = computed(() => quemConsultou.value.map((p) => ({ label: nomeDe(p), value: p.id })))

function formatar(s: string): string {
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function carregar() {
  carregando.value = true
  erro.value = null
  try {
    const q = new URLSearchParams({ days: String(dias.value) })
    if (por.value) q.set('por', por.value)
    const r = await api.get(`/admin/security/consultas-de-dados?${q}`)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { erro.value = data?.error ?? 'Não foi possível carregar o registro de consultas'; return }
    consultas.value = data.consultas ?? []
    quemConsultou.value = data.quem_consultou ?? []
  } catch { erro.value = 'Erro de conexão' }
  finally { carregando.value = false }
}
onMounted(carregar)

// ── Dados de uma conta do registro (D141) ──
interface DadosDaPessoa {
  usuario: Pessoa; email: string; conta_criada_em: string
  cpf: string | null; whatsapp: string | null; cidade: string | null; uf: string | null
  identidade: string; acessos: string[]
}
const ROTULO_IDENTIDADE: Record<string, string> = { nenhum: 'não enviada', pendente: 'em análise', aprovada: 'aprovada', rejeitada: 'rejeitada' }
const mostrarPessoa = ref(false)
const pessoa = ref<DadosDaPessoa | null>(null)
const carregandoPessoa = ref(false)
const erroPessoa = ref<string | null>(null)
useBackButtonClose(mostrarPessoa)

async function abrirPessoa(p: Pessoa) {
  pessoa.value = null
  erroPessoa.value = null
  mostrarPessoa.value = true
  carregandoPessoa.value = true
  try {
    const r = await api.get(`/admin/security/consultas-de-dados/pessoa/${p.id}`)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { erroPessoa.value = data?.error ?? 'Não foi possível abrir os dados desta conta'; return }
    pessoa.value = data
  } catch { erroPessoa.value = 'Erro de conexão' }
  finally { carregandoPessoa.value = false }
}
</script>

<style scoped>
.cd { max-width: 720px; margin: 0 auto; }
.cd-explica { font-size: 0.85rem; line-height: 1.5; opacity: 0.85; margin: 0 0 12px; }
.cd-filtros { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-bottom: 12px; }
.cd-select { width: 200px; max-width: 100%; }
.cd-vazio { text-align: center; opacity: 0.7; margin: 24px 0; }
.cd-linha { border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; font-size: 0.88rem; line-height: 1.5; }
.cd-topo { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 4px; }
.cd-quando { font-weight: 600; }
.cd-nome { color: #70c0e8; text-decoration: underline; cursor: pointer; }
.cd-pessoa { font-size: 0.9rem; line-height: 1.5; }
.cd-campo { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
.cd-campo > span:first-child { opacity: 0.7; flex-shrink: 0; }
.cd-campo > :last-child { text-align: right; overflow-wrap: anywhere; }
.cd-oque { opacity: 0.8; overflow-wrap: anywhere; }
</style>
