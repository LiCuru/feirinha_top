<template>
    <section class="resumo-total" :aria-label="titulo">
        <header>
            <h2>
                <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                    <path d="M1 10h4v6H1zM7 6h4v10H7zM13 2h4v14h-4z" />
                </svg>
                {{ titulo }}
            </h2>
            <span v-if="periodo" class="resumo-periodo">{{ periodo }}</span>
            <span v-else>Todo o período</span>
        </header>
        <div class="resumo-valores" :class="{ 'valores-longos': colunas.some(c => brl(c.valor).length > 10) }">
            <div v-for="c in colunas" :key="c.rotulo" class="resumo-col" :class="{ principal: c.principal }">
                <span class="resumo-cap">{{ c.rotulo }}</span>
                <strong :class="c.cor">{{ brl(c.valor) }}</strong>
            </div>
        </div>
        <footer v-if="$slots.default"><slot /></footer>
    </section>
</template>

<script setup lang="ts">
import { brl } from './formatos'

defineProps<{
    titulo: string
    periodo: string
    colunas: { rotulo: string; valor: number; cor?: 'val-gasto' | 'val-earn'; principal?: boolean }[]
}>()
</script>

<style scoped>
.resumo-total {
    container-type: inline-size;
    margin: 0 0 14px;
    overflow: hidden;
    font-family: var(--janela-fonte);
}
header, h2 {
    display: flex;
    align-items: center;
    gap: 6px;
}
header {
    flex-wrap: wrap;
    justify-content: space-between;
    padding: 10px 12px;
    border-bottom: 1px dashed var(--janela-borda);
    color: #c1c9cb;
    background: var(--janela-rodape);
    font-size: .75rem;
}
h2 {
    margin: 0;
    font-size: .94rem;
    font-weight: 600;
    letter-spacing: -.035em;
    color: var(--janela-destaque);
}
.resumo-valores {
    display: flex;
    flex-wrap: wrap;
    padding: 8px;
    gap: 4px;
}
.resumo-col {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 10px 4px;
    border-radius: 7px;
}
.principal { background: color-mix(in srgb, var(--janela-destaque) 8%, transparent); }
.resumo-cap {
    color: #c1c9cb;
    text-transform: uppercase;
    font-size: .74rem;
}
strong {
    font-size: clamp(.9rem, 4.25cqi, 1.2rem);
    letter-spacing: -.04em;
    white-space: nowrap;
}
.val-gasto { color: #ff7a7a; }
.val-earn { color: #63e2b7; }
footer {
    padding: 8px 12px;
    border-top: 1px dashed var(--janela-borda);
    font: .85rem "IBM Plex Sans", sans-serif;
    text-align: center;
}
@container (max-width: 440px) {
    .valores-longos .resumo-col { flex-basis: 100%; flex-direction: row; justify-content: space-between; padding: 6px 8px; }
}
@container (max-width: 330px) {
    .resumo-col { flex-basis: 100%; flex-direction: row; justify-content: space-between; padding: 6px 8px; }
}
</style>
