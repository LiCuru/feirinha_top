<template>
  <!--
    Painel da OPERADORA das mensalidades (D93, 2026-11-18). Desde 2026-11-23
    é o conteúdo da aba de administração Mensalidades (views/Mensalidades.vue,
    rota /mensalidades), para quem tem a permissão de plataforma
    mensalidades / gerenciar — antes ficava dentro das Finanças do grupo da
    plataforma. Quem pode ver é decidido pela rota e pelo servidor; aqui só
    se carrega e se mostra.
    De cima para baixo: as contas (quanto entrou, quanto foi dispensado e
    quanto entraria se todos pagassem), a tabela de preços, a fila de
    comprovantes para conferir e os clientes, com o botão da cortesia.
  -->
  <section v-if="!painel" class="mp" data-test="mensalidades-aguarde">
    <div v-if="falhou" class="mp-sub" data-test="mp-falhou">
      Não foi possível carregar as mensalidades.
      <n-button size="small" ghost type="info" data-test="mp-tentar" @click="carregar()">Tentar de novo</n-button>
    </div>
    <div v-else class="mp-sub">Carregando…</div>
  </section>
  <section v-else class="mp" data-test="mensalidades-plataforma">

    <!-- Fase de teste (2026-11-27): com o teste fechado ligado ninguém é cobrado. -->
    <n-alert v-if="painel.cobranca_desligada" type="info" :show-icon="false" data-test="mp-cobranca-desligada">
      <strong>Cobrança desligada: fase de teste.</strong> Enquanto o teste fechado estiver ligado no
      servidor, ninguém paga mensalidade: nenhum mês de teste começa, ninguém vence nem é suspenso,
      os avisos de vencimento não saem e o site não aceita comprovante. As situações da lista abaixo
      ficam paradas e só voltam a valer quando o teste fechado for desligado; nesse dia começa o mês
      de teste de quem já vende.
    </n-alert>

    <!-- As contas -->
    <div class="mp-cartoes" data-test="mp-contas">
      <div class="mp-cartao">
        <span class="mp-rotulo">Se todos pagassem</span>
        <strong>{{ brl(painel.resumo.potencial_mensal_centavos) }}/mês</strong>
        <span class="mp-sub">{{ painel.resumo.pessoas }} {{ painel.resumo.pessoas === 1 ? 'pessoa' : 'pessoas' }} e {{ painel.resumo.grupos }} {{ painel.resumo.grupos === 1 ? 'grupo' : 'grupos' }}, pela tabela de hoje</span>
      </div>
      <div class="mp-cartao">
        <span class="mp-rotulo">Só de quem paga hoje</span>
        <strong>{{ brl(painel.resumo.pagantes_mensal_centavos) }}/mês</strong>
        <span class="mp-sub">{{ painel.resumo.por_situacao.ativa }} em dia por pagamento</span>
      </div>
      <div class="mp-cartao">
        <span class="mp-rotulo">Recebido até hoje</span>
        <strong>{{ brl(painel.resumo.recebido_total_centavos) }}</strong>
        <span class="mp-sub">soma dos comprovantes confirmados</span>
      </div>
    </div>
    <div class="mp-sub" data-test="mp-situacoes">
      {{ painel.resumo.por_situacao.teste }} em teste · {{ painel.resumo.por_situacao.cortesia }} em cortesia ·
      {{ painel.resumo.por_situacao.ativa }} pagando · {{ painel.resumo.por_situacao.vencida }} vencidas na tolerância ·
      {{ painel.resumo.por_situacao.suspensa }} suspensas
    </div>

    <div v-if="painel.meses.length" class="mp-bloco" data-test="mp-meses">
      <div class="mp-subtitulo">Mês a mês</div>
      <div class="mp-tabela">
        <div class="mp-tr mp-th"><span>Mês</span><span>Recebido</span><span>Cortesia</span><span>Teste</span></div>
        <div v-for="m in painel.meses" :key="m.mes" class="mp-tr">
          <span>{{ mesTexto(m.mes) }}</span>
          <span>{{ brl(m.recebido_centavos) }}<small> ({{ m.pagamentos }})</small></span>
          <span>{{ brl(m.cortesia_centavos) }}<small> ({{ m.cortesias }})</small></span>
          <span>{{ brl(m.teste_centavos) }}<small> ({{ m.testes }})</small></span>
        </div>
      </div>
      <span class="mp-sub">Cortesia e teste mostram o que os períodos concedidos no mês custariam pela tabela. Entre parênteses, quantos.</span>
    </div>

    <!-- Tabela de preços -->
    <div class="mp-bloco" data-test="mp-precos">
      <div class="mp-subtitulo">Valor da mensalidade</div>
      <p v-if="painel.precos.usuario_centavos == null || painel.precos.grupo_centavos == null" class="mp-aviso">
        Falta definir o valor. Sem ele ninguém consegue pagar e as contas acima ficam em zero.
      </p>
      <div class="mp-precos">
        <label class="mp-campo">
          <span>Pessoa que vende sozinha (R$)</span>
          <InputDecimalMascara v-model:value="precoPessoa" :min="0" size="small" data-test="mp-preco-pessoa" />
        </label>
        <label class="mp-campo">
          <span>Grupo (R$)</span>
          <InputDecimalMascara v-model:value="precoGrupo" :min="0" size="small" data-test="mp-preco-grupo" />
        </label>
        <n-button size="small" type="primary" :loading="salvandoPrecos" :disabled="salvandoPrecos || precoPessoa == null || precoGrupo == null" data-test="mp-preco-salvar" @click="salvarPrecos">Salvar</n-button>
      </div>
      <span class="mp-sub">Vale para os próximos pagamentos. O que já foi pago ou concedido não muda.</span>
    </div>

    <!-- Fila de comprovantes -->
    <div class="mp-bloco" data-test="mp-fila">
      <div class="mp-subtitulo">Comprovantes para conferir ({{ fila.total }})</div>
      <p v-if="!fila.total" class="mp-sub">Nenhum comprovante aguardando.</p>
      <div v-for="c in fila.itens" :key="c.id" class="mp-item" data-test="mp-comprovante">
        <div class="mp-item-topo">
          <strong>{{ c.alvo.nome ?? 'Sem nome' }}</strong>
          <n-tag size="tiny" round>{{ c.alvo.tipo === 'grupo' ? 'grupo' : 'pessoa' }}</n-tag>
          <span>{{ brl(c.valor_centavos) }}</span>
        </div>
        <span class="mp-sub">Enviado por {{ c.enviado_por ?? 'alguém' }} em {{ dataHora(c.enviado_em) }}<template v-if="c.observacao"> · "{{ c.observacao }}"</template></span>
        <ComprovantesPix :comprovantes="[{ imagem_url: c.arquivo_url, enviado_em: c.enviado_em, is_pdf: c.is_pdf }]" :pago="false" rotulo="Comprovante da mensalidade" sem-dropdown sem-estado />
        <div class="mp-acoes">
          <n-button size="small" type="primary" :loading="agindo === c.id" :disabled="!!agindo" data-test="mp-confirmar" @click="confirmar(c)">Confere: liberar 1 mês</n-button>
          <n-button size="small" type="error" ghost :disabled="!!agindo" data-test="mp-recusar-abrir" @click="recusando = recusando === c.id ? null : c.id">Não confere</n-button>
        </div>
        <div v-if="recusando === c.id" class="mp-recusa">
          <n-input v-model:value="motivoRecusa" size="small" maxlength="300" placeholder="Motivo (a pessoa vai ler)" data-test="mp-recusar-motivo" />
          <n-button size="small" type="error" :loading="agindo === c.id" :disabled="!!agindo || !motivoRecusa.trim()" data-test="mp-recusar" @click="recusar(c)">Recusar</n-button>
        </div>
      </div>
      <n-pagination v-if="fila.paginas > 1" :page="fila.pagina" :page-count="fila.paginas" :page-slot="5" size="small" class="mp-paginas" data-test="mp-fila-paginas" @update:page="carregarFila" />
    </div>

    <!-- Histórico dos comprovantes recebidos (já conferidos): tocar em um abre o arquivo. -->
    <div class="mp-bloco" data-test="mp-recebidos">
      <div class="mp-subtitulo">Comprovantes já conferidos ({{ conferidos.total }})</div>
      <p v-if="!conferidos.total" class="mp-sub">Nenhum comprovante conferido ainda.</p>
      <div v-for="c in conferidos.itens" :key="c.id" class="mp-item" data-test="mp-recebido">
        <div class="mp-item-topo">
          <strong>{{ c.alvo.nome ?? 'Sem nome' }}</strong>
          <n-tag size="tiny" round>{{ c.alvo.tipo === 'grupo' ? 'grupo' : 'pessoa' }}</n-tag>
          <span>{{ brl(c.valor_centavos) }}</span>
          <n-tag size="tiny" round :type="c.status === 'confirmado' ? 'success' : 'error'">{{ c.status === 'confirmado' ? 'confirmado' : 'recusado' }}</n-tag>
        </div>
        <span class="mp-sub">
          Enviado por {{ c.enviado_por ?? 'alguém' }} em {{ dataHora(c.enviado_em) }}<template v-if="c.decidido_em"> · conferido em {{ dataHora(c.decidido_em) }}</template><template v-if="c.motivo_recusa"> · motivo: {{ c.motivo_recusa }}</template>
        </span>
        <ComprovantesPix :comprovantes="[{ imagem_url: c.arquivo_url, enviado_em: c.enviado_em, is_pdf: c.is_pdf }]" :pago="c.status === 'confirmado'" rotulo="Comprovante" sem-estado />
      </div>
      <n-pagination v-if="conferidos.paginas > 1" :page="conferidos.pagina" :page-count="conferidos.paginas" :page-slot="5" size="small" class="mp-paginas" data-test="mp-conferidos-paginas" @update:page="carregarConferidos" />
    </div>

    <!-- Clientes -->
    <div class="mp-bloco" data-test="mp-clientes">
      <div class="mp-subtitulo">Clientes ({{ painel.clientes.length }})</div>
      <p v-if="!painel.clientes.length" class="mp-sub">Ninguém começou a vender ainda. O cliente aparece aqui quando publica o primeiro anúncio.</p>
      <!-- Busca pelo nome (sem diferenciar acento nem maiúscula); a lista vem em ordem alfabética. -->
      <n-input v-else v-model:value="busca" size="small" clearable placeholder="Buscar cliente pelo nome" data-test="mp-busca" />
      <p v-if="painel.clientes.length && !clientesVisiveis.length" class="mp-sub" data-test="mp-busca-vazia">Nenhum cliente com esse nome.</p>
      <div v-for="c in clientesVisiveis" :key="c.alvo.tipo + c.alvo.id" class="mp-item" data-test="mp-cliente">
        <div class="mp-item-topo">
          <strong>{{ c.alvo.nome ?? 'Sem nome' }}</strong>
          <n-tag size="tiny" round>{{ c.alvo.tipo === 'grupo' ? 'grupo' : 'pessoa' }}</n-tag>
          <n-tag size="tiny" round :type="tagDe(c.situacao)">{{ ROTULO[c.situacao] }}</n-tag>
          <n-tag v-if="c.comprovante_pendente" size="tiny" round type="warning">comprovante enviado</n-tag>
        </div>
        <span class="mp-sub">
          <template v-if="c.dias_restantes != null && c.dias_restantes >= 0">Vale até {{ data(c.valido_ate) }} ({{ c.dias_restantes === 0 ? 'vence hoje' : `faltam ${c.dias_restantes} dia${c.dias_restantes === 1 ? '' : 's'}` }})</template>
          <template v-else>Venceu em {{ data(c.valido_ate) }}<template v-if="c.situacao === 'vencida'"> · tolerância até {{ data(c.tolerancia_ate) }}</template></template>
          <template v-if="c.preco_centavos != null"> · {{ brl(c.preco_centavos) }}/mês</template>
        </span>
        <div class="mp-acoes">
          <n-button size="small" type="info" ghost data-test="mp-cortesia-abrir" @click="abrirCortesia(c)">Dar cortesia</n-button>
          <n-button size="small" type="info" ghost :loading="carregandoHistorico === chaveDe(c)" data-test="mp-historico-abrir" @click="abrirHistorico(c)">
            {{ historicoDe === chaveDe(c) ? 'Ocultar pagamentos' : 'Ver pagamentos' }}
          </n-button>
        </div>
        <!-- Tudo o que este cliente já teve: cada período (teste, pago, cortesia)
             e cada comprovante enviado, com o arquivo e a decisão. -->
        <div v-if="historicoDe === chaveDe(c)" class="mp-historico" data-test="mp-historico">
          <div class="mp-sub mp-forte">Períodos</div>
          <n-collapse>
            <!-- O mês ainda não pago: comprovante recusado ou aguardando que ainda não virou período. -->
            <n-collapse-item v-if="semPeriodo(comprovantesDe(c), periodos).length" name="nao-pago" data-test="mp-periodo-nao-pago">
              <template #header>
                <span class="mp-periodo">
                  <span v-if="periodoNaoPago(periodos)">{{ data(periodoNaoPago(periodos)!.de) }} a {{ data(periodoNaoPago(periodos)!.ate) }}</span>
                  <span v-else>Próximo mês</span>
                  <n-tag size="tiny" round type="error">não pago</n-tag>
                </span>
              </template>
              <div v-for="cp in semPeriodo(comprovantesDe(c), periodos)" :key="cp.id" class="mp-periodo-comprovante" data-test="mp-historico-comprovante">
                <div class="mp-periodo">
                  <span class="mp-sub">Comprovante enviado por {{ cp.enviado_por ?? 'alguém' }} em {{ dataHora(cp.enviado_em) }}<template v-if="cp.status === 'recusado' && cp.decidido_em">, recusado em {{ dataHora(cp.decidido_em) }}</template></span>
                  <n-tag size="tiny" round :type="cp.status === 'recusado' ? 'error' : 'warning'">{{ cp.status === 'recusado' ? 'recusado' : 'aguardando conferência' }}</n-tag>
                </div>
                <span v-if="cp.motivo_recusa" class="mp-sub">Motivo da recusa: {{ cp.motivo_recusa }}</span>
                <ComprovantesPix :comprovantes="[{ imagem_url: cp.arquivo_url, enviado_em: cp.enviado_em, is_pdf: cp.is_pdf }]" :pago="false" rotulo="Comprovante" sem-dropdown sem-estado />
              </div>
            </n-collapse-item>
            <n-collapse-item v-for="p in periodos" :key="p.id" :name="p.id" data-test="mp-periodo">
              <template #header>
                <span class="mp-periodo">
                  <span>{{ data(p.valido_de) }} a {{ data(p.valido_ate) }}</span>
                  <n-tag size="tiny" round :type="p.tipo === 'paga' ? 'success' : 'info'">
                    {{ p.tipo === 'paga' ? `pago · ${brl(p.valor_centavos)}` : p.tipo === 'cortesia' ? `cortesia · ${p.meses} ${p.meses === 1 ? 'mês' : 'meses'}` : 'mês de teste' }}
                  </n-tag>
                </span>
              </template>
              <span class="mp-sub">Registrado em {{ dataHora(p.created_at) }}<template v-if="p.motivo"> · {{ p.motivo }}</template></span>
              <div v-for="cp in doPeriodo(p.id, comprovantesDe(c), periodos)" :key="cp.id" class="mp-periodo-comprovante" data-test="mp-periodo-comprovante">
                <div class="mp-periodo">
                  <span class="mp-sub">Comprovante enviado por {{ cp.enviado_por ?? 'alguém' }} em {{ dataHora(cp.enviado_em) }}<template v-if="cp.decidido_em">, {{ cp.status === 'recusado' ? 'recusado' : 'confirmado' }} em {{ dataHora(cp.decidido_em) }}</template></span>
                  <n-tag size="tiny" round :type="cp.status === 'recusado' ? 'error' : 'success'">{{ cp.status === 'recusado' ? 'recusado' : 'confirmado' }}</n-tag>
                </div>
                <span v-if="cp.motivo_recusa" class="mp-sub">Motivo da recusa: {{ cp.motivo_recusa }}</span>
                <ComprovantesPix :comprovantes="[{ imagem_url: cp.arquivo_url, enviado_em: cp.enviado_em, is_pdf: cp.is_pdf }]" :pago="cp.status === 'confirmado'" rotulo="Comprovante" sem-dropdown sem-estado />
              </div>
              <p v-if="!doPeriodo(p.id, comprovantesDe(c), periodos).length" class="mp-sub" data-test="mp-periodo-sem-comprovante">
                {{ p.tipo === 'paga' ? 'Sem comprovante anexado a este período.' : 'Não houve pagamento neste período.' }}
              </p>
            </n-collapse-item>
          </n-collapse>
          <p v-if="!comprovantesDe(c).length" class="mp-sub">Nenhum comprovante enviado.</p>
        </div>
        <div v-if="cortesiaDe === c.alvo.tipo + c.alvo.id" class="mp-cortesia">
          <n-select v-model:value="cortesiaMeses" :options="MESES" size="small" class="mp-cortesia-meses" data-test="mp-cortesia-meses" />
          <n-input v-model:value="cortesiaMotivo" size="small" maxlength="300" placeholder="Motivo (opcional, o cliente vê)" data-test="mp-cortesia-motivo" />
          <n-button size="small" type="primary" :loading="agindo === c.alvo.id" :disabled="!!agindo" data-test="mp-cortesia-conceder" @click="conceder(c)">Conceder</n-button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { NAlert, NButton, NCollapse, NCollapseItem, NInput, NPagination, NSelect, NTag, useMessage } from 'naive-ui'
