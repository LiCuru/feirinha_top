import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useTelaPrincipalStore = defineStore( 'TelaPrincipalStore', () => {
    const telaPrincipal = ref('Meus Produtos')

      // Method to update the telaPrincipal state
    const updateTelaPrincipal = (newValue: string) => {
        telaPrincipal.value = newValue;
    };

    return { telaPrincipal, updateTelaPrincipal }
});
