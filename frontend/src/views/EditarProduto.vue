<template>
    <n-dialog-provider>
        <div class="container">
            <BotaoDeVoltar/>
            <h1 class='titulo'>Editar Produto</h1>
            <NomePrecoInputEditar/>
            <div class = 'fotoContainer'>
                <!-- Render CardFotoProduto in a loop -->
                <CardFotoProduto
                    v-for="(imagem) in imagensDoProduto"
                    :key="imagem.id"
                    :id="imagem.id"
                    :imagem_url="imagem.imagem_url"
                />
            </div>
            <BotaoDeAdicionarFoto :produto_id="produto_id"/>
        </div>
    </n-dialog-provider>
</template>

<script lang="ts">
import { defineComponent, onBeforeMount, watch, ref } from 'vue';
import BotaoDeAdicionarFoto from '../components/BotaoDeAdicionarFoto.vue';
import NomePrecoInputEditar from '../components/NomePrecoInputEditar.vue';
import CardFotoProduto from '../components/CardFotoProduto.vue';
import BotaoDeVoltar from '../components/BotaoDeVoltar.vue';
import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore';
import { useImagensStore } from '../stores/ImagensStore'
import { useProdutosStore } from '../stores/ProdutosStore'
import { useProdutosMercadoStore } from '../stores/ProdutosMercadoStore'

export default defineComponent({
    components: {
        BotaoDeAdicionarFoto,
        NomePrecoInputEditar,
        CardFotoProduto,
        BotaoDeVoltar,
    },
    setup() {
        console.log('EditarProduto component is being rendered');
        
        // Use Pinia stores
        const telaPrincipalStore = useTelaPrincipalStore();
        const imagensStore = useImagensStore();
        const produtosStore = useProdutosStore();
        const produtosMercadoStore = useProdutosMercadoStore();

        let text = telaPrincipalStore.telaPrincipal;
        console.log('EditarProduto - telaPrincipalStore.telaPrincipal:', text);
        let produto_id = text.slice(7);
        console.log('EditarProduto - Extracted product ID:', produto_id);

        interface ImagemDoProduto {
            id: number;
            imagem_url: string;
            // Add other properties if needed
        }

        // Define reactive state
        const imagensDoProduto = ref<ImagemDoProduto[]>([]);

        // Fetch imagens on component mount
        onBeforeMount(async () => {
            await fetchImagens();
        });

        // Fetch imagens function
        async function fetchImagens() {
            try {
                const fetchedImagens = await imagensStore.getImagensByProdutoId(produto_id);
                imagensDoProduto.value = fetchedImagens;
            } catch (error) {
                console.error('Error fetching produto:', error);
            }
        }

        // Watch for changes in imagensStore.imagens
        watch(
            () => imagensStore.imagens,
            (newImagens) => {
                imagensDoProduto.value = newImagens;
            },
            { deep: true }
        );

        // Watch for tab changes to clear posts when switching to 'Meus Produtos'
        watch(
            () => telaPrincipalStore.telaPrincipal,
            (newTab, oldTab) => {
                if (oldTab === 'Posts' && newTab === 'Meus Produtos') {
                    produtosMercadoStore.produtos = [];
                    produtosStore.todosProdutos = [];
                    produtosStore.meusProdutos = [];
                    if (typeof produtosStore.getMeusProdutos === 'function') {
                        produtosStore.getMeusProdutos();
                    }
                }
            }
        );

        return {
            imagensDoProduto,
            produto_id
        };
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
    padding-top: 25px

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