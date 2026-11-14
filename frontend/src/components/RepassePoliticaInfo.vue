<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'

// D53 — o "i" da tela de repasses. Tudo o que aparece aqui vem do servidor,
// gerado das MESMAS constantes que disparam os avisos (dia do repasse,
// tolerância, degraus da cobrança, responsáveis). A tela nunca descreve um
// aviso que o código não manda — é o mesmo princípio dos Termos.

interface Pessoa { usuario_id: string; nome: string | null; username_slug: string | null }
interface Politica {
  ciclo: { repasse_ciclo: string | null; repasse_dia: number | null; definido: boolean; sem_repasse?: boolean; descricao: string | null; proximo_vencimento: string | null }
  tolerancia_dias: number
  prazo_contestacao_dias?: number
  responsaveis: Array<Pessoa & { papel: 'criador' | 'financeiro'; desde: string; concedido_por: Pessoa | null }>
  avisos: { gestora: Array<{ tipo: string; quando: string }>; produtor: Array<{ tipo: string; quando: string }>; moderacao: Array<{ tipo: string; quando: string }> }
  canais: string[]
  hora_dos_avisos: string
}
interface Historico {
  criador: (Pessoa & { desde: string }) | null
  concessoes: Array<{
    id: string; usuario: Pessoa | null; acesso: string; concedido_por: Pessoa | null; concedido_em: string
    aceito_em: string | null; revogado_por: Pessoa | null; revogado_em: string | null; ativo: boolean
  }>
}

const props = defineProps<{ grupoId: string; show: boolean }>()
const emit = defineEmits<{ (e: 'update:show', v: boolean): void }>()

const router = useRouter()
const aberto = ref(props.show)
useBackButtonClose(aberto)
watch(() => props.show, (v) => { aberto.value = v; if (v) void carregar() })
watch(aberto, (v) => emit('update:show', v))

const politica = ref<Politica | null>(null)
const historico = ref<Historico | null>(null)
const carregando = ref(false)
const erro = ref<string | null>(null)
const mostrarHistorico = ref(false)

function formatData(s: string | null | undefined): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
function nome(p: Pessoa | null | undefined): string {
  return p?.nome ?? (p?.username_slug ? `@${p.username_slug}` : 'alguém')
}

async function carregar() {
  if (politica.value || carregando.value) return
  carregando.value = true
  erro.value = null
  try {
    const r = await api.get(`/auth/grupos/${props.grupoId}/repasses/politica`)
    const p = r?.ok ? await r.json() : null
    if (p && typeof p === 'object' && p.ciclo) politica.value = p
    else erro.value = 'Não foi possível carregar a política de repasse.'
  } catch { erro.value = 'Sem conexão.' }
  finally { carregando.value = false }
}

/** Leva ao card "Dia do repasse" em Configurações do grupo (âncora na própria página). */
function irDefinirDia() {
  aberto.value = false
  void router.push({ name: 'atualizar-grupo', params: { grupoId: props.grupoId }, hash: '#dia-do-repasse' })
}

async function abrirHistorico() {
  mostrarHistorico.value = !mostrarHistorico.value
  if (historico.value || !mostrarHistorico.value) return
  try {
    const r = await api.get(`/auth/grupos/${props.grupoId}/grants/historico?funcionalidade=financeiro`)
    const h = r?.ok ? await r.json() : null
    if (h && typeof h === 'object' && Array.isArray(h.concessoes)) historico.value = h
  } catch { /* fica sem histórico; o botão continua lá */ }
}
</script>