import InputDecimalMascara from './InputDecimalMascara.vue'
import { api } from '../utils/api'
import { abrirComGuardado, buscarEGuardar, LEITURAS_DE_ABERTURA, urlComprovantesMensalidade, type Buscar } from '../utils/leituraGuardada'
import ComprovantesPix from './ComprovantesPix.vue'
import { comprovantesDoPeriodo as doPeriodo, comprovantesSemPeriodo as semPeriodo, periodoNaoPago } from '../utils/mensalidade'

type Situacao = 'sem_uso' | 'teste' | 'ativa' | 'cortesia' | 'vencida' | 'suspensa'
interface AlvoRef { tipo: 'usuario' | 'grupo'; id: string; nome: string | null; slug: string | null }
interface Cliente {
  alvo: AlvoRef; situacao: Situacao; valido_ate: string; tolerancia_ate: string | null
  dias_restantes: number | null; comprovante_pendente: boolean; preco_centavos: number | null
}
interface ComprovanteFila {
  id: string; status: 'pendente' | 'confirmado' | 'recusado'; valor_centavos: number; observacao: string | null
  enviado_em: string; arquivo_url: string; alvo: AlvoRef; enviado_por: string | null; is_pdf: boolean
  motivo_recusa: string | null; decidido_em: string | null; mensalidade_id: string | null
}
interface Periodo {
  id: string; tipo: 'teste' | 'paga' | 'cortesia'; meses: number; valor_centavos: number
  valido_de: string; valido_ate: string; motivo: string | null; created_at: string
}
interface Painel {
  /** Teste fechado ligado: ninguém é cobrado. */
  cobranca_desligada?: boolean
  precos: { usuario_centavos: number | null; grupo_centavos: number | null }
  resumo: {
    clientes: number; pessoas: number; grupos: number
    por_situacao: { teste: number; ativa: number; cortesia: number; vencida: number; suspensa: number }
    potencial_mensal_centavos: number; pagantes_mensal_centavos: number; recebido_total_centavos: number
  }
  meses: Array<{ mes: string; recebido_centavos: number; pagamentos: number; cortesia_centavos: number; cortesias: number; teste_centavos: number; testes: number }>
  comprovantes_pendentes: number
  comprovantes_conferidos: number
  clientes: Cliente[]
}
/** Uma página de comprovantes vinda do servidor. */
interface Pagina { itens: ComprovanteFila[]; total: number; pagina: number; paginas: number }
const VAZIA: Pagina = { itens: [], total: 0, pagina: 1, paginas: 1 }
/** Quantos comprovantes por página, nas duas listas. */

