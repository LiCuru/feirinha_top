<template>
  <!--
    Confirmação automática de Pix pelo banco de quem vende (2026-10-21).
    A pessoa (ou o grupo) liga a própria conta com API Pix — hoje a Efí — e,
    a partir daí, a cobrança de cada pedido nasce no banco dela e o pagamento
    é confirmado pelo banco: sem comprovante, sem baixa manual. O dinheiro
    continua indo direto para a conta dela; a plataforma só automatiza o que
    ela faria no app do banco. Mesma caixa no perfil e nos dados do grupo.
    2026-10-22: e também em /financeiro, como a conta da PLATAFORMA — a que
    recebe a MENSALIDADE de quem vende (prop `plataforma`): a cobrança da
    assinatura nasce nela e é confirmada pelo banco, igual a um pedido.

    Segurança na tela: os segredos nunca voltam do servidor (só os 4 últimos
    caracteres do Client ID); salvar, ativar e desligar pedem a senha.
  -->
  <div class="cb-caixa" :class="'cb-' + estado" data-testid="conta-bancaria-pix">
    <div class="cb-cabeca">
      <span class="cb-titulo">Confirmação automática pelo banco</span>
      <n-tag size="small" round :type="tagType">{{ tagTexto }}</n-tag>
    </div>

    <p v-if="carregando" class="cb-linha">Carregando…</p>

    <template v-else-if="!dto?.disponivel">
      <p class="cb-linha">{{ dto?.motivo ?? 'Indisponível neste servidor.' }}</p>
    </template>

    <template v-else>
      <!-- Sem conta: explica e convida. -->
      <template v-if="!dto.conta">
        <template v-if="plataforma">
          <p class="cb-linha" data-test="cb-plataforma-intro">
            Sem esta conta <strong>ninguém consegue pagar a mensalidade</strong>: a cobrança de cada
            assinatura nasce aqui, no banco da plataforma, e é o banco que confirma o Pix — igual ao
            pagamento de um pedido, sem comprovante e sem conferir extrato.
          </p>
          <p class="cb-linha cb-sub">
            Precisa de uma conta com API Pix (hoje: Efí). A Efí cobra <strong>1,19% por Pix recebido
            pela API</strong> (QR dinâmico), sem mensalidade; consultar a cobrança e receber o aviso
            (webhook) não custam nada — a tarifa é só sobre o Pix que entra. Tabela pública de 2026;
            confirme no contrato da conta.
          </p>
        </template>
        <template v-else>
          <p class="cb-linha">
            Hoje cada venda {{ alvoGrupo ? 'do grupo' : 'sua' }} espera o comprovante e a sua baixa. Ligando uma conta
            com API Pix, o banco avisa a Feirinha quando o Pix cai e o pedido é confirmado sozinho.
            O dinheiro continua indo direto para a conta {{ alvoGrupo ? 'do grupo' : 'sua' }}.
          </p>
          <p class="cb-linha cb-sub">
            Serve para quem vende com frequência. Precisa de uma conta no banco com API (hoje: Efí) —
            o banco cobra uma tarifa pequena por Pix recebido pela API.
          </p>
        </template>
        <n-button v-if="canManage" type="primary" ghost size="small" class="cb-cta" data-test="cb-conectar" @click="abrirForm">
          Ligar conta do banco
        </n-button>
      </template>

      <!-- Com conta: situação + ações. -->
      <template v-else>
        <p class="cb-linha">
          <strong>{{ dto.conta.banco_rotulo }}</strong>
          <span v-if="dto.conta.ambiente === 'homologacao'" class="cb-sub"> (ambiente de testes do banco)</span>
          · chave <strong>{{ dto.conta.chave_pix }}</strong>
          · Client ID …{{ dto.conta.client_id_final }}
        </p>
        <p v-if="dto.conta.status === 'ativa'" class="cb-linha">
          Ativa desde {{ formatData(dto.conta.webhook_registrado_em) }}:
          {{ plataforma ? 'as mensalidades são cobradas nesta conta e confirmadas pelo banco.' : `os pedidos ${alvoGrupo ? 'do grupo' : 'seus'} são confirmados pelo banco.` }}
        </p>
        <p v-else class="cb-linha cb-aviso">
          Credenciais salvas, mas ainda não testadas. Toque em <strong>Testar e ativar</strong>.
        </p>
        <p v-if="dto.conta.ultimo_erro" class="cb-linha cb-aviso">
          Último problema ({{ formatData(dto.conta.ultimo_erro_em) }}): {{ dto.conta.ultimo_erro }}
        </p>

        <ul v-if="etapas.length" class="cb-etapas" data-test="cb-etapas">
          <li v-for="e in etapas" :key="e.etapa" :class="e.ok ? 'ok' : 'falha'">
            <span class="cb-etapa-icone">{{ e.ok ? '✓' : '✕' }}</span>
            <span><strong>{{ e.etapa }}</strong> — {{ e.detalhe }}</span>
          </li>
        </ul>

        <n-space v-if="canManage" class="cb-acoes" size="small">
          <n-button type="primary" ghost size="small" :loading="ativando" :disabled="ocupado" data-test="cb-ativar" @click="pedirSenha('ativar')">
            {{ dto.conta.status === 'ativa' ? 'Testar de novo' : 'Testar e ativar' }}
          </n-button>
          <n-button tertiary size="small" :disabled="ocupado" data-test="cb-trocar" @click="abrirForm">Trocar credenciais</n-button>
          <n-button type="error" ghost size="small" :disabled="ocupado" data-test="cb-desligar" @click="pedirSenha('remover')">Desligar</n-button>
        </n-space>
      </template>
    </template>

    <!-- Formulário de credenciais -->
    <n-modal v-model:show="showForm" :mask-closable="false" :closable="false">
      <n-card style="width: 560px; max-width: 96vw" title="Ligar conta do banco" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <n-space vertical size="large">
          <n-collapse v-model:expanded-names="guiaAberto">
            <n-collapse-item :title="bancoAtual?.simulador ? 'Como funciona o banco de mentira' : `Como criar a aplicação na ${bancoAtual?.rotulo ?? 'Efí'}`" name="guia">
              <ol class="cb-guia" data-test="cb-guia">
                <li v-for="(p, i) in bancoAtual?.guia.passos ?? []" :key="i">{{ p }}</li>
              </ol>
              <a v-if="bancoAtual?.guia.urlPainel" :href="bancoAtual.guia.urlPainel" target="_blank" rel="noopener">Abrir o painel do banco</a>
            </n-collapse-item>
          </n-collapse>

          <n-alert v-if="bancoAtual?.simulador" type="warning" :show-icon="true" data-test="cb-aviso-simulador">
            Banco de mentira: só para testar a jornada. Nenhum dinheiro anda e ele não existe em produção.
          </n-alert>
          <n-alert v-else type="info" :show-icon="true">
            Crie a aplicação no banco <strong>sem</strong> a permissão de enviar Pix. A Feirinha recusa
            credenciais que podem mover dinheiro — assim, mesmo vazadas, elas não tiram nada da conta.
          </n-alert>

          <n-form ref="formRef" :model="form" :rules="regras" label-placement="top">
            <n-form-item label="Banco" path="banco">
              <n-select v-model:value="form.banco" :options="bancoOptions" data-test="cb-banco" />
            </n-form-item>
            <n-form-item v-if="ehDev" label="Ambiente" path="ambiente">
              <n-select v-model:value="form.ambiente" :options="ambienteOptions" />
            </n-form-item>
            <n-form-item :label="`Chave Pix da conta no ${bancoAtual?.rotulo ?? 'banco'}`" path="chave_pix">
              <n-input v-model:value="form.chave_pix" placeholder="A chave cadastrada NESSE banco" maxlength="77" data-test="cb-chave" />
            </n-form-item>
            <n-form-item label="Client ID" path="client_id">
              <n-input v-model:value="form.client_id" placeholder="Client_Id_…" maxlength="200" data-test="cb-client-id" />
            </n-form-item>
            <n-form-item label="Client Secret" path="client_secret">
              <n-input v-model:value="form.client_secret" type="password" show-password-on="click" placeholder="Client_Secret_…" maxlength="200" data-test="cb-client-secret" />
            </n-form-item>
            <template v-if="exigeCertificado">
              <n-form-item :label="dto?.conta && dto.conta.banco === form.banco ? 'Certificado (.p12) — deixe vazio para manter o atual' : 'Certificado (.p12)'" path="certificado">
                <input type="file" :accept="aceitaCertificado" data-test="cb-certificado" @change="onArquivo" />
              </n-form-item>
              <n-form-item label="Senha do certificado (quase sempre vazia)" path="certificado_senha">
                <n-input v-model:value="form.certificado_senha" type="password" show-password-on="click" maxlength="200" />
              </n-form-item>
            </template>
            <n-form-item label="Sua senha na Feirinha" path="senha">
              <n-input v-model:value="form.senha" type="password" show-password-on="click" placeholder="Confirma que é você" data-test="cb-senha" @keyup.enter="salvar" />
            </n-form-item>
          </n-form>
          <n-alert v-if="erro" type="error" :title="erro" closable @close="erro = null" />
          <n-space justify="end">
            <n-button :disabled="salvando" @click="fecharForm">Cancelar</n-button>
            <n-button type="primary" :loading="salvando" data-test="cb-salvar" @click="salvar">Salvar e testar</n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-modal>

    <!-- Senha para ativar / desligar -->
    <n-modal v-model:show="showSenha" :mask-closable="false" :closable="false">
      <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
        <n-space vertical size="large">
          <n-alert v-if="acaoSenha === 'remover'" type="warning" :show-icon="true">
            {{ plataforma
              ? 'As credenciais serão apagadas e o aviso do banco, desligado. Ninguém consegue pagar a mensalidade até ligar outra conta.'
              : 'As credenciais serão apagadas e o aviso do banco, desligado. Os pedidos voltam ao comprovante.' }}
          </n-alert>
          <n-form-item label="Sua senha" :show-feedback="false">
            <n-input v-model:value="senhaAcao" type="password" show-password-on="click" data-test="cb-senha-acao" @keyup.enter="confirmarAcao" />
          </n-form-item>
          <n-alert v-if="erro" type="error" :title="erro" closable @close="erro = null" />
          <n-space justify="end">
            <n-button :disabled="ocupado" @click="showSenha = false; senhaAcao = ''; erro = null">Cancelar</n-button>
            <n-button :type="acaoSenha === 'remover' ? 'error' : 'primary'" :loading="ocupado" data-test="cb-confirmar-acao" @click="confirmarAcao">
              {{ acaoSenha === 'remover' ? 'Desligar' : 'Testar e ativar' }}
            </n-button>
          </n-space>
        </n-space>
      </n-card>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { NAlert, NButton, NCard, NCollapse, NCollapseItem, NForm, NFormItem, NInput, NModal, NSelect, NSpace, NTag, useMessage, type FormInst, type FormRules } from 'naive-ui'
