<template>
    <n-radio-group v-model:value="myEffect" style="margin-bottom: 10px">
    </n-radio-group>
    <n-carousel
      :key="myEffect"
      :effect="myEffect"
      :centered-slides="isCard"
      :slides-per-view="isCard ? 'auto' : 1"
      draggable
      style="height: 240px"
    >
      <n-carousel-item v-for="(imagem) in imagensDoProduto"
        :key="imagem.id"
        :style="{ width: isCard ? '60%' : '100%' }">
        <img
          class="carousel-img"
          :src="imagem.imagem_url"
        >
      </n-carousel-item>
    </n-carousel>
  </template>
  
  <script lang="ts">
  import { computed, defineComponent, onBeforeMount, ref } from 'vue'
import { useImagensStore } from '../stores/ImagensStore';
  
  export default defineComponent({
    props:{
      id:{
        type: String,
        required: true
      }
    },
    setup(props) {
      const effectRef = ref<'slide'| 'card'>('slide')
      const isCardRef = computed(() => effectRef.value === 'card')

      const imagensStore = useImagensStore();

      interface ImagemDoProduto {
          id: number;
          imagem_url: string;
          // Add other properties if needed
      }

      const imagensDoProduto = ref<ImagemDoProduto[]>([]);

      // Fetch imagens on component mount
      onBeforeMount(async () => {
          await fetchImagens();
      });

      // Fetch imagens function
      async function fetchImagens() {
          try {
              const fetchedImagens = await imagensStore.getImagensByProdutoId(props.id.toString());
              imagensDoProduto.value = fetchedImagens;
          } catch (error) {
              console.error('Error fetching produto:', error);
          }
      }

      return {
        isCard: isCardRef,
        myEffect: effectRef,
        effects: ['slide'],
        imagensDoProduto

      }
    }
  })
  </script>
  
  <style scoped>
  .carousel-img {
    margin: 0 auto;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  </style>