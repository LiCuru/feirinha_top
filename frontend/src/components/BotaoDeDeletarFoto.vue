<template>
    <n-space>
      <n-button @click="handleConfirm">
        <div style="color: #e88080;">
            <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 32" width="16" height="16">
                <path d="M12 12h2v12h-2z" fill="currentColor"></path>
                <path d="M18 12h2v12h-2z" fill="currentColor"></path>
                <path d="M4 6v2h2v20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8h2V6zm4 22V8h16v20z" fill="currentColor"></path>
                <path d="M12 2h8v2h-8z" fill="currentColor"></path>
            </svg>
        </div>
      </n-button>
    </n-space>  
</template>
<script lang="ts">
import { useDialog, useMessage } from 'naive-ui'
import { defineComponent } from 'vue'
import { useImagensStore } from '../stores/ImagensStore'
import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore'

export default defineComponent({
  props:{
    id:{
        type: Number,
        required: true
    }
  },
  setup(props) {
    const message = useMessage()
    const dialog = useDialog()
    const imagensStore = useImagensStore();
    const telaPrincipalStore = useTelaPrincipalStore();

    async function deletarFoto(){
        let text = telaPrincipalStore.telaPrincipal;
        let produto_id = text.slice(7);
        console.log(produto_id);

        try {
          // Call the deleteImagem method from the store
          const result = await imagensStore.deleteImagem(props.id, produto_id);
          
          if (result?.success) {
            message.success('Foto deletada com sucesso!');
            console.log('Image deleted successfully');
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
          console.error('Error deleting image:', error);
          message.error('Erro inesperado. Tente novamente.');
        }
    }

    return {
      handleConfirm() {
        dialog.warning({
          title: 'Excluir foto?',
          content: 'A foto será removida do produto.',
          positiveText: 'Excluir',
          negativeText: 'Cancelar',
          draggable: true,
          onPositiveClick: () => {
            deletarFoto();
          },
          onNegativeClick: () => {
            message.info('Operação cancelada')
          }
        })
      },
    }
  }
})
</script>