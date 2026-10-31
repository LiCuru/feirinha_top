import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'

// Conta da plataforma com API Pix (2026-10-22; só ela desde D73, 2026-10-26):
// a caixa de /financeiro nos estados indisponível / sem conta / pendente /
// ativa, e o que ela nunca mostra (segredos) e nunca deixa fazer sem senha.

const chamadas: { method: string; url: string; body?: any }[] = []
let situacao: any = { disponivel: true, motivo: null, conta: null, bancos: [
    { id: 'mercadopago', rotulo: 'Mercado Pago', api: 'mercadopago', credenciais: 'access_token', certificado: 'nenhum', guia: { passos: ['Tenha uma conta', 'Crie a aplicação', 'Copie o Access Token', 'Cole aqui', 'Para cortar o acesso, apague a aplicação'], urlPainel: 'https://www.mercadopago.com.br/developers/panel/app' } },
] }
let respostaAtivar: any = { ok: true, etapas: [{ etapa: 'Conexão com o banco', ok: true, detalhe: 'ok' }], conta: null }

vi.mock('../../utils/api', () => ({
    api: {
        get: vi.fn(async (url: string) => { chamadas.push({ method: 'GET', url }); return { ok: true, json: async () => situacao } }),
        post: vi.fn(async (url: string, body: any) => { chamadas.push({ method: 'POST', url, body }); return { ok: respostaAtivar.ok, status: respostaAtivar.ok ? 200 : 422, json: async () => respostaAtivar } }),
        putForm: vi.fn(async (url: string, form: FormData) => { chamadas.push({ method: 'PUT', url, body: Object.fromEntries(form.entries()) }); return { ok: true, status: 200, json: async () => ({ conta: situacao.conta }) } }),
        delete: vi.fn(async (url: string, opts: any) => { chamadas.push({ method: 'DELETE', url, body: JSON.parse(opts.body) }); return { ok: true, json: async () => ({}) } }),
    },
}))

import ContaBancariaPix from '../ContaBancariaPix.vue'

function montar(props: { canManage: boolean }) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(ContaBancariaPix, props) }) })
    return mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
}

beforeEach(() => { chamadas.length = 0; document.body.innerHTML = ''; situacao = { ...situacao, conta: null, disponivel: true, motivo: null } })