import { api } from '../utils/api'

export interface ContaBancariaDto {
  banco: string
  banco_rotulo: string
  ambiente: 'producao' | 'homologacao'
  chave_pix: string
  client_id_final: string | null
  certificado_nome: string | null
  status: 'pendente' | 'ativa'
  webhook_registrado_em: string | null
  ultimo_teste_em: string | null
  ultimo_erro: string | null
  ultimo_erro_em: string | null
}
export interface BancoInfo { id: string; rotulo: string; certificado: 'p12' | 'pem' | 'nenhum'; simulador?: boolean; guia: { passos: string[]; urlPainel: string | null } }
export interface SituacaoContaBancaria { disponivel: boolean; motivo: string | null; conta: ContaBancariaDto | null; bancos: BancoInfo[] }
interface Etapa { etapa: string; ok: boolean; detalhe: string }

const props = defineProps<{
  /** Grupo dono da conta; ausente = a conta da própria pessoa. */
  grupoId?: string | null
  /** A conta da PLATAFORMA (recebe a mensalidade) — rota /auth/financeiro/conta-bancaria. */
  plataforma?: boolean
  canManage: boolean
}>()
const emit = defineEmits<{ (e: 'mudou', dto: SituacaoContaBancaria): void }>()

const message = useMessage()
const ehDev = import.meta.env.DEV === true
const base = computed(() => props.plataforma ? '/auth/financeiro/conta-bancaria' : props.grupoId ? `/auth/grupos/${props.grupoId}/conta-bancaria` : '/auth/conta-bancaria')
const alvoGrupo = computed(() => !!props.grupoId)

