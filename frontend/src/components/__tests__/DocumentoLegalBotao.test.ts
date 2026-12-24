import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DocumentoLegalBotao from '../DocumentoLegalBotao.vue'

const stubs = {
  'n-button': { template: '<button><slot /></button>' },
  'n-tag': { template: '<span class="tag"><slot /></span>' },
  'n-modal': { template: '<div />' },
}
const montar = (props: Record<string, unknown>) => mount(DocumentoLegalBotao, { props: { titulo: 'Termos de Uso', texto: 'texto', ...props }, global: { stubs } })

describe('DocumentoLegalBotao: etiqueta do aceite', () => {
  // Sem `aceito` não há etiqueta. Uma propriedade booleana ausente vira
  // `false` no Vue se não tiver padrão: foi assim que "Aceite pendente"
  // continuou na tela de Termos depois de a tela parar de passar `aceito`.
  it('sem a propriedade aceito, não mostra etiqueta nenhuma', () => {
    expect(montar({}).find('.tag').exists()).toBe(false)
  })
  it('com aceito, mostra a etiqueta certa', () => {
    expect(montar({ aceito: false }).find('.tag').text()).toBe('Aceite pendente')
    expect(montar({ aceito: true }).find('.tag').text()).toBe('Versão atual aceita')
  })
})