describe('ContaBancariaPix', () => {
    it('indisponível no servidor: mostra o motivo e nenhum botão', async () => {
        situacao = { ...situacao, disponivel: false, motivo: 'A confirmação automática pelo banco não está ligada neste servidor (PIX_BANCO_ATIVO).' }
        const w = montar({ canManage: true })
        await flushPromises()
        expect(w.text()).toContain('não está ligada neste servidor')
        expect(w.find('[data-test="cb-conectar"]').exists()).toBe(false)
        expect(chamadas[0]).toMatchObject({ method: 'GET', url: '/auth/financeiro/conta-bancaria' })
    })

    it('sem conta: explica que sem ela ninguém paga a mensalidade e oferece ligar (só para quem gerencia)', async () => {
        const w = montar({ canManage: true })
        await flushPromises()
        expect(w.find('[data-test="cb-plataforma-intro"]').text()).toContain('ninguém consegue pagar a mensalidade')
        expect(w.text()).toContain('Mercado Pago')
        expect(w.find('[data-test="cb-conectar"]').exists()).toBe(true)

        const leitor = montar({ canManage: false })
        await flushPromises()
        expect(leitor.find('[data-test="cb-conectar"]').exists()).toBe(false)
    })

    it('conta ativa: mostra o provedor, a conta e só os 4 últimos do token; nunca o segredo', async () => {
        situacao = { ...situacao, conta: { banco: 'mercadopago', banco_rotulo: 'Mercado Pago', ambiente: 'producao', chave_pix: 'LOJA_DA_MARIA #123', client_id_final: '1234', certificado_nome: null, status: 'ativa', webhook_registrado_em: '2026-10-21T12:00:00.000Z', ultimo_teste_em: '2026-10-21T12:00:00.000Z', ultimo_erro: null, ultimo_erro_em: null } }
        const w = montar({ canManage: true })
        await flushPromises()
        expect(w.text()).toContain('ativa')
        expect(w.text()).toContain('LOJA_DA_MARIA #123')
        expect(w.text()).toContain('Mercado Pago')
        expect(w.text()).toContain('…1234')
        expect(w.text()).toContain('confirmadas pelo provedor')
        expect(w.find('[data-test="cb-desligar"]').exists()).toBe(true)
        expect(w.find('[data-test="cb-ativar"]').text()).toContain('Testar de novo')
    })

    it('conta pendente com erro: pede para testar e mostra o último problema; ativar manda a senha e lista as etapas', async () => {
        situacao = { ...situacao, conta: { banco: 'mercadopago', banco_rotulo: 'Mercado Pago', ambiente: 'producao', chave_pix: '', client_id_final: '1234', certificado_nome: null, status: 'pendente', webhook_registrado_em: null, ultimo_teste_em: null, ultimo_erro: 'Aplicação com permissão proibida: pix.send', ultimo_erro_em: '2026-10-21T12:00:00.000Z' } }
        respostaAtivar = { ok: false, etapas: [{ etapa: 'Conexão com o banco', ok: true, detalhe: 'ok' }, { etapa: 'Permissões da aplicação', ok: false, detalhe: 'A aplicação tem permissão de mover dinheiro (pix.send).' }], conta: situacao.conta }
        const w = montar({ canManage: true })
        await flushPromises()
        expect(w.text()).toContain('Testar e ativar')
        expect(w.text()).toContain('pix.send')

        await w.find('[data-test="cb-ativar"]').trigger('click')
        await nextTick()
        const senha = document.querySelector('[data-test="cb-senha-acao"] input') as HTMLInputElement
        expect(senha).not.toBeNull()
        senha.value = 'Senha123!'
        senha.dispatchEvent(new Event('input'))
        await nextTick()
        ;(document.querySelector('[data-test="cb-confirmar-acao"]') as HTMLElement).click()
        await flushPromises()
        const post = chamadas.find((c) => c.method === 'POST')
        expect(post).toMatchObject({ url: '/auth/financeiro/conta-bancaria/ativar', body: { senha: 'Senha123!' } })
        expect(w.find('[data-test="cb-etapas"]').text()).toContain('mover dinheiro')
    })

    it('Mercado Pago é o padrão: só o Access Token, sem chave, Client ID nem certificado; salvar manda a chave e o Client ID vazios', async () => {
        const w = montar({ canManage: true })
        await flushPromises()
        await w.find('[data-test="cb-conectar"]').trigger('click')
        await nextTick()
        expect(document.querySelector('[data-test="cb-access-token"]')).not.toBeNull()
        expect(document.querySelector('[data-test="cb-chave"]')).toBeNull()
        expect(document.querySelector('[data-test="cb-client-id"]')).toBeNull()
        expect(document.querySelector('[data-test="cb-certificado"]')).toBeNull()
        expect(document.querySelector('[data-test="cb-aviso-token"]')?.textContent).toContain('vale para tudo')
        const vm = (w.findComponent(ContaBancariaPix).vm as any)
        vm.form.client_secret = 'APP_USR-1234567890-abcdefghij'; vm.form.senha = 'Senha123!'
        await nextTick()
        ;(document.querySelector('[data-test="cb-salvar"]') as HTMLElement).click()
        await flushPromises()
        const put = chamadas.find((c) => c.method === 'PUT')
        expect(put).toMatchObject({ url: '/auth/financeiro/conta-bancaria', body: { banco: 'mercadopago', chave_pix: '', client_id: '', client_secret: 'APP_USR-1234567890-abcdefghij', senha: 'Senha123!' } })
        expect((put as any).body.certificado).toBeUndefined()
    })

    it('banco de mentira: guia aberto, aviso de teste, sem campo de certificado; salvar manda só os textos', async () => {
        situacao = { ...situacao, bancos: [...situacao.bancos, { id: 'simulador', rotulo: 'Banco de Mentira (só testes)', api: 'bacen', credenciais: 'client_id_secret', certificado: 'nenhum', simulador: true, guia: { passos: ['Este banco não existe', 'Qualquer chave'], urlPainel: null } }] }
        const w = montar({ canManage: true })
        await flushPromises()
        await w.find('[data-test="cb-conectar"]').trigger('click')
        await nextTick()
        expect(document.querySelector('[data-test="cb-aviso-simulador"]')).toBeNull()

        const vm = (w.findComponent(ContaBancariaPix).vm as any)
        vm.form.banco = 'simulador'
        await nextTick()
        expect(document.querySelector('[data-test="cb-certificado"]')).toBeNull()
        expect(document.querySelector('[data-test="cb-aviso-simulador"]')?.textContent).toContain('Banco de mentira')
        expect(document.querySelector('[data-test="cb-guia"]')?.textContent).toContain('Este banco não existe')

        vm.form.chave_pix = 'qualquer@mentira'; vm.form.client_id = 'cliente-de-mentira'; vm.form.client_secret = 'segredo-de-mentira'; vm.form.senha = 'Senha123!'
        await nextTick()
        ;(document.querySelector('[data-test="cb-salvar"]') as HTMLElement).click()
        await flushPromises()
        const put = chamadas.find((c) => c.method === 'PUT')
        expect(put).toMatchObject({ url: '/auth/financeiro/conta-bancaria', body: { banco: 'simulador', chave_pix: 'qualquer@mentira', client_id: 'cliente-de-mentira', senha: 'Senha123!' } })
        expect((put as any).body.certificado).toBeUndefined()
    })
})
