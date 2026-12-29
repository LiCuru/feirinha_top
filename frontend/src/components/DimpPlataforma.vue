<template>
  <!--
    DIMP (2026-12-18) — a declaração mensal das vendas intermediadas, pedida
    pelas Fazendas estaduais (Convênio ICMS 134/16). Fica na aba Mensalidades
    por escolha dela: é tarefa de quem opera a plataforma. Substitui o antigo
    botão "CSV fiscal" da Moderação.
    A tela confere o mês (sem mostrar CPF de ninguém) e baixa um arquivo por
    estado. O arquivo traz CPF/CNPJ de quem vendeu e de quem comprou: baixar
    pede confirmação e o servidor registra quem baixou e quando.
    O que NÃO está provado está escrito na tela: o arquivo nunca passou pelo
    programa oficial da Fazenda, e a obrigação de entregar não foi confirmada.
  -->
  <section class="dimp" data-test="dimp">
    <div class="dimp-cabecalho">
      <h3 class="dimp-titulo">Declaração das vendas à Fazenda (DIMP)</h3>
      <n-button text class="dimp-ajuda-btn" title="Como funciona a DIMP?" aria-label="Como funciona a DIMP?" data-test="dimp-ajuda-abrir" @click="ajudaAberta = true">
        <n-icon :size="18">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M11,18H13V16H11V18M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,6A4,4 0 0,0 8,10H10A2,2 0 0,1 12,8A2,2 0 0,1 14,10C14,12 11,11.75 11,15H13C13,12.75 16,12.5 16,10A4,4 0 0,0 12,6Z" />
          </svg>
        </n-icon>
      </n-button>
    </div>
    <n-alert type="warning" :show-icon="false" data-test="dimp-aviso">
      <strong>Rascunho, ainda não conferido.</strong> Este arquivo segue o manual oficial (versão 10), mas nunca
      passou pelo programa da Fazenda que valida e envia (TED-TEF). Também não está confirmado se a Feirinha é
      obrigada a entregar esta declaração. Confirme com a advogada antes de enviar qualquer arquivo.
    </n-alert>

    <div class="dimp-linha">
      <n-date-picker v-model:value="mesTs" type="month" size="small" format="MM/yyyy" :clearable="false" style="max-width: 150px;" data-test="dimp-mes" />
      <n-button type="info" ghost size="small" :loading="conferindo" data-test="dimp-conferir" @click="conferir">Conferir o mês</n-button>
    </div>

    <template v-if="previa">
      <p class="dimp-resumo" data-test="dimp-resumo">
        <template v-if="previa.vendas > 0">
          Em {{ rotuloMes }} entram <strong>{{ previa.vendas }}</strong> venda(s), de {{ previa.vendedores }} vendedor(es),
          somando <strong>{{ dinheiro(previa.valor) }}</strong>.
        </template>
        <template v-else>Em {{ rotuloMes }} nenhuma venda entra na declaração: todos os estados recebem o arquivo "zerado".</template>
      </p>
      <p v-if="previa.fora_pelo_piso.vendas > 0" class="dimp-sub" data-test="dimp-piso">
        Ficaram de fora {{ previa.fora_pelo_piso.vendas }} venda(s) de {{ previa.fora_pelo_piso.vendedores }} pessoa(s) física(s)
        ({{ dinheiro(previa.fora_pelo_piso.valor) }}). O manual só pede as vendas de pessoa física que, no mês, recebeu
        {{ dinheiro(previa.piso.valor) }} ou mais <em>e</em> teve {{ previa.piso.quantidade }} vendas ou mais.
      </p>

      <n-alert v-if="previa.faltas_do_declarante.length" type="error" :show-icon="false" data-test="dimp-faltas">
        <strong>Faltam os dados de quem declara</strong> (ficam no arquivo de configuração do servidor, variáveis DIMP_*):
        <ul class="dimp-lista"><li v-for="f in previa.faltas_do_declarante" :key="f">{{ f }}</li></ul>
        Sem eles o arquivo sai com esses campos vazios e não é aceito.
      </n-alert>
      <n-alert v-if="previa.avisos.length" type="info" :show-icon="false" data-test="dimp-avisos">
        <ul class="dimp-lista"><li v-for="a in previa.avisos" :key="a">{{ a }}</li></ul>
      </n-alert>
      <p class="dimp-sub">Ambiente do arquivo: <strong>{{ previa.ambiente === 'producao' ? 'produção' : 'homologação (teste)' }}</strong>.</p>

      <div v-if="previa.estados_com_venda.length" class="dimp-estados" data-test="dimp-estados">
        <div class="dimp-subtitulo">Estados com venda</div>
        <div v-for="e in previa.estados_com_venda" :key="e.uf" class="dimp-estado">
          <span><strong>{{ e.uf }}</strong> — {{ e.vendas }} venda(s), {{ dinheiro(e.valor) }}</span>
          <n-button type="info" ghost size="small" :loading="baixando === e.uf" :data-test="'dimp-baixar-' + e.uf" @click="pedirDownload(e.uf)">Baixar arquivo</n-button>
        </div>
      </div>
      <div class="dimp-estados">
        <div class="dimp-subtitulo">Os outros estados (arquivo "zerado")</div>
        <div class="dimp-linha">
          <n-select v-model:value="ufZerada" :options="ufsSemVenda" size="small" placeholder="Estado" style="max-width: 130px;" data-test="dimp-uf-zerada" />
          <n-button type="info" ghost size="small" :disabled="!ufZerada" :loading="!!ufZerada && baixando === ufZerada" data-test="dimp-baixar-zerado" @click="ufZerada && pedirDownload(ufZerada)">Baixar arquivo</n-button>
        </div>
        <p class="dimp-sub">O manual pede um arquivo por estado, todo mês, mesmo sem venda.</p>
      </div>
    </template>

    <!--
      Pequeno manual (o "?" ao lado do título). O que está aqui vem do Manual
      de Orientação da DIMP, versão 10, e das escolhas registradas em D148.
      Mudou a regra no gerador (dimpLeiaute.ts)? Mude este texto junto.
    -->
    <n-modal v-model:show="ajudaAberta" :mask-closable="false" preset="card" title="Como funciona a DIMP" style="width: 92vw; max-width: 560px;" data-test="dimp-ajuda">
      <div class="dimp-ajuda">
        <p>
          A DIMP é a declaração mensal das vendas feitas por intermédio de um site. Ela é entregue à
          <strong>Secretaria da Fazenda de cada estado</strong> (não à Receita Federal).
        </p>

        <div class="dimp-subtitulo">Antes de tudo</div>
        <ul class="dimp-lista">
          <li>Não está confirmado se a Feirinha é obrigada a entregar. Quem responde é a advogada ou um contador.</li>
          <li>O arquivo exige o <strong>CNPJ de quem declara</strong>. Sem CNPJ, o arquivo sai inválido e não há o que enviar.</li>
          <li>Este arquivo nunca passou pelo programa da Fazenda. Na primeira vez, é provável que ele aponte erros a corrigir.</li>
        </ul>

        <div class="dimp-subtitulo">Quem entra na declaração</div>
        <ul class="dimp-lista">
          <li><strong>Quem vende com CNPJ:</strong> entra sempre, com todas as vendas pagas no mês.</li>
          <li>
            <strong>Quem vende com CPF:</strong> só entra se, no mês, recebeu <strong>{{ dinheiro(PISO_VALOR) }} ou mais</strong>
            <em>e</em> teve <strong>{{ PISO_QTD }} vendas ou mais</strong>. Precisa dos dois juntos.
          </li>
          <li>A conta é por CPF, somando o mês inteiro e todos os estados. Se a mesma pessoa vende sozinha e por um grupo cadastrado no CPF dela, soma tudo.</li>
        </ul>

        <div class="dimp-subtitulo">O que não entra</div>
        <ul class="dimp-lista">
          <li>Vendas de pessoa física abaixo desse piso.</li>
          <li>Pedidos cancelados ou com o dinheiro devolvido.</li>
          <li>Pedidos ainda não pagos. Vale a data do pagamento, no horário de Brasília.</li>
          <li>Vendas sem o CPF ou CNPJ de quem vendeu gravado no pedido (a tela avisa quando houver).</li>
        </ul>

        <div class="dimp-subtitulo">Para qual estado vai cada venda</div>
        <ul class="dimp-lista">
          <li>Para o estado de <strong>quem vende</strong>.</li>
          <li>Se quem compra é de outro estado, a venda vai <strong>também</strong> no arquivo do estado de destino.</li>
          <li>Estado sem nenhuma venda recebe o arquivo "zerado". O manual pede um arquivo por estado, todo mês.</li>
        </ul>

        <div class="dimp-subtitulo">Passo a passo, quando for entregar</div>
        <ol class="dimp-lista">
          <li>Preencher os dados de quem declara no arquivo de configuração do servidor (variáveis <code>DIMP_*</code>): CNPJ, nome, endereço, CEP, município, estado, responsável, telefone e e-mail.</li>
          <li>Quando for valer de verdade, pôr <code>DIMP_AMBIENTE=1</code>. Sem isso o arquivo sai marcado como teste (homologação).</li>
          <li>Aqui, escolher o mês, tocar em "Conferir o mês" e baixar o arquivo de cada estado.</li>
          <li>Abrir cada arquivo no <strong>TED-TEF</strong>, o programa do governo que confere, assina e envia. O sistema não envia nada sozinho.</li>
          <li>Prazo: até o último dia do mês seguinte ao das vendas.</li>
        </ol>

        <div class="dimp-subtitulo">Uma dúvida que muda a regra do CPF</div>
        <p>
          As vendas são declaradas aqui como "pagamento por outra estrutura", porque o Pix vai direto para quem vende.
          É nessa categoria que o piso da pessoa física vale. Se a Fazenda entender que são vendas de "E-commerce",
          o piso deixa de valer e <strong>todas</strong> as vendas de pessoa física entram. Vale perguntar a quem já entrega DIMP.
        </p>
        <p class="dimp-sub">Fonte: Manual de Orientação do Leiaute da DIMP, versão 10 (CONFAZ), em vigor desde 01/06/2026.</p>
      </div>
    </n-modal>

    <!-- Confirmação do download: ref-driven, para o Voltar do celular fechar. -->
    <n-modal v-model:show="confirmando" :mask-closable="false" preset="card" title="Baixar a DIMP?" style="width: 92vw; max-width: 440px;" data-test="dimp-confirmar">
      <p><strong>{{ ufPedida }}</strong> · {{ rotuloMes }}</p>
      <AvisoConfiguracao tipo="seguro" tom="atencao">
        O arquivo contém CPF e CNPJ de quem comprou e de quem vendeu. Guarde em local seguro. O download fica registrado.
      </AvisoConfiguracao>
      <template #footer>
        <div class="acoes-confirmacao">
          <n-button secondary @click="confirmando = false">Cancelar</n-button>
          <n-button type="primary" data-test="dimp-confirmar-sim" @click="baixar">Baixar</n-button>
        </div>
      </template>
    </n-modal>
  </section>