const dto = ref<SituacaoContaBancaria | null>(null)
const carregando = ref(true)
const etapas = ref<Etapa[]>([])
const erro = ref<string | null>(null)

const estado = computed(() => !dto.value?.disponivel ? 'indisponivel' : !dto.value.conta ? 'nenhuma' : dto.value.conta.status)
const tagType = computed(() => estado.value === 'ativa' ? 'success' : estado.value === 'pendente' ? 'warning' : 'default')
const tagTexto = computed(() => ({ ativa: 'ativa', pendente: 'a testar', nenhuma: 'desligada', indisponivel: 'indisponível' } as Record<string, string>)[estado.value] ?? '')

async function carregar() {
  carregando.value = true
  try {
    const r = await api.get(base.value)
    if (r.ok) { dto.value = await r.json(); emit('mudou', dto.value!) }
    else dto.value = { disponivel: false, motivo: 'Não foi possível carregar.', conta: null, bancos: [] }
  } catch { dto.value = { disponivel: false, motivo: 'Erro de conexão', conta: null, bancos: [] } }
  finally { carregando.value = false }
}
onMounted(carregar)
watch(() => props.grupoId, carregar)

// ── Formulário ──────────────────────────────────────────────────────────────
const showForm = ref(false)
const formRef = ref<FormInst | null>(null)
const arquivo = ref<File | null>(null)
const salvando = ref(false)
const form = ref({ banco: 'efi', ambiente: 'producao', chave_pix: '', client_id: '', client_secret: '', certificado_senha: '', senha: '' })
const bancoAtual = computed(() => dto.value?.bancos.find((b) => b.id === form.value.banco) ?? dto.value?.bancos[0] ?? null)
/** O guia abre sozinho para o banco de mentira (é curto e explica as regras de brinquedo). */
const guiaAberto = ref<string[]>([])
watch(() => bancoAtual.value?.id, () => { if (bancoAtual.value?.simulador) guiaAberto.value = ['guia'] })
const bancoOptions = computed(() => (dto.value?.bancos ?? []).map((b) => ({ label: b.rotulo, value: b.id })))
const ambienteOptions = [
  { label: 'Produção (conta de verdade)', value: 'producao' },
  { label: 'Homologação (sandbox do banco, só testes)', value: 'homologacao' },
]
const aceitaCertificado = computed(() => bancoAtual.value?.certificado === 'pem' ? '.pem' : '.p12,.pfx,.pem')
/** Banco sem mTLS (o de mentira) não pede certificado. */
const exigeCertificado = computed(() => bancoAtual.value?.certificado !== 'nenhum')
const regras: FormRules = {
  chave_pix: [{ required: true, message: 'Informe a chave Pix da conta no banco', trigger: 'blur' }],
  client_id: [{ required: true, min: 8, message: 'Cole o Client ID da aplicação', trigger: 'blur' }],
  client_secret: [{ required: true, min: 8, message: 'Cole o Client Secret da aplicação', trigger: 'blur' }],
  senha: [{ required: true, message: 'Informe sua senha', trigger: 'blur' }],
}
function abrirForm() {
  erro.value = null
  etapas.value = []
  form.value = {
    banco: dto.value?.conta?.banco ?? dto.value?.bancos[0]?.id ?? 'efi',
    ambiente: dto.value?.conta?.ambiente ?? 'producao',
    chave_pix: dto.value?.conta?.chave_pix ?? '',
    client_id: '', client_secret: '', certificado_senha: '', senha: '',
  }
  arquivo.value = null
  guiaAberto.value = bancoAtual.value?.simulador ? ['guia'] : []
  showForm.value = true
}
function fecharForm() { showForm.value = false; form.value.senha = ''; form.value.client_secret = ''; erro.value = null }
function onArquivo(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0] ?? null
  arquivo.value = f
}
async function salvar() {
  erro.value = null
  try { await formRef.value?.validate() } catch { return }
  const mantemCertificado = !!dto.value?.conta && dto.value.conta.banco === form.value.banco
  if (exigeCertificado.value && !arquivo.value && !mantemCertificado) { erro.value = 'Envie o arquivo do certificado (.p12) gerado no painel do banco'; return }
  salvando.value = true
  try {
    const fd = new FormData()
    for (const k of ['banco', 'ambiente', 'chave_pix', 'client_id', 'client_secret', 'certificado_senha', 'senha'] as const) fd.append(k, form.value[k])
    if (exigeCertificado.value && arquivo.value) fd.append('certificado', arquivo.value, arquivo.value.name)
    const r = await api.putForm(base.value, fd)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { erro.value = data?.error ?? 'Não foi possível salvar'; return }
    const senha = form.value.senha
    showForm.value = false
    form.value.client_secret = ''; form.value.senha = ''
    await carregar()
    message.success('Credenciais salvas. Testando a conexão…')
    await ativar(senha)
  } catch { erro.value = 'Erro de conexão' }
  finally { salvando.value = false }
}

