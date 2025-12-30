<template>
    <n-space>
      <n-input v-model:value="value" type="text" placeholder="Basic Input" />
    </n-space>
  </template>
  
  <script lang="ts">
  import { defineComponent, ref } from 'vue'
  
  export default defineComponent({
    props: {
      tipo: {
        type: String,
        required: true
    }
    },
    setup(props) {
      return {
        value: ref(props.tipo)
      }
    }
  })
  </script>