const message = useMessage()

const painel = ref<Painel | null>(null)
const precoPessoa = ref<number | null>(null)
const precoGrupo = ref<number | null>(null)

/** A primeira carga não veio (sem rede, servidor fora): a tela oferece tentar de novo. */
const falhou = ref(false)
async function carregar(_silencioso = false, buscar: Buscar = buscarEGuardar) {
  falhou.value = false
  try { await recarregar(buscar) } catch { /* cai no aviso abaixo */ }
  if (!painel.value) falhou.value = true
}
async function recarregar(buscar: Buscar = buscarEGuardar) {
  const r = await buscar('/auth/plataforma/mensalidades')
  if (!r.ok) return
  const p: Painel = await r.json()
  painel.value = p
  // Depois de uma ação a fila volta ao começo; os conferidos ficam na página em que estavam.
  await Promise.all([carregarFila(1, buscar), carregarConferidos(conferidos.value.pagina, buscar)])
  historicoDe.value = null
  precoPessoa.value = p.precos.usuario_centavos == null ? null : p.precos.usuario_centavos / 100
  precoGrupo.value = p.precos.grupo_centavos == null ? null : p.precos.grupo_centavos / 100
}
// 2026-12-18: abre com o que está guardado e confere em silêncio (leituraGuardada.ts).
onMounted(() => abrirComGuardado([...LEITURAS_DE_ABERTURA.mensalidades], carregar))

