<template>
    <n-dialog-provider>
        <div class="container">
            <BotaoDeVoltar/>
            <h1 class='titulo'>Adicionar Produto</h1>
            <NomePrecoInputCriar/>
        </div>
    </n-dialog-provider>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import NomePrecoInputCriar from '../components/NomePrecoInputCriar.vue';
import BotaoDeVoltar from '../components/BotaoDeVoltar.vue';

export default defineComponent({
    components: {
        NomePrecoInputCriar,
        BotaoDeVoltar,
    },
    setup() {
    },
});
</script>

<style scoped lang='sass'>
h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.5rem
    margin-bottom: 2rem

.fotoContainer
    padding-top: 2rem
    width: 100%
    margin: auto
    display: flex
    justify-content: space-around
    flex-flow: row wrap

$tablet: 640px
$desktop: 900px

.container
    padding-top: 50px


//phone
@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 3rem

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