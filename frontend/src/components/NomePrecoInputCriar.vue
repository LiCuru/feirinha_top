<template>
      <n-space horizontal class="container">
        <div class="inputsContainer">
          <!-- Bind placeholder dynamically to produto.nome -->
          <n-input class="input" v-model:value="produtoEditado.nome" type="text" placeholder="Nome do produto" />
          <!-- Bind placeholder dynamically to produto.preco -->
          <n-input class="input" v-model:value="produtoEditado.preco" type="text" placeholder="Preço" />
        </div>
        <!-- Button to trigger the function -->
      </n-space>
      <div class="botaoDiv">
        <n-button @click="handleSubmit">Adicionar</n-button>
      </div>
  </template>
  
  <script lang="ts">
  import { defineComponent, ref } from 'vue'; // Import ref and onBeforeMount
  import { useProdutosStore } from '../stores/ProdutosStore';
  import { useDialog, useMessage } from 'naive-ui';
  
  export default defineComponent({
    setup() {
      // Initialize Naive UI utilities
      const message = useMessage();
      const dialog = useDialog();
  
      // Use Pinia stores
      const produtosStore = useProdutosStore();
  
      // Define reactive state
      const produtoEditado = ref({ nome: '', preco: '' });

      async function criarProduto(){
        const { nome, preco } = produtoEditado.value;
        
        try {
          // Call the createProduto method from the store
          const result = await produtosStore.createProduto(nome, preco);
          
          if (result?.success) {
            message.success('Produto criado com sucesso!');
            // Clear form after successful creation
            produtoEditado.value.nome = '';
            produtoEditado.value.preco = '';
            console.log('Produto created successfully');
          } else if (result?.error) {
            // Display validation errors
            message.error(result.error);
            
            // Display detailed validation messages
            if (result.details && result.details.length > 0) {
              result.details.forEach((detail: string) => {
                message.warning(detail);
              });
            }
          }
        } catch (error) {
          console.error('Error creating produto:', error);
          message.error('Erro inesperado. Tente novamente.');
        }
      }

      // Function to handle form submission
      function handleSubmit() {
        // Access the values from produtoEditado
        const { nome, preco } = produtoEditado.value;
        
        // Basic validation before showing dialog
        if (!nome.trim() || !preco.trim()) {
          message.warning('Por favor, preencha todos os campos');
          return;
        }
        
        // Show a confirmation dialog
        dialog.warning({
          title: 'Criar produto?',
          content: `Vamos cadastrar “${produtoEditado.value.nome}”.`,
          positiveText: 'Criar produto',
          negativeText: 'Cancelar',
          draggable: true,
          onPositiveClick: () => {
            criarProduto();
          },
          onNegativeClick: () => {
            message.info('Operação cancelada');
          },
        });
      }

      // Expose the state and methods to the template
      return {
        produtoEditado,
        handleSubmit,
      };
    },
  });
  </script>
  
  <style scoped lang="sass">
  .container
    display: flex
    justify-content: space-around !important
    padding-bottom: 1.5rem
  
  $tablet: 640px
  $desktop: 900px
  
  .input
    margin-bottom: 1.2rem
  
  .botaoDiv
    margin: auto
    display: flex
    justify-content: center
    margin-bottom: 2.5rem
  
  //phone
  @media (max-width: $tablet)
    .inputsContainer
      width: 95vw
      margin: auto
      margin-bottom: 2rem
  
  //tablet
  @media (min-width: $tablet)
    .inputsContainer
      width: 80%
      margin: auto
      margin-bottom: 2rem
  
  //desktop
  @media (min-width: $desktop)
    .inputsContainer
      width: 30vw
      margin: auto
      margin-bottom: 2rem
  </style>