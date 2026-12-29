import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AvisoSemSenha from '../AvisoSemSenha.vue'

describe('Aviso de cadastro de senha', () => {
  it.each(['criar um grupo', 'pedir para vender', 'alterar a chave Pix'])('explica como continuar ao %s', (acao) => {
    const mensagem = `Para ${acao}, a sua conta precisa ter uma senha. Cadastre em Configurações do seu perfil → Senha.`
    const aviso = mount(AvisoSemSenha, { props: { mensagem } })
    expect(aviso.text()).toContain(`para ${acao}.`)
    expect(aviso.text()).toContain('entrar pelo Google')
    expect(aviso.text()).not.toContain('Configurações')
  })

  it('orienta mesmo sem a descrição da ação', () => {
    const aviso = mount(AvisoSemSenha, { props: { mensagem: '' } })
    expect(aviso.text()).toContain('para continuar.')
  })
})