// A fila e os já conferidos chegam do servidor em páginas (POR_PAGINA de
// cada vez): a aba não carrega todos os comprovantes de todos os clientes.
const fila = ref<Pagina>({ ...VAZIA })
const conferidos = ref<Pagina>({ ...VAZIA })
async function carregarPagina(status: 'pendente' | 'conferidos', pagina: number, buscar: Buscar = buscarEGuardar): Promise<Pagina | null> {
  try {
    const r = await buscar(urlComprovantesMensalidade(status, pagina))
    return r.ok ? await r.json() : null
  } catch { return null }
}
async function carregarFila(pagina = 1, buscar: Buscar = buscarEGuardar) { fila.value = (await carregarPagina('pendente', pagina, buscar)) ?? { ...VAZIA } }
async function carregarConferidos(pagina = 1, buscar: Buscar = buscarEGuardar) { conferidos.value = (await carregarPagina('conferidos', pagina, buscar)) ?? { ...VAZIA } }

const ROTULO: Record<Situacao, string> = {
  sem_uso: 'sem uso', teste: 'mês de teste', ativa: 'em dia', cortesia: 'cortesia', vencida: 'vencida', suspensa: 'suspensa',
}
const tagDe = (s: Situacao) => (s === 'suspensa' ? 'error' : s === 'vencida' ? 'warning' : s === 'ativa' ? 'success' : 'info')
const brl = (c: number | null | undefined) => ((c ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const data = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '')
const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
function mesTexto(mes: string) {
  const [ano, m] = mes.split('-')
  return `${m}/${ano}`
}

async function falar(r: Response, ok: string, erro: string): Promise<boolean> {
  const d = await r.json().catch(() => ({}))
  if (!r.ok) { message.error(d?.error ?? erro); return false }
  message.success(ok)
  return true
}

const salvandoPrecos = ref(false)
async function salvarPrecos() {
  if (precoPessoa.value == null || precoGrupo.value == null) return
  salvandoPrecos.value = true
  try {
    const r = await api.put('/auth/plataforma/mensalidades/precos', {
      usuario_centavos: Math.round(precoPessoa.value * 100), grupo_centavos: Math.round(precoGrupo.value * 100),
    })
    if (await falar(r, 'Valor da mensalidade salvo', 'Não foi possível salvar o valor')) await recarregar()
  } catch { message.error('Sem conexão. Tente de novo.') } finally { salvandoPrecos.value = false }
}

const agindo = ref<string | null>(null)
const recusando = ref<string | null>(null)
const motivoRecusa = ref('')
async function confirmar(c: ComprovanteFila) {
  agindo.value = c.id
  try {
    const r = await api.post(`/auth/plataforma/mensalidades/comprovantes/${c.id}/confirmar`, {})
    if (await falar(r, `Pagamento confirmado: ${c.alvo.nome ?? 'cliente'} liberado por mais 1 mês`, 'Não foi possível confirmar')) {
      await recarregar()
    }
  } catch { message.error('Sem conexão. Tente de novo.') } finally { agindo.value = null }
}
async function recusar(c: ComprovanteFila) {
  agindo.value = c.id
  try {
    const r = await api.post(`/auth/plataforma/mensalidades/comprovantes/${c.id}/recusar`, { motivo: motivoRecusa.value.trim() })
    if (await falar(r, 'Comprovante recusado. A pessoa foi avisada.', 'Não foi possível recusar')) {
      recusando.value = null
      motivoRecusa.value = ''
      await recarregar()
    }
  } catch { message.error('Sem conexão. Tente de novo.') } finally { agindo.value = null }
}

// Clientes: em ordem alfabética, filtrados pela busca. Comparação sem
// acento e sem maiúscula ("jose" acha "José"); cliente sem nome vai para o fim.
const busca = ref('')
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim()
const clientesVisiveis = computed(() => {
  const termo = semAcento(busca.value)
  return [...(painel.value?.clientes ?? [])]
    .filter((c) => !termo || semAcento(c.alvo.nome ?? '').includes(termo))
    .sort((a, b) => (a.alvo.nome ? 0 : 1) - (b.alvo.nome ? 0 : 1) || (a.alvo.nome ?? '').localeCompare(b.alvo.nome ?? '', 'pt-BR', { sensitivity: 'base' }))
})

// Pagamentos de um cliente: os períodos vêm da API sob demanda; os
// comprovantes dele já estão no painel (inclusive os confirmados e recusados).
const chaveDe = (c: Cliente) => c.alvo.tipo + c.alvo.id
const historicoDe = ref<string | null>(null)
const carregandoHistorico = ref<string | null>(null)
const periodos = ref<Periodo[]>([])
const comprovantesDoCliente = ref<ComprovanteFila[]>([])
/** Os comprovantes do cliente cujo histórico está aberto (vêm junto com os períodos dele). */
const comprovantesDe = (c: Cliente) => (historicoDe.value === chaveDe(c) ? comprovantesDoCliente.value : [])
async function abrirHistorico(c: Cliente) {
  const k = chaveDe(c)
  if (historicoDe.value === k) { historicoDe.value = null; return }
  carregandoHistorico.value = k
  try {
    const r = await api.get(`/auth/plataforma/mensalidades/historico?${c.alvo.tipo === 'grupo' ? 'grupo_id' : 'usuario_id'}=${c.alvo.id}`)
    if (!r.ok) { message.error('Não foi possível carregar os pagamentos'); return }
    const h: { periodos: Periodo[]; comprovantes: ComprovanteFila[] } = await r.json()
    periodos.value = h.periodos
    comprovantesDoCliente.value = h.comprovantes
    historicoDe.value = k
  } catch { message.error('Sem conexão. Tente de novo.') } finally { carregandoHistorico.value = null }
}

const MESES = Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1} ${i === 0 ? 'mês' : 'meses'}`, value: i + 1 }))
const cortesiaDe = ref<string | null>(null)
const cortesiaMeses = ref(1)
const cortesiaMotivo = ref('')
function abrirCortesia(c: Cliente) {
  const k = c.alvo.tipo + c.alvo.id
  cortesiaDe.value = cortesiaDe.value === k ? null : k
  cortesiaMeses.value = 1
  cortesiaMotivo.value = ''
}
async function conceder(c: Cliente) {
  agindo.value = c.alvo.id
  try {
    const r = await api.post('/auth/plataforma/mensalidades/cortesia', {
      [c.alvo.tipo === 'grupo' ? 'grupo_id' : 'usuario_id']: c.alvo.id, meses: cortesiaMeses.value, motivo: cortesiaMotivo.value.trim() || null,
    })
    if (await falar(r, `Cortesia concedida a ${c.alvo.nome ?? 'cliente'}`, 'Não foi possível conceder a cortesia')) {
      cortesiaDe.value = null
      await recarregar()
    }
  } catch { message.error('Sem conexão. Tente de novo.') } finally { agindo.value = null }
}
</script>

<style scoped lang="sass">
.mp
  margin: 0 0 28px
  padding: 12px
  border: 1px solid rgba(128, 128, 128, 0.3)
  border-radius: 10px
  color: #fff
  text-align: left
  display: flex
  flex-direction: column
  gap: 10px

.mp-subtitulo
  font-weight: 600
  font-size: 0.95rem

.mp-sub
  color: #999
  font-size: 0.8rem
  line-height: 1.4

.mp-aviso
  margin: 0
  color: #f5b350
  font-size: 0.85rem

.mp-cartoes
  display: grid
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr))
  gap: 8px

.mp-cartao
  display: flex
  flex-direction: column
  gap: 2px
  padding: 8px 10px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.05)
  strong
    font-size: 1.1rem
    font-variant-numeric: tabular-nums

.mp-rotulo
  font-size: 0.78rem
  opacity: 0.75

.mp-bloco
  display: flex
  flex-direction: column
  gap: 8px
  padding-top: 10px
  border-top: 1px dashed rgba(128, 128, 128, 0.3)

.mp-tabela
  display: flex
  flex-direction: column
  font-size: 0.85rem
  font-variant-numeric: tabular-nums

.mp-tr
  display: grid
  grid-template-columns: 0.8fr 1.2fr 1.2fr 1.2fr
  gap: 6px
  padding: 3px 0
  small
    opacity: 0.6

.mp-th
  font-size: 0.76rem
  opacity: 0.7

.mp-precos
  display: flex
  flex-wrap: wrap
  align-items: flex-end
  gap: 10px

.mp-campo
  display: flex
  flex-direction: column
  gap: 4px
  font-size: 0.8rem
  flex: 1 1 140px
  min-width: 0

.mp-item
  display: flex
  flex-direction: column
  gap: 6px
  padding: 8px 10px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.04)

.mp-item-topo
  display: flex
  flex-wrap: wrap
  align-items: center
  gap: 6px
  font-size: 0.92rem
  strong
    overflow-wrap: anywhere

.mp-acoes, .mp-recusa, .mp-cortesia
  display: flex
  flex-wrap: wrap
  gap: 8px
  align-items: center

.mp-recusa > :first-child, .mp-cortesia > .n-input
  flex: 1 1 180px
  min-width: 0

.mp-paginas
  align-self: center

.mp-cortesia-meses
  width: 120px

.mp-forte
  font-weight: 600

.mp-historico
  display: flex
  flex-direction: column
  gap: 6px
  padding-top: 6px
  border-top: 1px dashed rgba(128, 128, 128, 0.3)

.mp-periodo-comprovante
  display: flex
  flex-direction: column
  gap: 4px
  margin-top: 6px

.mp-periodo
  display: flex
  flex-wrap: wrap
  align-items: center
  gap: 6px
  font-size: 0.85rem
</style>
