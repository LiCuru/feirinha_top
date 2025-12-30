<template>
    <n-space>
      <n-button @click="handleSuccess">
        Confirmar
      </n-button>
    </n-space>
  </template>
  
  <script lang="ts">
  import { useDialog, useMessage } from 'naive-ui'
  import { defineComponent } from 'vue'
  
  export default defineComponent({
    setup() {
      const message = useMessage()
      const dialog = useDialog()
      return {
        handleSuccess() {
          dialog.success({
            title: 'Sucesso',
            content: 'Sua senha foi alterada',
            positiveText: 'Wow!',
            onPositiveClick: () => {
              message.success('Great!')
            }
            
          })
        }
      }
    }
  })
  </script>