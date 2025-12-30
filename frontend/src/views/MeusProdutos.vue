<template>
  <div class="container">
    <n-loading-bar-provider>
      <n-message-provider>
        <n-notification-provider>
          <n-modal-provider>
            <n-dialog-provider>
              <n-space vertical :size="12">
                <n-data-table
                  class="tabela"
                  size="small"
                  :columns="columns"
                  :data="data"
                  :pagination="pagination"
                  :bordered="false"
                />
              </n-space>
            </n-dialog-provider>
          </n-modal-provider>
        </n-notification-provider>
      </n-message-provider>
    </n-loading-bar-provider>

    <div class="botaoDeAdicionarContainer">
      <BotaoDeAdicionar />
    </div>
  </div>
</template>

<script lang="ts">
import type { DataTableColumns } from 'naive-ui';
import { NButton } from 'naive-ui';
import BotaoDeDeletar from '../components/BotaoDeDeletar.vue';
import BotaoDeAdicionar from '../components/BotaoDeAdicionar.vue';
import { defineComponent, h, onMounted, computed } from 'vue';
import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore';
import { useProdutosStore } from '../stores/ProdutosStore';

interface RowData {
  id: number;
  nome: string;
  preco: number;
  usuario_id: number;
}

// Define the SVG icon as a functional component
const editIcon = () =>
  h('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    'xmlns:xlink': 'http://www.w3.org/1999/xlink',
    viewBox: '0 0 24 24',
    style: {
      width: '16px',
      height: '16px',
      color: '#f2c97d',
    },
  }, [
    h('path', {
      d: 'M14.06 9.02l.92.92L5.92 19H5v-.92l9.06-9.06M17.66 3c-.25 0-.51.1-.7.29l-1.83 1.83l3.75 3.75l1.83-1.83a.996.996 0 0 0 0-1.41l-2.34-2.34c-.2-.2-.45-.29-.71-.29zm-3.6 3.19L3 17.25V21h3.75L17.81 9.94l-3.75-3.75z',
      fill: 'currentColor',
    }),
  ]);

function createColumns({
  updateTelaPrincipal, // Pass the update function
}: {
  updateTelaPrincipal: (rowData: string) => void;
}): DataTableColumns<RowData> {
  const produtosStore = useProdutosStore();
  
  
  return [
     {
      title: 'Nome',
      key: 'nome',
      align: 'center',
    },
    {
      title: 'Preço (R$)',
      key: 'preco',
      align: 'center',
      render(row: RowData) {
        return Number(row.preco).toFixed(2).replace('.', ',');
      },
    },
    {
      title: '',
      key: 'editar',
      render(row: RowData) {
        return h(
          NButton,
          {
            size: 'small',
            onClick: () => {
              updateTelaPrincipal(`update ${row.id}`
              
              )},
          },
          { default: () => editIcon() }
        );
      },
    },
    {
      title: '',
      key: 'deletar',
      render(row: RowData) {
        return h(
          BotaoDeDeletar, 
          {
          produto: row,
          getProdutos: produtosStore.getMeusProdutos
          }
);
      },
    },
  ];
}

export default defineComponent({
  components: {
    BotaoDeAdicionar,
  },
  setup() {
    try {
      const telaPrincipalStore = useTelaPrincipalStore(); // Use the Pinia store
      const produtosStore = useProdutosStore(); // Use the MeusProdutos store

      // Fetch produtos when the component is mounted
      onMounted(async () => {
        await produtosStore.getMeusProdutos();
      });

      // Use a computed property to access the produtos state
      const data = computed(() => produtosStore.meusProdutos);

      return {
        data,
        columns: createColumns({
          updateTelaPrincipal(comando) {
            // Update the telaPrincipal state with the row's nome
            telaPrincipalStore.updateTelaPrincipal(comando);
          },
        }),
        pagination: {
          pageSize: 15,
        },
      };
    } catch (error) {
      console.error('Error in setup function:', error);
      throw error; // Re-throw the error to ensure it's not silently ignored
    }
  },
});
</script>

<style lang="sass" scoped>
col
  width: min-content

.tabela
  margin-top:50px
  --n-border-color: transparent !important

.tabela :deep(.n-data-table)
  --n-border-color: transparent !important
  border: none !important

.tabela :deep(.n-data-table-wrapper)
  --n-border-color: transparent !important

.tabela :deep(.n-data-table--bordered)
  --n-border-color: transparent !important

.tabela :deep(.n-data-table-td)
  border: none !important

.tabela :deep(.n-data-table-tbody)
  margin-top: 50px !important

.tabela :deep(.n-data-table-tr:first-child .n-data-table-td)
  margin-top: 50px !important

.tabela :deep(.n-data-table-th)
  border: none !important

.botaoDeAdicionarContainer
  display: flex
  justify-content: center

.n-data-table-tbody
  border-style: none
  
.container
    padding-top: 30px

$tablet: 640px
$desktop: 900px

//phone
@media (max-width: $tablet)
  .container
      width: 100vw

//tablet
@media (min-width: $tablet)
  .container
      width: 90vw
      margin: auto

//desktop
@media (min-width: $desktop)
  .container
      width: 50vw
      margin: auto
</style>