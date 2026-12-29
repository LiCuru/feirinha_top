<template>
  <div class="metodos" role="group" aria-label="Tipo de entrega">
    <button v-for="opcao in opcoes" :key="opcao.value ?? 'todas'" type="button"
      :aria-pressed="metodo === opcao.value" @click="metodo = metodo === opcao.value ? null : opcao.value">
      <strong>{{ opcao.count }}</strong>
      {{ opcao.value === null ? 'Todas' : opcao.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
type Metodo = 'local' | 'correios' | 'retirada' | null
const metodo = defineModel<Metodo>({ required: true })
defineProps<{ opcoes: { label: string; value: Metodo; count: number }[] }>()
</script>

<style scoped>
.metodos { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
button {
  background: #ffffff05; color: #c5cfd1; border: 1px solid #ffffff1f; border-radius: 10px;
  padding: 10px 0; font-size: clamp(.76rem, 3.6vw, .87rem); line-height: 1.3; cursor: pointer;
}
strong { display: block; font: 600 1.22rem/1.2 var(--janela-fonte); margin-bottom: 4px; color: #fff; }
button:hover { border-color: #ffffff55; }
button[aria-pressed=true] {
  background: color-mix(in srgb, var(--janela-destaque) 10%, transparent);
  color: var(--janela-destaque); border-color: currentColor;
}
button[aria-pressed=true] strong { color: inherit; }
@media (max-width: 360px) { .metodos { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
