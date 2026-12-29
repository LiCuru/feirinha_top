import { computed, ref, type Ref } from 'vue'
import type { Compra, EntregaFeita, EntregaPendente } from './tipos'

type Pedido = Compra | EntregaPendente | EntregaFeita

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

// Apenas campos já disponíveis para a pessoa, sem pedir outros dados à API.
function textoDoPedido(p: Pedido) {
  const campos = [p.comprador?.nome, p.comprador?.username_slug, p.endereco?.resumo, p.endereco?.cep]
  if ('frete_metodo' in p) {
    campos.push(p.frete_rastreio)
    if ('entregador' in p) campos.push(p.entregador?.nome, p.entregador?.username_slug, p.motoboy)
  } else {
    campos.push(p.comprador_grupo?.nome, p.comprador_grupo?.razao_social, p.frete?.rastreio)
  }
  return normalizar([...campos, ...(p.itens ?? []).map(i => i.titulo)].join(' '))
}

export function useBuscaPedidos<T extends Pedido>(pedidos: Readonly<Ref<T[]>>) {
  const busca = ref('')
  const resultados = computed(() => {
    const termo = normalizar(busca.value)
    if (!termo) return pedidos.value
    const palavras = termo.split(/\s+/)
    return pedidos.value.filter(p => {
      const texto = textoDoPedido(p)
      return palavras.every(palavra => texto.includes(palavra))
    })
  })
  return { busca, resultados }
}
