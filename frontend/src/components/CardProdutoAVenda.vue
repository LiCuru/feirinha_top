<template>
    <div class='containerDoCard'>
        <CarrosselDeFotos
            :id="id"
        />
        <div class='descricaoContainer'>
            <h1>{{ nome }}</h1>
            <p> R$ {{preco}}</p>
        </div>
        
    </div>
</template>
<script lang="ts">
import { defineComponent } from 'vue';
import CarrosselDeFotos from './CarrosselDeFotos.vue'


export default defineComponent({
    components:{
        CarrosselDeFotos
    },
    props:{
        id:{
            type: String,
            required: true
        },
        nome:{
            type: String,
            required: true
        },
        preco: {
            type: Number,
            required: true
        }
    },
})


</script>
<style scoped lang="sass">

.descricaoContainer
    color: white
    padding: 0.7rem
    text-align: center


h1
    font-size: 0.9rem
    font-weight: bold

p
    font-size: 0.9rem

$tablet: 640px
$desktop: 900px

//phone
@media (max-width: $tablet)
    .containerDoCard
        width: 95vw
        margin: auto
        margin-bottom: 2rem

//tablet
@media (min-width: $tablet)
    .containerDoCard
        width: 40vw
        margin-bottom: 2rem

//desktop
@media (min-width: $desktop)
    .containerDoCard
        width: 30%
        margin: 0.5rem
</style>