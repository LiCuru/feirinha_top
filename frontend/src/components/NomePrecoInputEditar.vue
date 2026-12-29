<template>
      <n-space horizontal class="container">
        <div class="inputsContainer">
          <!-- Bind placeholder dynamically to produto.nome -->
          <n-input 
            class="input" 
            v-model:value="produtoEditado.nome" 
            type="text" 
            placeholder="Nome do produto"
            :status="nomeValidation.isValid ? undefined : 'error'"
            @input="handleNomeInput"
            @blur="validateNome"
          />
          <div v-if="!nomeValidation.isValid && nomeValidation.message" class="error-message">
            {{ nomeValidation.message }}
          </div>
          
          <!-- Bind placeholder dynamically to produto.preco -->
          <n-input 
            class="input" 
            v-model:value="produtoEditado.preco" 
            type="text" 
            placeholder="Preço (ex: 123,45)"
            :status="precoValidation.isValid ? undefined : 'error'"
            @input="handlePrecoInput"
            @blur="validatePreco"
          />
          <div v-if="!precoValidation.isValid && precoValidation.message" class="error-message">
            {{ precoValidation.message }}
          </div>
        </div>
        <!-- Button to trigger the function -->
      </n-space>
      <div class="botaoDiv">
        <n-button @click="handleSubmit" :disabled="!isFormValid">Confirmar Edição</n-button>
      </div>
  </template>
  
  <script lang="ts">
  import { defineComponent, ref, onBeforeMount, computed } from 'vue';
  import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore';
  import { useProdutosStore } from '../stores/ProdutosStore';
  import { useDialog, useMessage } from 'naive-ui';
  import { validatePostName, validatePrice, sanitizePostName, sanitizePrice } from '../utils/validation';
  
  export default defineComponent({
    setup() {
      console.log('NomePrecoInputEditar component is being rendered');
      
      // Initialize Naive UI utilities
      const message = useMessage();
      const dialog = useDialog();
  
      // Use Pinia stores
      const telaPrincipalStore = useTelaPrincipalStore();
      const produtosStore = useProdutosStore();
  
      // Define reactive state
      const produtoEditado = ref({ nome: '', preco: '' });
      
      // Validation states
      const nomeValidation = ref({ isValid: true, message: '' });
      const precoValidation = ref({ isValid: true, message: '' });
      
      // Computed property for form validation
      const isFormValid = computed(() => {
        return nomeValidation.value.isValid && 
               precoValidation.value.isValid && 
               produtoEditado.value.nome.trim() !== '' && 
               produtoEditado.value.preco.trim() !== '';
      });
      
      // Input handlers with real-time sanitization
      const handleNomeInput = (value: string) => {
        produtoEditado.value.nome = sanitizePostName(value);
      };
      
      const handlePrecoInput = (value: string) => {
        produtoEditado.value.preco = sanitizePrice(value);
      };
      
      // Validation functions
      const validateNome = () => {
        nomeValidation.value = validatePostName(produtoEditado.value.nome);
      };
      
      const validatePreco = () => {
        precoValidation.value = validatePrice(produtoEditado.value.preco);
      };

      // Make getProduto an async function
      async function getProduto() {
        let text = telaPrincipalStore.telaPrincipal;
        console.log('telaPrincipalStore.telaPrincipal:', text);
        let id = text.slice(7);
        console.log('Extracted product ID:', id);
  
        try {
          // Await the promise and assign the resolved value to produto.value
          const fetchedProduto = await produtosStore.getProduto(id);
          console.log('Fetched produto:', fetchedProduto);
          return fetchedProduto;
        } catch (error) {
          console.error('Error fetching produto:', error);
          message.error('Erro ao carregar dados do produto');
          throw error;
        }
      }
  
      // Call getProduto before the component is mounted
      onBeforeMount(
        async () => {
        try {
          const produto = await getProduto();
          console.log('Produto data received:', produto);
          
          if (!produto) {
            console.error('No product data received');
            message.error('Produto não encontrado');
            return;
          }
          
          console.log('Product nome:', produto.nome);
          console.log('Product preco:', produto.preco);
          
          produtoEditado.value.nome = produto.nome || '';
          produtoEditado.value.preco = produto.preco?.toString() || '';
          console.log('Updated produtoEditado:', produtoEditado.value);
        } catch (error) {
          console.error('Error in onBeforeMount:', error);
          message.error('Erro ao inicializar página');
        }
        }
      );

      // Example function to process the produto data
      async function processProduto(id: string, nome: string, preco: string) {
        try {
          // Call the updateProduto method from the store
          const result = await produtosStore.updateProduto(id, nome, preco);
          
          if (result?.success) {
            message.success('Produto atualizado com sucesso!');
            console.log('Produto updated successfully');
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
          console.error('Error updating produto:', error);
          message.error('Erro inesperado. Tente novamente.');
        }
      }

      // Function to handle form submission
      function handleSubmit() {
        // Validate before submission
        validateNome();
        validatePreco();
        
        if (!isFormValid.value) {
          message.warning('Por favor, corrija os erros antes de continuar');
          return;
        }
        
        let text = telaPrincipalStore.telaPrincipal;
        let id = text.slice(7);
        console.log(id);
  
        // Access the values from produtoEditado
        const { nome, preco } = produtoEditado.value;
  
        // Show a confirmation dialog
        dialog.warning({
          title: 'Salvar alterações?',
          content: `Vamos salvar as alterações em “${produtoEditado.value.nome}”.`,
          positiveText: 'Salvar',
          negativeText: 'Cancelar',
          draggable: true,
          onPositiveClick: () => {
            processProduto(id, nome, preco);
          },
          onNegativeClick: () => {
            message.info('Edição cancelada');
          }
        });
      }

      // Expose the state and methods to the template
      return {
        produtoEditado,
        nomeValidation,
        precoValidation,
        isFormValid,
        handleNomeInput,
        handlePrecoInput,
        validateNome,
        validatePreco,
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
    
  .error-message
    color: #d03050
    font-size: 0.875rem
    margin-top: 0.25rem
    margin-bottom: 0.75rem
  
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