import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import naive from 'naive-ui'
import { setGrupoContexto } from '../../stores/GrupoContexto'
import ModalNovoAnuncio from '../mercado/ModalNovoAnuncio.vue'
import { blankVariante } from '../mercado/useMercadoCompras'
import { useMercadoAnuncios } from '../mercado/useMercadoAnuncios'

const { ctx, post } = vi.hoisted(() => ({ ctx: {}, post: vi.fn() }))
vi.mock('../mercado/useMercado', () => ({ useMercadoCtx: () => ctx }))
vi.mock('../../utils/api', () => ({
  api: { post, get: async () => ({ ok: true, json: async () => [] }) },
  getDeviceInfo: () => ({}),
}))

afterEach(() => {
  sessionStorage.clear()
  setGrupoContexto(null)
  vi.clearAllMocks()
})

function montar() {
  const produto = ref({
    titulo: 'Cesta', descricao: '', tags: [] as string[], atividade_ids: [] as string[],
    unidades_tipo: [{ ...blankVariante(), preco: 15 }], responsavel_pessoa_id: null as string | null,
    perecivel: null as boolean | null, enviavel_correios: false, origem_animal: false,
    registro_sanitario: '', peso_gramas: null as number | null, altura_cm: null as number | null,
  })
  const erro = vi.fn()
  const Host = defineComponent({
    setup() {
      const compras = {
        novoForm: produto, novoImagemIds: ref([]), novoImagemPreviews: ref([]), novoOrigem: ref(null),
        meusAtividades: ref([]), provenanciaCarregada: ref(true), showNovoModal: ref(true),
        showVendedorOnboarding: ref(false), irMeusAnuncios: vi.fn(),
      }
      type Partes = Parameters<typeof useMercadoAnuncios>
      const anuncios = useMercadoAnuncios(
        { message: { error: erro, success: vi.fn() } } as unknown as Partes[0],
        {} as Partes[1], compras as unknown as Partes[2],
      )
      Object.assign(ctx, compras, anuncios)
      return () => h(ModalNovoAnuncio)
    },
  })
  const w = mount(Host, {
    global: {
      plugins: [naive],
      stubs: { teleport: true },
    },
  })
  const clicar = (nome: string) => w.get(`[data-test="${nome}"]`).trigger('click')
  return { w, produto, erro, clicar }
}

describe('Anunciar produto', () => {
  it('mantém as opções preenchidas ao recolher as seções e trocar a entrega', async () => {
    const { w, produto, erro, clicar } = montar()
    expect(w.find('details[open]').exists()).toBe(false)
    await w.get('.adicionar-opcao').trigger('click')
    expect(produto.value.unidades_tipo).toHaveLength(2)
    await w.get('.cabecalho-opcao button').trigger('click')
    expect(produto.value.unidades_tipo).toHaveLength(1)
    produto.value.unidades_tipo[0]!.preco = 15
    await w.get('[data-test="novo-perecivel-nao"] input').setValue(true)
    expect(w.find('#peso-anuncio').exists()).toBe(true)
    await clicar('btn-publicar')
    expect(erro).toHaveBeenCalledWith(expect.stringMatching(/peso/))
    expect(post).not.toHaveBeenCalled()
    produto.value.peso_gramas = 500
    produto.value.altura_cm = 12
    await w.get('[data-test="novo-perecivel-sim"] input').setValue(true)
    expect(w.find('#peso-anuncio').exists()).toBe(false)
    expect(produto.value.enviavel_correios).toBe(false)
    await w.get('[data-test="novo-perecivel-nao"] input').setValue(true)
    expect(produto.value).toMatchObject({ enviavel_correios: true, peso_gramas: 500, altura_cm: 12 })
  })

  it('reabre o rascunho e mantém o aviso de vínculo público fora da seção recolhível', async () => {
    sessionStorage.setItem('mercado:novoModal:form', JSON.stringify({
      titulo: 'Cesta', descricao: 'Do quintal', tags: ['Frutas'], atividade_ids: ['a1'],
      unidades_tipo: [blankVariante()], enviavel_correios: true, perecivel: false, largura_cm: 15,
    }))
    const { w } = montar()
    expect(w.get('.producao').attributes('open')).toBeDefined()
    expect(w.get('.medidas').attributes('open')).toBeDefined()
    expect(w.get('textarea').element.closest('details')?.open).toBe(true)
    expect(w.find('[data-test="novo-producao-etiqueta"]').exists()).toBe(true)
    expect(w.get('.anuncio > .aviso').text()).toContain('públicos')
  })

  it('só envia o anúncio do grupo depois de confirmar, com o registro de origem animal', async () => {
    setGrupoContexto({ id: 'g1', nome: 'Feira local' })
    const { w, produto, clicar } = montar()
    produto.value.responsavel_pessoa_id = 'grupo'
    await w.get('[data-test="novo-perecivel-sim"] input').setValue(true)
    await w.get('[data-test="novo-origem-animal"] .n-checkbox-box').trigger('click')
    await w.get('#registro-anuncio').setValue('SIM 123')
    await clicar('btn-publicar')
    expect(w.get('.confirm-hint').text()).toContain('Feira local')
    expect(post).not.toHaveBeenCalled()
    post.mockResolvedValueOnce({ ok: true, json: async () => ({ aprovacao_pendente: true }) })
    await clicar('btn-publicar-confirmar')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/produtos', expect.objectContaining({
      titulo: 'Cesta', origem_animal: true, registro_sanitario: 'SIM 123',
      do_grupo: true, perecivel: true, enviavel_correios: false, peso_gramas: null,
    }))
  })
})