// ── Ativar / desligar (com senha) ───────────────────────────────────────────
const showSenha = ref(false)
const senhaAcao = ref('')
const acaoSenha = ref<'ativar' | 'remover'>('ativar')
const ativando = ref(false)
const removendo = ref(false)
const ocupado = computed(() => ativando.value || removendo.value || salvando.value)
function pedirSenha(acao: 'ativar' | 'remover') { acaoSenha.value = acao; senhaAcao.value = ''; erro.value = null; showSenha.value = true }
async function confirmarAcao() {
  if (!senhaAcao.value) { erro.value = 'Informe sua senha'; return }
  const senha = senhaAcao.value
  if (acaoSenha.value === 'ativar') { const ok = await ativar(senha); if (ok !== null) { showSenha.value = false; senhaAcao.value = '' } }
  else { const ok = await remover(senha); if (ok) { showSenha.value = false; senhaAcao.value = '' } }
}
/** Devolve true/false com o resultado da ativação, ou null se nem chegou a rodar (senha errada, conexão). */
async function ativar(senha: string): Promise<boolean | null> {
  ativando.value = true
  erro.value = null
  try {
    const r = await api.post(`${base.value}/ativar`, { senha })
    const data = await r.json().catch(() => ({}))
    if (r.status === 200 || r.status === 422) {
      etapas.value = data.etapas ?? []
      await carregar()
      if (data.ok) message.success(props.plataforma ? 'Conta ativada: as mensalidades passam a ser confirmadas pelo banco.' : 'Conta ativada: os pedidos passam a ser confirmados pelo banco.')
      else message.warning('A ativação não passou — veja as etapas.')
      return !!data.ok
    }
    erro.value = data?.error ?? 'Não foi possível testar'
    return null
  } catch { erro.value = 'Erro de conexão'; return null }
  finally { ativando.value = false }
}
async function remover(senha: string): Promise<boolean> {
  removendo.value = true
  erro.value = null
  try {
    const r = await api.delete(base.value, { body: JSON.stringify({ senha }) })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { erro.value = data?.error ?? 'Não foi possível desligar'; return false }
    etapas.value = []
    await carregar()
    message.success(props.plataforma ? 'Conta desligada. Ninguém consegue pagar a mensalidade até ligar outra.' : 'Conta desligada. Os pedidos voltam ao comprovante.')
    return true
  } catch { erro.value = 'Erro de conexão'; return false }
  finally { removendo.value = false }
}

function formatData(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR')
}
</script>

<style scoped lang="scss">
.cb-caixa {
  border: 1px solid var(--borda-sutil, rgba(255, 255, 255, 0.12));
  border-radius: 10px;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.03);
}
.cb-cabeca { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.cb-titulo { font-weight: 600; }
.cb-linha { margin: 4px 0; font-size: 0.9rem; line-height: 1.4; }
.cb-sub { opacity: 0.75; font-size: 0.82rem; }
.cb-aviso { color: #f0a020; }
.cb-cta { margin-top: 6px; }
.cb-acoes { margin-top: 8px; }
.cb-etapas {
  list-style: none; padding: 0; margin: 8px 0 0;
  li { display: flex; gap: 8px; font-size: 0.85rem; margin: 4px 0; }
  li.ok .cb-etapa-icone { color: #18a058; }
  li.falha .cb-etapa-icone { color: #d03050; }
}
.cb-guia { padding-left: 18px; font-size: 0.88rem; li { margin: 4px 0; } }
input[type="file"] { font-size: 0.85rem; }
</style>
