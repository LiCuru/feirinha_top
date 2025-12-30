import { defineStore } from 'pinia'
import axios from 'axios'

// Define a type for Produto (customize fields as needed)
export interface Produto {
  id: number
  nome: string
  preco: number
  usuario_id: number
  // add other fields as needed
}

export const useProdutosMercadoStore = defineStore('produtosMercado', {
  state: () => ({
    produtos: [] as Produto[],
    isLoading: false,
    error: null as string | null
  }),
  actions: {
    async fetchProdutos() {
      this.isLoading = true
      this.error = null
      try {
        const response = await axios.get<Produto[]>('/produtos')
        this.produtos = response.data
      } catch (err) {
        if (axios.isAxiosError(err)) {
          this.error = err.response?.data?.message || 'Erro ao buscar produtos do mercado.'
        } else {
          this.error = 'Erro desconhecido ao buscar produtos do mercado.'
        }
      } finally {
        this.isLoading = false
      }
    }
  }
})
