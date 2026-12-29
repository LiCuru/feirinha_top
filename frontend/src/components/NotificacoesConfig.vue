<template>
  <!--
    Seção Notificações das Configurações (2026-11-23) — liga e desliga os
    avisos (push) NESTE aparelho. O push é por navegador: quem usa celular e
    computador decide em cada um. Até aqui só dava para ligar, pelos convites
    do Mercado; desligar exigia mexer nas configurações do navegador.
    Quatro estados:
      • ligado / desligado → a chave resolve;
      • bloqueado no navegador → só o navegador desfaz; a tela explica onde;
      • navegador sem push (iPhone fora do app instalado, navegador interno
        do Instagram) → explica o que fazer.
    O pedido de permissão sai do toque na chave, nunca sozinho.
  -->
  <n-card class="perfil-card" size="small" data-test="notificacoes-config">
    <div class="notif-linha">
      <div class="notif-texto">
        <h3 class="notif-titulo">Notificações neste aparelho</h3>
        <span class="notif-estado" data-test="notificacoes-estado">{{ textoEstado }}</span>
      </div>
      <n-switch
        v-if="estado === 'ligado' || estado === 'desligado'"
        :value="estado === 'ligado'"
        :loading="mudando"
        :disabled="mudando"
        aria-label="Notificações neste aparelho"
        data-test="notificacoes-chave"
        @update:value="mudar"
      />
    </div>
    <AvisoConfiguracao v-if="textoAjuda" tipo="avisos" class="notif-ajuda" data-test="notificacoes-ajuda"
      :tom="estado === 'ligado' ? 'sucesso' : estado === 'bloqueado' ? 'atencao' : 'info'">
      {{ textoAjuda }}
    </AvisoConfiguracao>
  </n-card>
</template>

<script setup lang="ts">
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import { computed, onMounted, ref } from 'vue'
import { NCard, NSwitch, useMessage } from 'naive-ui'
import { ativarPush, desativarPush, pushAtivoNesteAparelho, pushPermissao } from '../utils/push'

type Estado = 'carregando' | 'ligado' | 'desligado' | 'bloqueado' | 'sem_suporte'

const message = useMessage()
const estado = ref<Estado>('carregando')
const mudando = ref(false)

async function ler() {
  const perm = pushPermissao()
  if (perm === 'unsupported') { estado.value = 'sem_suporte'; return }
  if (perm === 'denied') { estado.value = 'bloqueado'; return }
  estado.value = (await pushAtivoNesteAparelho()) ? 'ligado' : 'desligado'
}
onMounted(ler)

const textoEstado = computed(() => ({
  carregando: 'Verificando…',
  ligado: 'Ativadas',
  desligado: 'Desativadas',
  bloqueado: 'Bloqueadas no navegador',
  sem_suporte: 'Este navegador não recebe notificações',
}[estado.value]))

const textoAjuda = computed(() => ({
  carregando: '',
  ligado: 'Avisos de compras e vendas mesmo com o app fechado. Sem som das 21h às 7h.',
  desligado: 'Os avisos de compras e vendas continuam no sino.',
  bloqueado: 'Abra as configurações do site no navegador e permita as notificações.',
  sem_suporte: 'Abra a Feirinha no navegador. No iPhone, use o Safari e toque em Compartilhar → Adicionar à Tela de Início.',
}[estado.value]))

async function mudar(ligar: boolean) {
  if (mudando.value) return
  mudando.value = true
  try {
    if (ligar) {
      const r = await ativarPush()
      if (r === 'ok') message.success('Notificações ativadas neste aparelho.')
      else if (r === 'negado') message.warning('O navegador não deu a permissão.')
      else message.error('Não foi possível ativar as notificações agora.')
    } else {
      await desativarPush()
      message.success('Notificações desativadas neste aparelho.')
    }
    // O estado mostrado é sempre o que o navegador diz depois da ação.
    await ler()
  } finally { mudando.value = false }
}
</script>

<style scoped lang="sass">
.notif-linha
  display: flex
  align-items: center
  justify-content: space-between
  gap: 12px

.notif-texto
  display: flex
  flex-direction: column
  text-align: left
  min-width: 0

.notif-estado
  font-size: 0.9rem
  opacity: 0.8

.notif-ajuda
  margin-top: 12px
</style>
