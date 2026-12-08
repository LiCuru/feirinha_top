<template>
  <!--
    Aviso de quem vende (2026-12-07): a nota fiscal foi anexada a um pedido
    cujo frete foi cotado SEM seguro, e a etiqueta ainda não foi gerada. O
    Melhor Envio só aceita pacote com nota se o valor segurado for o valor da
    nota; o site põe o seguro sozinho, e por isso a etiqueta vai custar mais
    do que o frete cobrado. Aparece no card da venda e junto do botão "Gerar
    etiqueta", e leva às Configurações, já na parte do Melhor Envio.
  -->
  <div class="aviso-seguro" role="note" data-test="aviso-seguro-etiqueta" @click.stop>
    <strong>A etiqueta deste pedido vai custar mais do que o frete cobrado.</strong>
    <span>
      O frete foi cobrado sem seguro, e este pedido tem nota fiscal. O Melhor
      Envio recusa a etiqueta de um pacote com nota se o valor segurado não
      for o valor da nota ("O valor segurado deve ser o mesmo da nota
      fiscal"). Por isso a etiqueta sai com seguro, e a diferença fica com
      quem vende.
    </span>
    <!-- Pedido anterior ao seguro: não há o que configurar, os novos já
         saem com o seguro no frete (ou com a escolha de quem vende). -->
    <span v-if="anterior" data-test="aviso-seguro-anterior">
      Este pedido é de antes de o frete incluir o seguro. Nos pedidos novos
      isso não acontece se o seguro do despacho estiver ligado:
      <router-link :to="destino" class="aviso-seguro-link" data-test="aviso-seguro-link">conferir nas Configurações, no Melhor Envio</router-link>.
    </span>
    <span v-else>
      Para não ter esse prejuízo nos próximos pedidos, ligue o seguro do
      despacho:
      <router-link :to="destino" class="aviso-seguro-link" data-test="aviso-seguro-link">abrir as Configurações, no Melhor Envio</router-link>.
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** Venda de grupo: as Configurações são as do grupo. */
  grupoId?: string | null
  /** Pedido cotado antes de existir o seguro no frete (frete_seguro nulo). */
  anterior?: boolean
}>(), { grupoId: null, anterior: false })

// As duas telas rolam até o elemento #melhor-envio depois de carregar.
const destino = computed(() =>
  props.grupoId
    ? { path: `/grupos/${props.grupoId}`, hash: '#melhor-envio' }
    : { path: '/perfil', hash: '#melhor-envio' })
</script>

<style scoped>
.aviso-seguro {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 10px 0;
  padding: 10px 12px;
  border-left: 3px solid #f0a020;
  background: rgba(240, 160, 32, 0.1);
  border-radius: 4px;
  font-size: 0.9rem;
  text-align: left;
}
.aviso-seguro-link { color: #70c0e8; text-decoration: underline; }
</style>
