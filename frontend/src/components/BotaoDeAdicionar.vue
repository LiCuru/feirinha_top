<template>
    <n-space>
        <n-button @Click ='handleBotaoVoltar' tertiary type="primary">
        Adicionar Produto
        </n-button>
    </n-space>
</template>
<script lang='ts'>
import { defineComponent } from 'vue';
import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore';

export default defineComponent({
methods:{
    handleBotaoVoltar() {
    this.TelaPrincipalStore.updateTelaPrincipal('Adicionar Produto');
    }
},
data(){
    return {
        TelaPrincipalStore: useTelaPrincipalStore() 
    }
}
})
</script>