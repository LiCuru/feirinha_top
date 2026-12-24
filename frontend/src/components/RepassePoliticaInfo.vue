<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'

// D53 — o "i" da tela de repasses. O calendário e os avisos vêm do servidor,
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
const erroHistorico = ref(false)
const publicos = { produtor: 'Quem recebe', gestora: 'Quem paga', moderacao: 'Moderação' } as const

function formatData(s: string | null | undefined): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' }) : ''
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
    else erro.value = 'Não deu para carregar as regras.'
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
  erroHistorico.value = false
  try {
    const r = await api.get(`/auth/grupos/${props.grupoId}/grants/historico?funcionalidade=financeiro`)
    const h = r?.ok ? await r.json() : null
    if (h && typeof h === 'object' && Array.isArray(h.concessoes)) historico.value = h
    else erroHistorico.value = true
  } catch { erroHistorico.value = true }
}
</script>

<template>
  <n-modal v-model:show="aberto" :mask-closable="false" preset="card" title="Regras do repasse"
    class="politica-modal" style="width: min(100vw - 24px, 30rem)">
    <n-spin v-if="carregando" size="small" />
    <p v-else-if="erro" role="alert">{{ erro }}</p>
    <div v-else-if="politica" class="politica" data-test="politica">
      <p v-if="politica.ciclo.sem_repasse" data-test="politica-sem-repasse">
        <strong>Sem repasse.</strong> O dinheiro das vendas fica com o grupo.
      </p>
      <template v-else-if="politica.ciclo.definido">
        <div v-if="politica.ciclo.proximo_vencimento" class="proximo">
          Próximo repasse
          <time :datetime="politica.ciclo.proximo_vencimento">{{ formatData(politica.ciclo.proximo_vencimento) }}</time>
        </div>
        <p>O grupo paga sua parte <strong>{{ politica.ciclo.descricao }}</strong>.</p>
      </template>
      <div v-else>
        <p>Para anunciar, o grupo precisa escolher o dia do repasse.</p>
        <n-button size="small" type="primary" class="politica-link" data-test="politica-definir-dia" @click="irDefinirDia">
          Escolher o dia
        </n-button>
      </div>

      <template v-if="!politica.ciclo.sem_repasse">
        <ul class="regras">
          <li>Com o comprovante, o Pix já conta como <strong>pago</strong>.</li>
          <li>
            <strong>O Pix não caiu?</strong> Em <b>Meus repasses</b>, toque em <b>Não recebi</b>.
            <template v-if="politica.prazo_contestacao_dias">
              Você tem <strong class="prazo">{{ politica.prazo_contestacao_dias }} dias</strong> após o envio do comprovante.
            </template>
          </li>
          <li>Após <strong>{{ politica.tolerancia_dias }} dias de atraso</strong>, o grupo para de vender até pagar o que venceu.</li>
        </ul>

        <details>
          <summary>Mais sobre os prazos</summary>
          <ul>
            <li>Só tem perecíveis no pedido? A venda é liberada na entrega. Nos outros casos, 7 dias depois.</li>
            <li v-if="politica.ciclo.definido">A venda liberada entra no próximo repasse.</li>
            <li v-else>Sem dia definido, o grupo deve pagar assim que a venda for liberada.</li>
            <li v-if="politica.prazo_contestacao_dias">Se você não reclamar no prazo, o app encerra o repasse como pago.</li>
            <li>Recusou o comprovante? O grupo precisa resolver, mas pode continuar vendendo.</li>
            <li>Sem comprovante, o atraso volta a contar quando você toca em <b>Não recebi</b>.</li>
          </ul>
        </details>
      </template>

      <details>
        <summary>Quem cuida do dinheiro?</summary>
        <p>O grupo recebe e paga. A Feirinha não guarda o dinheiro nem garante o repasse.</p>
        <ul class="pessoas">
          <li v-for="r in politica.responsaveis" :key="r.usuario_id">
            <b>{{ nome(r) }}</b>
            <template v-if="r.papel === 'criador'">criou o grupo em {{ formatData(r.desde) }}.</template>
            <template v-else>cuida do financeiro desde {{ formatData(r.desde) }}.</template>
            <div v-if="r.concedido_por">{{ nome(r.concedido_por) }} deu o acesso.</div>
          </li>
        </ul>
        <n-button text type="info" class="politica-link" :aria-expanded="mostrarHistorico" data-test="politica-historico" @click="abrirHistorico">
          {{ mostrarHistorico ? 'Fechar histórico' : 'Ver histórico de acessos' }}
        </n-button>
        <div v-if="mostrarHistorico" class="politica-historico">
          <p v-if="erroHistorico" role="alert">Não deu para abrir o histórico.</p>
          <p v-else-if="!historico">Carregando…</p>
          <template v-else>
            <p v-if="historico.criador">{{ nome(historico.criador) }} criou o grupo em {{ formatData(historico.criador.desde) }}.</p>
            <p v-if="!historico.concessoes.length">Ninguém mais recebeu acesso.</p>
            <ul v-else class="pessoas">
              <li v-for="c in historico.concessoes" :key="c.id">
                <b>{{ nome(c.usuario) }}</b>
                <n-tag size="small" :type="c.ativo ? 'success' : 'default'">{{ c.ativo ? 'ativo' : (c.revogado_em ? 'removido' : 'pendente') }}</n-tag>
                <div>{{ nome(c.concedido_por) }} deu acesso para {{ c.acesso }} em {{ formatData(c.concedido_em) }}.</div>
                <div v-if="c.aceito_em">Aceitou em {{ formatData(c.aceito_em) }}.</div>
                <div v-if="c.revogado_em">{{ nome(c.revogado_por) }} tirou o acesso em {{ formatData(c.revogado_em) }}.</div>
              </li>
            </ul>
          </template>
        </div>
      </details>

      <details v-if="!politica.ciclo.sem_repasse">
        <summary>Quando o app avisa?</summary>
        <p>Às {{ politica.hora_dos_avisos }}. Só quem tem conta recebe avisos.</p>
        <ul>
          <li v-for="canal in politica.canais" :key="canal">{{ canal }}</li>
        </ul>
        <div v-for="(rotulo, chave) in publicos" :key="chave" class="avisos">
          <b>{{ rotulo }}</b>
          <ul>
            <li v-for="a in politica.avisos[chave]" :key="a.tipo">{{ a.quando }}</li>
          </ul>
        </div>
      </details>
    </div>
  </n-modal>
