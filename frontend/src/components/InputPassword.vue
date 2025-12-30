<template>
    <n-space vertical>
      <n-input
        type="password"
        show-password-on="click"
        :placeholder="placeholder"
        :maxlength="8"
      >
        <template #password-invisible-icon>
          <n-icon :size="16" :component="Glasses" />
        </template>
      </n-input>
    </n-space>
  </template>
  
  <script lang="ts">
  import { Glasses, GlassesOutline } from '@vicons/ionicons5'
  import { defineComponent } from 'vue'
  
  export default defineComponent({
    props: {
      placeholder: {
        type: String,
        required: true
      }
    },
    setup() {
      return {
        GlassesOutline,
        Glasses
      }
    }
  })
  </script>