<template>
  <n-modal :mask-closable="false" v-model:show="aberto" preset="card" title="Como funciona o repasse neste grupo" class="politica-modal" :style="{ maxWidth: '560px' }">
    <n-spin v-if="carregando" size="small" />
    <p v-else-if="erro" class="politica-erro">{{ erro }}</p>
    <div v-else-if="politica" class="politica" data-test="politica">
      <!-- 1. O dia -->
      <h4>Dia do repasse</h4>
      <p v-if="politica.ciclo.sem_repasse" data-test="politica-sem-repasse">
        Este grupo é um <strong>MEI sem repasse</strong>: todo o dinheiro das vendas já cai automaticamente na
        conta do único produtor cadastrado (a chave Pix do grupo). Não há quinhão a pagar, vencimento nem bloqueio.
      </p>
      <p v-else-if="politica.ciclo.definido">
        O grupo paga o quinhão a quem produziu <strong>{{ politica.ciclo.descricao }}</strong>.
        Cada venda liberada (depois dos 7 dias de arrependimento do comprador) vence no primeiro dia de repasse a partir da liberação.
        <template v-if="politica.ciclo.proximo_vencimento">Próximo dia de repasse: <strong>{{ formatData(politica.ciclo.proximo_vencimento) }}</strong>.</template>
      </p>
      <p v-else class="politica-alerta">
        Este grupo ainda <strong>não definiu o dia do repasse</strong>. Sem ele o grupo não publica anúncios.
        Quem gerencia o grupo define em
        <n-button text size="small" class="politica-link politica-link-inline" data-test="politica-definir-dia" @click="irDefinirDia">
          Configurações do grupo → Dia do repasse
        </n-button>.
      </p>

      <!-- 2. A obrigação e quem responde -->
      <h4>Quem responde pelo repasse</h4>
      <p>
        Nas vendas do grupo o dinheiro cai na conta do grupo. Quem deve o repasse é o grupo, e quem cuida disso são as pessoas abaixo
        (quem criou o grupo e quem recebeu acesso de <em>gerenciar</em> em Financeiro). A Feirinha não recebe, não guarda nem garante esses valores
        (Termos, itens 7.4 a 7.8).
      </p>
      <ul class="politica-lista">
        <li v-for="r in politica.responsaveis" :key="r.usuario_id">
          <strong>{{ nome(r) }}</strong>
          <span class="politica-sub">
            · {{ r.papel === 'criador' ? 'criou o grupo' : 'gerencia o financeiro' }} desde {{ formatData(r.desde) }}<template v-if="r.concedido_por">, acesso concedido por {{ nome(r.concedido_por) }}</template>
          </span>
        </li>
      </ul>
      <n-button text size="small" class="politica-link" data-test="politica-historico" @click="abrirHistorico">
        {{ mostrarHistorico ? 'Esconder histórico de gestoras' : 'Ver histórico de gestoras (quem concedeu e revogou)' }}
      </n-button>
      <div v-if="mostrarHistorico" class="politica-historico">
        <p v-if="!historico" class="politica-sub">Carregando…</p>
        <template v-else>
          <p v-if="historico.criador" class="politica-sub">Grupo criado por <strong>{{ nome(historico.criador) }}</strong> em {{ formatData(historico.criador.desde) }}.</p>
          <p v-if="historico.concessoes.length === 0" class="politica-sub">Ninguém além de quem criou o grupo recebeu acesso ao financeiro.</p>
          <ul class="politica-lista">
            <li v-for="c in historico.concessoes" :key="c.id">
              <strong>{{ nome(c.usuario) }}</strong> <n-tag size="tiny" round :type="c.ativo ? 'success' : 'default'">{{ c.ativo ? 'ativo' : (c.revogado_em ? 'revogado' : 'pendente') }}</n-tag>
              <span class="politica-sub">
                · financeiro / {{ c.acesso }}, concedido por {{ nome(c.concedido_por) }} em {{ formatData(c.concedido_em) }}<template v-if="c.aceito_em">, aceito em {{ formatData(c.aceito_em) }}</template><template v-if="c.revogado_em">, revogado por {{ nome(c.revogado_por) }} em {{ formatData(c.revogado_em) }}</template>
              </span>
            </li>
          </ul>
        </template>
      </div>

      <!-- 3. O que acontece se atrasar -->
      <h4>Se o grupo atrasar</h4>
      <p>
        Passados <strong>{{ politica.tolerancia_dias }} dias</strong> do dia do repasse sem o pagamento registrado, o grupo
        <strong>para de vender</strong> na feirinha: não publica anúncio novo, os anúncios no ar saem da vitrine e o checkout recusa.
        Pagar a parcela vencida destrava na hora. O bloqueio só conta repasses que o grupo registrou sem anexar comprovante (ou que quem recebe diz não ter recebido). Um comprovante marcado como inválido por quem recebe reabre a pendência, mas não trava o grupo: a prova foi enviada.
      </p>

      <!-- 3b. Pago × contestado (D90/D91) -->
      <h4>Quando o repasse conta como pago</h4>
      <p>
        Assim que o grupo anexa o comprovante do Pix, o repasse conta como <strong>pago</strong> — quem recebe não precisa confirmar.
        Se o dinheiro não chegou, quem recebe marca o comprovante como inválido em Meus repasses<template v-if="politica.prazo_contestacao_dias">,
        em até <strong>{{ politica.prazo_contestacao_dias }} dias</strong> do comprovante</template>, e a pendência reabre.
        <template v-if="politica.prazo_contestacao_dias">Passado esse prazo, o repasse fica encerrado como pago.</template>
      </p>

      <!-- 4. Avisos — gerados do código -->
      <h4>Quando o aplicativo avisa</h4>
      <p class="politica-sub">Avisos saem às {{ politica.hora_dos_avisos }} por: {{ politica.canais.join(', ') }}. Cada e-mail traz um link para parar de receber e-mails de repasse; o sino continua.</p>
      <div class="politica-colunas">
        <div>
          <strong>Quem gerencia o financeiro</strong>
          <ul class="politica-lista compacta">
            <li v-for="a in politica.avisos.gestora" :key="a.tipo">{{ a.quando }}</li>
          </ul>
        </div>
        <div>
          <strong>Quem produziu (favorecido)</strong>
          <ul class="politica-lista compacta">
            <li v-for="a in politica.avisos.produtor" :key="a.tipo">{{ a.quando }}</li>
          </ul>
        </div>
        <div>
          <strong>Moderação da plataforma</strong>
          <ul class="politica-lista compacta">
            <li v-for="a in politica.avisos.moderacao" :key="a.tipo">{{ a.quando }}</li>
          </ul>
        </div>
      </div>
      <p class="politica-sub">Pessoa sem conta no aplicativo não recebe aviso: para ela, vale o comprovante anexado pela gestora.</p>
    </div>
  </n-modal>
</template>

<style scoped>
.politica { font-size: 0.9rem; line-height: 1.45; }
.politica h4 { margin: 14px 0 4px; font-size: 0.95rem; }
.politica h4:first-child { margin-top: 0; }
.politica p { margin: 0 0 6px; }
.politica-alerta { color: #e8a24a; }
.politica-erro { opacity: 0.8; }
.politica-sub { opacity: 0.7; font-size: 0.85rem; }
.politica-lista { margin: 4px 0 6px; padding-left: 18px; }
.politica-lista li { margin-bottom: 4px; }
.politica-lista.compacta { font-size: 0.82rem; }
.politica-link { padding: 0; }
.politica-link-inline { vertical-align: baseline; font-size: inherit; line-height: inherit; text-decoration: underline; }
.politica-historico { margin: 6px 0 4px; padding: 8px 10px; border-radius: 8px; background: rgba(127, 127, 127, 0.1); }
.politica-colunas { display: grid; grid-template-columns: 1fr; gap: 8px; }
@media (min-width: 640px) { .politica-colunas { grid-template-columns: 1fr 1fr 1fr; } }
</style>