</template>

<style scoped>
.politica {
  display: grid;
  gap: 10px;
  padding-top: 10px;
  font-size: .93rem;
  line-height: 1.42;
  overflow-wrap: anywhere;
}
.politica p { margin: 0; }
.politica strong, .politica li::marker { color: var(--janela-destaque); }
.politica .prazo { white-space: nowrap; }
.politica ul { list-style: disc; margin: 6px 0 0; padding-left: 1.15em; }
.politica li + li { margin-top: 6px; }
.politica .regras { margin: 0 0 4px; }
.regras li + li { margin-top: 10px; }
.proximo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font: 500 .88rem/1.4 var(--janela-fonte);
}
.proximo time {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--janela-destaque);
  color: var(--janela-rodape);
  font-weight: 600;
}
.politica details { font-size: .88rem; }
.politica summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 7px 10px;
  background: var(--janela-rodape);
  border-radius: 7px;
  font: 500 .86rem/1.35 var(--janela-fonte);
  letter-spacing: -.025em;
  color: var(--janela-destaque);
  cursor: pointer;
}
.politica summary::-webkit-details-marker { display: none; }
.politica summary::before { content: '+'; font-size: 1.1rem; }
.politica details[open] > summary { margin-bottom: 10px; }
.politica details[open] > summary::before { content: '−'; }
.politica summary:is(:hover, :focus-visible) { outline: 1px solid currentColor; }
.politica-link, .politica-historico, .avisos { margin-top: 12px; }
.politica .pessoas { list-style: none; padding: 0; margin-top: 12px; }
.pessoas b { margin-right: .3em; }
</style>
