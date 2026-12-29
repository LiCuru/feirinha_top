<template>
  <div class="aviso-configuracao" :class="tom" :role="tom === 'erro' ? 'alert' : 'note'">
    <span class="icone" aria-hidden="true"><component :is="icones[tipo]" /></span>
    <div class="texto">
      <strong v-if="titulo" class="titulo">{{ titulo }}</strong>
      <div><slot /></div>
      <details v-if="detalhes">
        <summary>{{ detalhes }}</summary>
        <div class="detalhes"><slot name="detalhes" /></div>
      </details>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  AlertCircleOutline, CheckmarkCircleOutline, CloudDownloadOutline,
  InformationCircleOutline, LocationOutline, LockClosedOutline, MailOutline,
  NotificationsOutline, ReceiptOutline, ShieldCheckmarkOutline, TrashOutline, WalletOutline,
} from '@vicons/ionicons5'

const icones = {
  email: MailOutline, carteira: WalletOutline, info: InformationCircleOutline,
  alerta: AlertCircleOutline, seguro: ShieldCheckmarkOutline, local: LocationOutline,
  fiscal: ReceiptOutline, senha: LockClosedOutline, avisos: NotificationsOutline,
  dados: CloudDownloadOutline, apagar: TrashOutline, ok: CheckmarkCircleOutline,
}

withDefaults(defineProps<{
  tipo?: keyof typeof icones
  tom?: 'info' | 'sucesso' | 'atencao' | 'perigo' | 'erro'
  titulo?: string
  detalhes?: string
}>(), { tipo: 'info', tom: 'info' })
</script>

<style scoped>
.aviso-configuracao {
  --cor-aviso: #9dcbff;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--cor-aviso) 22%, transparent);
  background: color-mix(in srgb, var(--cor-aviso) 7%, var(--janela-rodape, #14161a));
  color: #e1e6ea;
  font-size: .85rem;
  line-height: 1.48;
  text-align: left;
  overflow-wrap: anywhere;
}
.sucesso { --cor-aviso: #89e7bc; }
.atencao { --cor-aviso: #ffd18d; }
.perigo, .erro { --cor-aviso: #ffa5a7; }
.icone {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 10px;
  color: var(--cor-aviso);
  background: color-mix(in srgb, currentColor 11%, transparent);
}
.icone svg { width: 19px; height: 19px; }
.texto { min-width: 0; flex: 1; align-self: center; }
.titulo, :slotted(strong) { color: var(--cor-aviso); font-weight: 600; }
.titulo { display: block; margin-bottom: 3px; font-size: .9rem; }
:slotted(p) { margin: 0; }
.texto :deep(p + p) { margin-top: 4px; }
summary {
  color: var(--cor-aviso);
  cursor: pointer;
  font-size: .81rem;
  font-weight: 600;
  padding: 8px 0;
  margin-bottom: -6px;
}
summary:focus-visible { outline: 2px solid currentColor; border-radius: 4px; }
.detalhes { margin-top: 6px; color: #c8d2da; }
@media (max-width: 360px) {
  .aviso-configuracao { padding: 10px; gap: 8px; }
  .icone { width: 24px; height: 24px; border-radius: 8px; }
  .icone svg { width: 17px; height: 17px; }
}
</style>
