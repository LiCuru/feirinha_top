import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../utils/sessaoNoPedido'
import { defineStore } from 'pinia';
import ENDERECO_DE_REDE_DA_API from '../environment/environment';
import { useAuthStore } from './AuthStore';
import { compressImage } from '../utils/imageCompression';
import type { CompressOptions } from '../utils/imageCompression';

// Define the Produto interface
interface Imagem {
    id: number; // or `number`, depending on your data
    imagem_url: string;
  }

export const useImagensStore = defineStore( 'imagensDoProduto', {
    state: () => ({
        imagens: [] as Imagem[], // Explicitly type the `imagens` array
    }),
    actions: {
        async getImagensByProdutoId(id: string){
            try{
              
                const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens/${id}`);
                if (!res.ok) {
                    throw new Error(`HTTP error! Status: ${res.status}`);
                }
                const data = await res.json();
                this.imagens = data
                console.log(data)
                return data
            } catch (error){
                console.error('Fetch error:', error)
            }
        },
        async deleteImagem(id_imagem: number, id_produto: string){
          try {
            const authStore = useAuthStore();
            if (!authStore.sessionToken) {
              return { success: false, error: 'Usuário não autenticado', details: [] };
            }

            // Optimistic update
            const previous = [...this.imagens];
            this.imagens = this.imagens.filter(imagem => imagem.id !== id_imagem);

            const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens/${id_imagem}`, {
              method: 'DELETE',
              credentials: CREDENCIAIS_DA_SESSAO,
              headers: {
                ...cabecalhoDeSessao(),
              }
            });
            const data = await res.json();

            if (!res.ok) {
              this.imagens = previous; // revert optimistic update
              if (data?.error) {
                return { success: false, error: data.error, details: data.details || [] };
              }
              throw new Error(`HTTP error! Status: ${res.status}`);
            }

            // Refresh list in case backend enforced cascade logic
            this.imagens = await this.getImagensByProdutoId(id_produto) || [];
            return { success: true, data };
          } catch (error) {
            console.error('Error deleting imagem:', error);
            return { success: false, error: 'Erro de conexão. Tente novamente.', details: [] };
          }
        },
        async uploadImagem(produtoId: number, file: File, compressionOptions?: CompressOptions & { skipCompression?: boolean }){
          const authStore = useAuthStore();

          try {
            if (!authStore.sessionToken) {
              return { success: false, error: 'Usuário não autenticado', details: [] };
            }
            if (!file) {
              return { success: false, error: 'Nenhum arquivo selecionado', details: [] };
            }

            let toSend: Blob | File = file;
            if (!compressionOptions?.skipCompression) {
              try {
                toSend = await compressImage(file, compressionOptions);
              } catch (err) {
                console.warn('Falha ao comprimir imagem, enviando original:', err);
              }
            }

            const formData = new FormData();
            // Preserve original filename extension
            const fileName = (file.name && file.name.includes('.')) ? file.name : 'upload.jpg';
            formData.append('file', toSend, fileName);
            formData.append('produto_id', produtoId.toString());

            const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
              method: 'POST',
              credentials: CREDENCIAIS_DA_SESSAO,
              headers: {
                ...cabecalhoDeSessao(),
              },
              body: formData
            });
            
            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
              return { success: false, error: data.error || 'Falha ao enviar imagem', details: data.details || [] };
            }

            // Push newly created image and return
            if (data?.imagem) {
              this.imagens.push({ id: data.imagem.id, imagem_url: data.imagem.imagem_url });
            }
            return { success: true, data };
          } catch (error) {
            console.error('Error uploading imagem:', error);
            return { success: false, error: 'Erro de conexão. Tente novamente.', details: [] };
          }
        }
    }
})