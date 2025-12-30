<template>
    <div class="container">
        <n-space >
        <n-button @Click ='handleBotaoVoltar' strong secondary type="primary">
            <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512"><path fill="none" stroke="currentColor" stroke-linecap="square" stroke-miterlimit="10" stroke-width="48" d="M244 400L100 256l144-144"></path><path fill="none" stroke="currentColor" stroke-linecap="square" stroke-miterlimit="10" stroke-width="48" d="M120 256h292"></path></svg>
            Voltar
        </n-button>
        </n-space>
    </div>
</template>
<script lang='ts'>
import { defineComponent } from 'vue';
import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore';

export default defineComponent({
methods:{
    handleBotaoVoltar() {
    this.TelaPrincipalStore.updateTelaPrincipal('Meus Produtos');
    }
},
data(){
    return {
        TelaPrincipalStore: useTelaPrincipalStore() 
    }
}
})
</script>
<style scoped lang="sass">
.container
    margin-top: 50px
    display: flex
    justify-content: flex-start
    margin-left: 1rem
</style>