</template>

<script setup lang="ts">
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import { computed, ref } from 'vue'
import { NAlert, NButton, NDatePicker, NIcon, NModal, NSelect, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'

interface Previa {
  vendas: number; valor: number; vendedores: number
  fora_pelo_piso: { vendas: number; valor: number; vendedores: number }
  piso: { valor: number; quantidade: number }
  estados_com_venda: Array<{ uf: string; vendas: number; valor: number }>
  faltas_do_declarante: string[]
  ambiente: 'producao' | 'homologacao'
  avisos: string[]
}
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']

const message = useMessage()

// Piso da pessoa física, para o texto do manual. Os mesmos números do servidor
// (DIMP_PISO_PF_VALOR e DIMP_PISO_PF_QTD em API/src/services/fiscal/dimpLeiaute.ts).
const PISO_VALOR = 3375
const PISO_QTD = 30
const ajudaAberta = ref(false)
useBackButtonClose(ajudaAberta)

// Começa no mês passado: a declaração de um mês é entregue no mês seguinte.
const hoje = new Date()
const mesTs = ref<number>(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1).getTime())
const mesParam = computed(() => { const d = new Date(mesTs.value); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })
const rotuloMes = computed(() => { const [a, m] = mesParam.value.split('-'); return `${m}/${a}` })
const dinheiro = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const previa = ref<Previa | null>(null)
/** O mês da prévia que está na tela (o seletor pode ter mudado depois). */
const mesDaPrevia = ref('')
const conferindo = ref(false)
async function conferir() {
  conferindo.value = true
  try {
    const mes = mesParam.value
    const r = await api.get(`/auth/plataforma/dimp/previa?mes=${mes}`)
    if (!r.ok) { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Não foi possível conferir o mês'); return }
    previa.value = await r.json()
    mesDaPrevia.value = mes
    ufZerada.value = null
  } catch { message.error('Sem conexão. Tente de novo.') } finally { conferindo.value = false }
}

const ufZerada = ref<string | null>(null)
const ufsSemVenda = computed(() => {
  const com = new Set((previa.value?.estados_com_venda ?? []).map((e) => e.uf))
  return UFS.filter((u) => !com.has(u)).map((u) => ({ label: u, value: u }))
})

const confirmando = ref(false)
useBackButtonClose(confirmando)
const ufPedida = ref('')
const baixando = ref<string | null>(null)
function pedirDownload(uf: string) { ufPedida.value = uf; confirmando.value = true }
async function baixar() {
  const uf = ufPedida.value
  confirmando.value = false
  baixando.value = uf
  try {
    // Baixa o mês que foi conferido, não o que estiver no seletor agora.
    const r = await api.get(`/auth/plataforma/dimp/arquivo?mes=${mesDaPrevia.value}&uf=${uf}`)
    if (!r.ok) { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Não foi possível gerar o arquivo'); return }
    const zerado = !(previa.value?.estados_com_venda ?? []).some((e) => e.uf === uf)
    const nome = `DIMP_${uf}_${mesDaPrevia.value.replace('-', '')}${zerado ? '_zerado' : ''}.txt`
    const url = URL.createObjectURL(await r.blob())
    const a = document.createElement('a')
    a.href = url; a.download = nome; a.click()
    URL.revokeObjectURL(url)
  } catch { message.error('Sem conexão. Tente de novo.') } finally { baixando.value = null }
}
</script>

<style scoped lang="sass">
.dimp
  display: flex
  flex-direction: column
  gap: 10px
  margin-top: 28px
  padding-top: 18px
  border-top: 1px solid rgba(255, 255, 255, 0.14)

.dimp-cabecalho
  display: flex
  align-items: center
  gap: 6px

.dimp-ajuda-btn
  color: rgba(255, 255, 255, 0.6)
  flex-shrink: 0
  &:hover
    color: rgba(255, 255, 255, 0.9)

.dimp-ajuda
  display: flex
  flex-direction: column
  gap: 8px
  p
    margin: 0
  code
    font-size: 0.85em

.dimp-titulo
  margin: 0
  font-size: 1.05rem
  font-weight: 700

.dimp-subtitulo
  font-weight: 600
  font-size: 0.95rem

.dimp-linha
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap

.dimp-resumo
  margin: 0

.dimp-sub
  margin: 0
  font-size: 0.85rem
  opacity: 0.75

.dimp-lista
  margin: 4px 0
  padding-left: 18px

.dimp-estados
  display: flex
  flex-direction: column
  gap: 6px

.dimp-estado
  display: flex
  align-items: center
  justify-content: space-between
  gap: 8px
  flex-wrap: wrap
</style>
