import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../utils/sessaoNoPedido'
import { defineStore } from 'pinia';
import ENDERECO_DE_REDE_DA_API from '../environment/environment';
import { useAuthStore } from './AuthStore';


// Define the Produto interface
interface Produto {
    id: string; // or `number`, depending on your data
    nome: string;
    preco: number; // or `number`
    usuario_id: number;
  }

export const useProdutosStore = defineStore( 'Produtos', {
    state: () => ({
        todosProdutos: [] as Produto[], // public/global list
        meusProdutos: [] as Produto[],  // authenticated user's list
        carregandoGlobal: false,
        carregandoMeus: false,
        erroGlobal: null as string | null,
        erroMeus: null as string | null,
    }),
    actions: {
        async getProdutos(){
            try {
                this.carregandoGlobal = true;
                this.erroGlobal = null;
                const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/produtos`);
                
                if (!res.ok) {
                  throw new Error(`HTTP error! Status: ${res.status}`);
                }
                const data = await res.json();
                this.todosProdutos = data;
                // Don't overwrite meusProdutos here
                return data
              } catch (error) {
                console.error('Fetch error:', error);
                this.erroGlobal = 'Falha ao carregar produtos';
              }
              finally {
                this.carregandoGlobal = false;
              }
        },
        async getMeusProdutos(){
          const authStore = useAuthStore();
          const baseUrl = `${ENDERECO_DE_REDE_DA_API}/me/produtos`;
          try {
            if (!authStore.sessionToken || !authStore.user) {
              console.warn('[getMeusProdutos] Usuário não autenticado, retornando lista vazia');
              return [];
            }
            this.carregandoMeus = true;
            this.erroMeus = null;
            console.log('[getMeusProdutos] Fetching', baseUrl, 'token?', !!authStore.sessionToken);
            const res = await fetch(baseUrl, {
              credentials: CREDENCIAIS_DA_SESSAO,
              headers: {
                ...cabecalhoDeSessao(),
              }
            });
            console.log('[getMeusProdutos] Status', res.status);

            if (res.status === 401) {
              console.warn('[getMeusProdutos] 401 unauthorized');
              return [];
            }

            if (res.status === 404) {
              // Fallback: API build missing /me/produtos route; derive from global list
              console.warn('[getMeusProdutos] 404 route missing. Falling back to filtering todosProdutos');
              // Ensure global list is populated (fetch if empty)
              if (this.todosProdutos.length === 0) {
                await this.getProdutos();
              }
              const filtered = this.todosProdutos.filter(p => p.usuario_id === authStore.user!.id);
              this.meusProdutos = filtered;
              return filtered;
            }

            if (!res.ok) {
              throw new Error(`HTTP error! Status: ${res.status}`);
            }

            const data = await res.json();
            if (!Array.isArray(data)) {
              console.warn('[getMeusProdutos] Resposta inesperada (não array)', data);
              return [];
            }
            this.meusProdutos = data;
            return data;
          } catch (error) {
            console.error('Fetch error (getMeusProdutos):', error);
            this.erroMeus = 'Falha ao carregar seus produtos';
            return [];
          } finally {
            this.carregandoMeus = false;
          }
        },
        async getProduto(id: string){
            try {
                //const res = await fetch('http://192.168.2.23:3000/produtos');

                const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/produtos/${id}`);
                if (!res.ok) {
                  throw new Error(`HTTP error! Status: ${res.status}`);
                }
                const data = await res.json();
                return data
              } catch (error) {
                console.error('Fetch error:', error);
              }
        },
        async deleteProduto(id: string){
            try {
                const authStore = useAuthStore();
                
                // Check if user is authenticated
                if (!authStore.sessionToken) {
                  throw new Error('Usuário não autenticado');
                }

                this.todosProdutos = this.todosProdutos.filter(produto => {
                    return produto.id !== id
                  })

                  //http://192.168.2.23
                const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/produtos/${id}`, {
                  method: 'DELETE',
                  credentials: CREDENCIAIS_DA_SESSAO,
                  headers: {
                    ...cabecalhoDeSessao(),
                  }
                });
            
                if (!res.ok) {
                  throw new Error(`HTTP error! Status: ${res.status}`);
                }
            
                const data = await res.json();
                console.log(data);
              } catch (error) {
                console.error('Error deleting produto:', error);
            }

    // Refresh personal list if user context available
    this.meusProdutos = await this.getMeusProdutos()

        },
        async updateProduto(id: string, nome: string, preco: string){
          try {
              const authStore = useAuthStore();
              
              // Check if user is authenticated
              if (!authStore.sessionToken) {
                throw new Error('Usuário não autenticado');
              }
              
              const bodyData = {
                nome: nome,
                preco: preco,
              };
              
              const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/produtos/${id}`, {
                method: 'PUT',
                credentials: CREDENCIAIS_DA_SESSAO,
                headers: {
                  'Content-Type': 'application/json',
                  ...cabecalhoDeSessao(),
                },
                body: JSON.stringify(bodyData),
              });
          
              const data = await res.json();
              
              if (!res.ok) {
                // Return validation errors from API
                if (res.status === 400 && data.error) {
                  return {
                    success: false,
                    error: data.error,
                    details: data.details || []
                  };
                }
                throw new Error(`HTTP error! Status: ${res.status}`);
              }
          
              console.log(data);
              this.meusProdutos = await this.getMeusProdutos();
              return { success: true, data };
              
            } catch (error) {
              console.error('Error updating produto:', error);
              return {
                success: false,
                error: 'Erro de conexão. Tente novamente.',
                details: []
              };
          }
        },
        async createProduto(nome: string, preco: string){
          try {
              const authStore = useAuthStore();
              
              // Check if user is authenticated
              if (!authStore.sessionToken) {
                throw new Error('Usuário não autenticado');
              }
              
              const bodyData = {
                nome: nome,
                preco: preco
              };
              
              const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/produtos/`, {
                method: 'POST',
                credentials: CREDENCIAIS_DA_SESSAO,
                headers: {
                  'Content-Type': 'application/json',
                  ...cabecalhoDeSessao(),
                },
                body: JSON.stringify(bodyData),
              });
          
              const data = await res.json();
              
              if (!res.ok) {
                // Return validation errors from API
                if (res.status === 400 && data.error) {
                  return {
                    success: false,
                    error: data.error,
                    details: data.details || []
                  };
                }
                throw new Error(`HTTP error! Status: ${res.status}`);
              }
          
              console.log(data);
              this.meusProdutos = await this.getMeusProdutos();
              return { success: true, data };
              
            } catch (error) {
              console.error('Error creating produto:', error);
              return {
                success: false,
                error: 'Erro de conexão. Tente novamente.',
                details: []
              };
          }
        }
        }
    }
)
