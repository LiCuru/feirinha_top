<template>
  <n-config-provider>
    <n-message-provider>
      <n-dialog-provider>
        <n-card title=''>
          <template #cover>
            <!-- Bind the computed imageSrc to the src attribute -->
            <img :src="imagem_url" :alt="'Image ' + id">
          </template>
          <div class="botaoContainer">
            <BotaoDeDeletarFoto :id="id"/>
          </div>
        </n-card>
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script lang="ts">
import { NConfigProvider, NMessageProvider, NDialogProvider } from 'naive-ui';
import BotaoDeDeletarFoto from './BotaoDeDeletarFoto.vue';
import { defineComponent } from 'vue';

export default defineComponent({
  name: 'CardFotoProduto',
  components: {
    NConfigProvider,
    NMessageProvider,
    NDialogProvider,
    BotaoDeDeletarFoto,
  },
  props: {
    id: {
      type: Number,
      required: true,
    },
    imagem_url: {
      type: String,
      required: true,
    },
  },
});
</script>

<style scoped lang='sass'>
.n-card 
  width: 10rem
  margin-bottom: 2rem

.botaoContainer
  padding-top: 1.5rem
  display: flex
  justify-content: center
</style>