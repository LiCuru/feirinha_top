<template>
    <div class="container">
        <CardProdutoAVenda
            v-for="produto in produtos"
            :key="produto.id"
            :id="produto.id"
            :nome="produto.nome"
            :preco="produto.preco"
        />
    </div>
</template>
<script lang="ts">
import { defineComponent, onBeforeMount, ref } from 'vue';
import CardProdutoAVenda from '../components/CardProdutoAVenda.vue'
import { useProdutosStore } from '../stores/ProdutosStore';


// Define the Produto interface
interface Produto {
    id: string; // or `number`, depending on your data
    nome: string;
    preco: number; // or `number`
    usuario_id: number;
}

export default defineComponent({
    components:{
        CardProdutoAVenda
    },
    setup() {

        const produtosStore = useProdutosStore();
        // Define reactive state
        const produtos = ref<Produto[]>([]);

        // Fetch produtos on component mount
        onBeforeMount(async () => {
            await fetchProdutos();
        });

        // Fetch imagens function
        async function fetchProdutos() {
            try {
                const fetchedProdutos = await produtosStore.getProdutos();
                produtos.value = fetchedProdutos;
            } catch (error) {
                console.error('Error fetching produto:', error);
            }
        }

        return {
            produtos
        };
}
})

</script>
<style scoped lang='sass'>
.container
    margin: auto
    display: flex
    justify-content: space-between
    flex-wrap: wrap
</style>
