// Junta as partes da lógica do Mercado e entrega tudo às seções da tela.
//
// A ordem importa: cada parte só depende das que vêm antes dela.

import { inject, provide, type InjectionKey } from 'vue'
import { useMercadoBase } from './useMercadoBase'
import { useMercadoVitrine } from './useMercadoVitrine'
import { useMercadoCarrinho } from './useMercadoCarrinho'
import { useMercadoCompras } from './useMercadoCompras'
import { useMercadoVendas } from './useMercadoVendas'
import { useMercadoEntregas } from './useMercadoEntregas'
import { useMercadoAnuncios } from './useMercadoAnuncios'
import { useMercadoNavegacao } from './useMercadoNavegacao'

function montarMercado() {
  const base = useMercadoBase()
  const vitrine = useMercadoVitrine(base)
  const carrinho = useMercadoCarrinho(base)
  const compras = useMercadoCompras(base, carrinho)
  const vendas = useMercadoVendas(base, carrinho, compras)
  const entregas = useMercadoEntregas(base, compras, vendas)
  const anuncios = useMercadoAnuncios(base, carrinho, compras)
  const navegacao = useMercadoNavegacao(base, vitrine, carrinho, compras, vendas, entregas, anuncios)
  return { ...base, ...vitrine, ...carrinho, ...compras, ...vendas, ...entregas, ...anuncios, ...navegacao }
}

export type MercadoCtx = ReturnType<typeof montarMercado>

const CHAVE: InjectionKey<MercadoCtx> = Symbol('mercado')

/** Chamado uma vez, pelo Mercado.vue: monta a lógica e a deixa à mão das seções. */
export function useMercado(): MercadoCtx {
  const ctx = montarMercado()
  provide(CHAVE, ctx)
  return ctx
}

/** Chamado pelas seções (src/views/mercado/*.vue), sempre dentro do Mercado.vue. */
export function useMercadoCtx(): MercadoCtx {
  const ctx = inject(CHAVE)
  if (!ctx) throw new Error('useMercadoCtx: esta seção só funciona dentro do Mercado.vue')
  return ctx
}
