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
import { defineComponent, type PropType } from 'vue'
import { useProdutosStore } from '../stores/ProdutosStore'


interface Produto {
  id: number;          // `id` is a number
  nome: string;        // `nome` is a string
  preco: number;       // `preco` is a string (since it's formatted as "1.25")
  usuario_id: number;  // `usuario_id` is a number
}

export default defineComponent({
  props: {
    tipo: {
      type: String,
      required: false
    },
    produto: {
      type: Object as PropType<Produto>,
      required: true,
    },
    getProdutos: {
      type: Function,
      required: true
    }
  },
  setup(props) {
    const message = useMessage()
    const dialog = useDialog()

    return {
      handleConfirm() {
        const meusProdutosStore = useProdutosStore();
        const tipo = props.tipo
        let mensagem = ''
        let mensagem_confirmacao = ''
        if (tipo){
          mensagem = `Tem certeza que quer deletar essa ${tipo}`
          mensagem_confirmacao = `${tipo} deletada`

        } else {
          mensagem = 'Tem certeza que quer deletar este produto?'
          mensagem_confirmacao = 'produto deletado'
        }
        dialog.error({
          title: 'Deletar',
          content: mensagem,
          positiveText: 'Sim',
          negativeText: 'Não',
          draggable: true,
          onPositiveClick: () => {
            meusProdutosStore.deleteProduto(props.produto.id.toString())
            message.success(mensagem_confirmacao)

          },
          onNegativeClick: () => {
            message.error('Operação abandonada')
          }
        })
      },
    }
  }
})
</script>