<template>
    <n-dialog-provider>
        <div class='container'>
            <h1 class='titulo'>Alterar Nome</h1>
        </div>
        <div class='container'>
            <InputSimples tipo='Nome'/>
        </div>
        <div class='container'>
            <BotaoDeAlterarNome/>
        </div>

        <div class='container'>
            <h1 class='titulo'>Alterar Senha</h1>
        </div>
        <div class='container'>
            <InputPassword placeholder='Senha Atual'/>
        </div>
        <div class='container'>
            <InputPassword placeholder='Senha nova'/>
        </div>
        <div class='container'>
            <InputPassword placeholder='Confirme sua senha nova'/>
        </div>
        <div class='container'>
            <BotaoDeAlterarSenha/>
        </div>
        
        
    </n-dialog-provider>


</template>
<script setup lang='ts'>
import InputSimples from '../components/InputSimples.vue';
import BotaoDeAlterarNome from '../components/BotaoDeAlterarNome.vue';
import InputPassword from '../components/InputPassword.vue';
import BotaoDeAlterarSenha from '../components/BotaoDeAlterarSenha.vue';

</script>
<style scoped lang='sass'>
h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    margin-top: 2.5rem
        
    

$tablet: 640px
$desktop: 900px

.container
    display: flex
    justify-content: center

//phone
@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

//tablet
@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 3rem

//desktop
@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 3rem
</style>