import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AbasMenu, { abasCompra } from '../AbasMenu.vue'

describe('AbasMenu', () => {
  it('segue a ordem das abas permitidas e identifica a ativa mesmo sem rótulo visível', async () => {
    const w = mount(AbasMenu, {
      props: {
        value: 'produtos',
        abas: { ...abasCompra, aprovar: { rotulo: 'Aprovar' } },
        ordem: ['compras', 'produtos'],
      },
    })
    expect(w.findAll('button').map(b => b.attributes('aria-label'))).toEqual(['Compras', 'Produtos'])
    expect(w.get('[aria-current="page"]').text()).toBe('Produtos')
    await w.setProps({ ordem: ['aprovar', 'produtos'], value: 'aprovar' })
    expect(w.findAll('button').map(b => b.text())).toEqual(['Aprovar', 'Produtos'])
    expect(w.get('[aria-current="page"]').text()).toBe('Aprovar')
    w.unmount()
  })

  it('distingue a troca de aba do toque na aba que já está aberta', async () => {
    const w = mount(AbasMenu, { props: { value: 'produtos', abas: abasCompra } })
    await w.get('button[aria-label="Compras"]').trigger('click')
    expect(w.emitted('update:value')).toEqual([['compras']])
    expect(w.emitted('repetir')).toBeUndefined()
    await w.setProps({ value: 'compras' })
    await w.get('button[aria-label="Compras"]').trigger('click')
    expect(w.emitted('repetir')).toEqual([['compras']])
    expect(w.emitted('update:value')).toHaveLength(1)
    w.unmount()
  })
})
