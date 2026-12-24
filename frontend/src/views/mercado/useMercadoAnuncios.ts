// Meus anúncios: anunciar, editar, etiquetas, vincular produção,
// sementes crioulas, aprovar/reprovar, pausar, excluir e recuperar.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../../utils/sessaoNoPedido'
import { abrirCampoDeEtiqueta } from '../../utils/etiquetaEnter'
import { NOME_DA_FEIRINHA } from '../../utils/nomeDaFeirinha'
import { computed, ref, watch, h, nextTick } from 'vue'
import { NTag } from 'naive-ui'
import { api, getDeviceInfo } from '../../utils/api'
import { comprimirParaUpload, prepararArquivoParaEnvio } from '../../utils/imageCompression'
import { DONO_GRUPO_ANUNCIO } from '../../stores/GrupoPessoas'
import { grupoContexto } from '../../stores/GrupoContexto'
import { acessoDe } from '../../stores/GrupoPermissoes'
import { historicoAnuncioLabel } from '../../utils/historicoAnuncio'
import { useBackButtonClose } from '../../utils/backButtonClose'
import { persistRef } from '../../utils/persistState'
import ENDERECO_DE_REDE_DA_API from '../../environment/environment'
import type {
  AnuncioExcluido, AtividadeTipo, EditVariante, HistoricoEvento, Produto, ProdutoImg, ProvenanciaOpcao,
  ResponsavelHistoricoLinha,
} from './tipos'
import type { MercadoBase } from './useMercadoBase'
import type { MercadoCarrinho } from './useMercadoCarrinho'
import type { MercadoCompras } from './useMercadoCompras'
import { formatData } from './useMercadoBase'
import { blankVariante } from './useMercadoCompras'

export const ROTULO_TIPO: Record<AtividadeTipo, string> = { plantio: 'Plantio', colheita: 'Colheita', fabricacao: 'Fabricação' }
/** "Colheita" / "Fabricação (secagem)". */
export function rotuloTipoAtividade(tipo: AtividadeTipo, subtipo: string | null | undefined): string {
  const base = ROTULO_TIPO[tipo] ?? tipo
  return subtipo ? `${base} (${subtipo})` : base
}
/** Primeiro o que a pessoa reconhece — o nome do produto — e depois o tipo da produção. */
export function nomeProvenancia(a: ProvenanciaOpcao): string {
  return a.nome?.trim() || 'Sem nome'
}
export function rotuloProvenancia(a: ProvenanciaOpcao): string {
  const nome = nomeProvenancia(a)
  const tipo = rotuloTipoAtividade(a.tipo, a.subtipo)
  return a.data ? `${nome} — ${tipo} · ${formatData(a.data)}` : `${nome} — ${tipo}`
}
// Each option carries `nome` + `data` separately so `renderProvOption` can show
// "Nome — tipo" (bold) on the first line and the date beneath it. `label` is
// the combined string kept for the value/accessibility/filter fallback.
export function provOption(a: ProvenanciaOpcao) {
  return {
    label: rotuloProvenancia(a),
    value: a.id,
    nome: `${nomeProvenancia(a)} — ${rotuloTipoAtividade(a.tipo, a.subtipo)}`,
    data: a.data ? formatData(a.data) : null,
    // 2026-11-29: sem foto não se vincula — a opção aparece, apagada, dizendo
    // o porquê (o servidor recusa de qualquer jeito). `undefined` = lista
    // guardada de antes desta regra: deixa escolher e o servidor decide.
    semFoto: a.tem_foto === false,
    disabled: a.tem_foto === false,
  }
}
// Tag compacta no seletor múltiplo: só "Nome — tipo" (a data fica na lista de baixo).
export function renderProvTag({ option, handleClose }: { option: { nome?: string; label?: string }; handleClose: () => void }) {
  return h(NTag, { closable: true, size: 'small', round: true, onClose: (e: MouseEvent) => { e.stopPropagation(); handleClose() } }, { default: () => option.nome ?? option.label ?? '' })
}

// Two-line option: bold "nome — tipo", date underneath. Used as :render-label
// on the Vincular selects (applies to both the menu options and the trigger).
export function renderProvOption(option: { nome?: string; data?: string | null; label?: string; semFoto?: boolean }) {
  if (option.nome == null) return option.label ?? ''
  return h('div', { class: 'prov-opt' }, [
    h('div', { class: 'prov-opt-nome' }, option.nome),
    option.data ? h('div', { class: 'prov-opt-data' }, option.data) : null,
    option.semFoto ? h('div', { class: 'prov-opt-data', 'data-test': 'prov-sem-foto' }, 'Sem foto — adicione uma foto na aba Produção para vincular') : null,
  ])
}

/** Valor do seletor "De quem é" a partir do anúncio: a pessoa, 'grupo' ou vazio. */
export function donoDoForm(p: Produto): string | null {
  if (p.do_grupo) return DONO_GRUPO_ANUNCIO
  return p.responsavel?.id ?? p.responsavel_pessoa_id ?? null
}
/** Corpo do "De quem é" para a API. 'grupo' → do_grupo; pessoa → responsavel;
 *  vazio → na criação nada (automático), na edição null (volta para quem publicou). */
export function corpoDono(v: string | null, edicao = false): Record<string, unknown> {
  if (v === DONO_GRUPO_ANUNCIO) return { responsavel_pessoa_id: null, do_grupo: true }
  if (v) return { responsavel_pessoa_id: v, do_grupo: false }
  return edicao ? { responsavel_pessoa_id: null, do_grupo: false } : {}
}

// Rótulos compartilhados com o "i" dos cards de Produção/Finanças (2026-10-23).
export function historicoLabel(e: HistoricoEvento): string {
  return historicoAnuncioLabel(e.tipo, e.detalhe)
}
export function fmtDataExclusao(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR')
}
// O texto do cadastro, da edição e do modal do card: diz os DOIS lugares onde
// a etiqueta aparece (antes só falava de Finanças, onde ela fica atrás de um botão).
export const EXPLICACAO_ETIQUETAS = `Até 4 etiquetas por anúncio. A etiqueta aparece no anúncio e vira filtro no topo da ${NOME_DA_FEIRINHA} para quem compra. Em Finanças, o botão "Por etiqueta" soma ganhos e gastos de cada uma.`
export const RESPONSAVEL_ORIGEM: Record<string, string> = {
  criacao: 'no anúncio',
  herdado: 'herdada da produção',
  edicao: 'alterada',
}

export function useMercadoAnuncios(parteBase: MercadoBase, parteCarrinho: MercadoCarrinho, parteCompras: MercadoCompras) {
  const {
    authStore, compras, loadProdutos, message, router,
  } = parteBase
  const {
    produtosCompradosServidor,
  } = parteCarrinho
  const {
    carregarProvenancia, carregarTagsExistentes, ensureSementesAuthChecked, irMeusAnuncios, meusAnuncios,
    meusAtividades, novoForm, novoImagemIds, novoImagemPreviews, novoOrigem, pendentesAprovacao,
    provenanciaCarregada, sementesAuthChecked, sementesAuthorized, showNovoModal, showVendedorOnboarding,
  } = parteCompras

  // ── Inline product rating (Phase 2/3, surfaced on the card) ─────────────────
  // Set of product ids the user has bought at least once. Anchors the "Sua
  // nota" widget — only buyers see it. Cancelled orders are excluded so a
  // throwaway pending+cancel cycle doesn't grant rating rights.
  const produtosComprados = computed<Set<string>>(() => {
    const set = new Set<string>(produtosCompradosServidor.value)
    for (const c of compras.value) {
      if (c.status === 'cancelado') continue
      for (const i of c.itens) {
        // Compra items reuse the produto_id column; fall back to the legacy
        // post_id field if the API ever drops it.
        const pid = (i as any).produto_id ?? (i as any).post_id
        if (pid) set.add(pid)
      }
    }
    return set
  })
  function comprouProduto(produtoId: string): boolean {
    return produtosComprados.value.has(produtoId)
  }
  // Sellers can't rate their own product (CompraService.create refuses
  // self-buys, so no qualifying compra ever exists for the owner). The card
  // uses this to hide the rating row entirely instead of showing the disabled
  // hint — which would be confusing on your own listing.
  function isOwnProduto(p: Produto): boolean {
    return !!authStore.user?.id && p.vendedor?.id === String(authStore.user.id)
  }
  /** Erro de publicação que pede ação fora do modal (cadastro fiscal). */
  const erroPublicar = ref<string | null>(null)
  watch(showNovoModal, (v) => { if (!v) erroPublicar.value = null })
  function irResolverPublicar() {
    showNovoModal.value = false
    if (grupoContexto.value) void router.push({ name: 'atualizar-grupo', params: { grupoId: grupoContexto.value.id } })
    else void router.push({ name: 'perfil' })
  }
  // Browser/system back closes the Anunciar produto modal instead of leaving Mercado.
  useBackButtonClose(showNovoModal)
  const criando = ref(false)
  /** "Publicar anúncio?" — confirmação contra o clique sem querer (2026-10-20). */
  const showConfirmarPublicar = ref(false)
  useBackButtonClose(showConfirmarPublicar)

  function addVariante() {
    novoForm.value.unidades_tipo.push(blankVariante())
  }
  function removeVariante(i: number) {
    if (novoForm.value.unidades_tipo.length <= 1) return
    novoForm.value.unidades_tipo.splice(i, 1)
  }
  const uploadingImg = ref(false)
  const unidadeOptions = ['kg', 'g', 'unidade', 'dúzia', 'maço', 'l', 'ml', 'caixa', 'pacote', 'envelope', 'vaso'].map((u) => ({ label: u, value: u }))
  // Só produções do dono da venda (2026-10-26): sob a lente, as do grupo; sem
  // lente, as pessoais. O servidor recusa o resto; aqui é para a lista não
  // mostrar uma produção guardada de outra lente (persistRef abaixo) ou vinda
  // antes de a lente trocar.
  const atividadeOptions = computed(() => meusAtividades.value
    .filter((a) => (a.grupo_id ?? null) === (grupoContexto.value?.id ?? null))
    .map(provOption))
  /** Rótulo de uma atividade escolhida (lista sob o seletor múltiplo). */
  function rotuloProvenanciaPorId(id: string): string {
    const a = meusAtividades.value.find((x) => x.id === id)
    return a ? rotuloProvenancia(a) : 'Atividade'
  }

  // Edit provenance links on an existing listing (from "Meus anúncios"). Opens a
  // small modal pre-filled with the listing's current links; saving PUTs the new
  // (or cleared) links and refreshes the list.
  const showVincularModal = ref(false)
  const vincularProduto = ref<Produto | null>(null)
  // D42: o responsável viaja junto com o vínculo (sob a lente). Campo PRÓPRIO
  // do modal — antes lia editForm, que podia estar vazio ou de outro anúncio e
  // limpava o "de quem é" sem ninguém pedir.
  const vincularForm = ref<{ atividade_ids: string[]; responsavel_pessoa_id: string | null }>({ atividade_ids: [], responsavel_pessoa_id: null })
  const salvandoVinculo = ref(false)
  // Browser/system back closes the Vincular modal instead of leaving Mercado.
  useBackButtonClose(showVincularModal)
  // O dropdown de produção dentro do modal também entra na pilha do Back: no
  // celular, voltar fecha primeiro a lista aberta, e só o segundo Back fecha
  // o modal — em vez de fechar o modal com a lista ainda na tela.
  const vincularSelectAberto = ref(false)
  useBackButtonClose(vincularSelectAberto)
  watch(showVincularModal, (aberto) => { if (!aberto) vincularSelectAberto.value = false })
  // O mesmo para o seletor de produção dentro do "+ Anunciar produto" (2026-10-26).
  const novoProvSelectAberto = ref(false)
  useBackButtonClose(novoProvSelectAberto)
  watch(showNovoModal, (aberto) => { if (!aberto) novoProvSelectAberto.value = false })

  // ── Survive a page reload (sessionStorage) ──────────────────────────────────
  // Keep the "+ Anunciar produto" and "Vincular produção" modals (and everything
  // typed into them) open across an F5. The provenance option lists are persisted
  // too so the Vincular selects render instantly; onMounted still refreshes them.
  persistRef('mercado:novoModal:show', showNovoModal)
  persistRef('mercado:novoModal:form', novoForm)
  persistRef('mercado:novoModal:imgIds', novoImagemIds)
  persistRef('mercado:novoModal:imgPreviews', novoImagemPreviews)
  persistRef('mercado:vincularModal:show', showVincularModal)
  persistRef('mercado:vincularModal:produto', vincularProduto)
  persistRef('mercado:vincularModal:form', vincularForm)
  persistRef('mercado:prov:atividades', meusAtividades)
  function abrirVincular(p: Produto) {
    vincularProduto.value = p
    vincularForm.value = { atividade_ids: [...(p.atividade_ids ?? [])], responsavel_pessoa_id: donoDoForm(p) }
    provenanciaCarregada.value = false
    void carregarProvenancia()
    showVincularModal.value = true
  }
  async function salvarVinculo() {
    if (!vincularProduto.value) return
    salvandoVinculo.value = true
    try {
      const res = await api.put(`/auth/produtos/${vincularProduto.value.id}`, {
        atividade_ids: vincularForm.value.atividade_ids,
        // D42: null limpa (volta para quem publicou); 'grupo' = do grupo; só sob a lente.
        ...(grupoContexto.value ? corpoDono(vincularForm.value.responsavel_pessoa_id, true) : {}),
      })
      if (res.ok) {
        message.success('Vínculos atualizados!')
        showVincularModal.value = false
        irMeusAnuncios()
      } else {
        const body = await res.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível atualizar')
      }
    } catch { message.error('Erro de conexão') } finally { salvandoVinculo.value = false }
  }

  // ── Provenance preview (visualize before linking) ───────────────────────────
  // Lets the seller actually SEE the atividade — photos, notes, dates — before
  // committing the link. Opens AtividadeDetailView in a modal stacked over the
  // anúncio modal (which stays open, mid-edit, with the selection intact).
  const showProvPreview = ref(false)
  const provPreviewId = ref<string | null>(null)
  // Abre por cima do modal de vincular: no celular, Back fecha o preview e
  // devolve o modal de baixo com a seleção intacta (a pilha cuida da ordem).
  useBackButtonClose(showProvPreview)
  function previewProvenancia(id: string | null) {
    if (!id) return
    provPreviewId.value = id
    showProvPreview.value = true
  }
  watch(() => novoForm.value?.semente_crioula, async (v) => {
    if (v) await ensureSementesAuthChecked()
  })

  // Publish gate. Title is always required. Preço must be > 0 unless the listing
  // is a donation (sementes podem ser doadas; preço 0 é válido). When
  // `semente_crioula` is ticked, the seller must be authorized (server-side
  // gate) AND have ticked the Lei 10.711/2003 attestation. Both checks
  // duplicated here for the disabled-button UX.
  const podeAnunciar = computed(() => {
    const f = novoForm.value
    if (f.titulo.trim().length < 2) return false
    if (!f.unidades_tipo || f.unidades_tipo.length === 0) return false
    // Each variant must declare a unidade + a positive granularity + a valid
    // initial-stock count. Price is allowed to be zero only on doação listings;
    // otherwise at least one variant needs a positive price (and any variant
    // that has a price must have it be >= 0).
    for (const v of f.unidades_tipo) {
      if (!v.unidade || !v.unidade.trim()) return false
      if (v.quantidade_por_unidade == null || v.quantidade_por_unidade <= 0) return false
      if (v.preco == null || v.preco < 0) return false
      if (v.quantidade_inicial == null || v.quantidade_inicial < 0 || !Number.isInteger(v.quantidade_inicial)) return false
    }
    if (!f.is_doacao && !f.unidades_tipo.some((v) => (v.preco ?? 0) > 0)) return false
    if (f.semente_crioula) {
      if (!sementesAuthChecked.value || !sementesAuthorized.value) return false
      if (!f.compliance_attested) return false
    }
    return true
  })

  // ── Reprovar (a fila de aprovação, o outro desfecho) ────────────────────────
  const reprovandoId = ref<string | null>(null)
  const anuncioToReprovar = ref<Produto | null>(null)
  const reprovarMotivo = ref('')
  const anuncioReprovarOpen = computed<boolean>({
    get: () => anuncioToReprovar.value !== null,
    set: (v) => { if (!v) anuncioToReprovar.value = null },
  })
  useBackButtonClose(anuncioReprovarOpen)

  function confirmarReprovar(p: Produto) {
    reprovarMotivo.value = ''
    anuncioToReprovar.value = p
  }

  async function doReprovarConfirmed() {
    const p = anuncioToReprovar.value
    if (!p) return
    reprovandoId.value = p.id
    try {
      const r = await api.post(`/auth/produtos/${p.id}/reprovar`, { motivo: reprovarMotivo.value.trim() || undefined })
      if (r.ok) {
        pendentesAprovacao.value = pendentesAprovacao.value.filter((x) => x.id !== p.id)
        anuncioToReprovar.value = null
        message.success('Anúncio reprovado — quem enviou foi notificado')
      } else {
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível reprovar o anúncio')
      }
    } catch {
      message.error('Erro de conexão')
    } finally {
      reprovandoId.value = null
    }
  }
  const showHistorico = ref(false)
  useBackButtonClose(showHistorico)
  const historicoEventos = ref<HistoricoEvento[]>([])
  const historicoTitulo = ref('')
  const loadingHistorico = ref(false)


  async function abrirHistorico(p: Produto) {
    historicoTitulo.value = p.titulo ?? 'Anúncio'
    historicoEventos.value = []
    showHistorico.value = true
    loadingHistorico.value = true
    try {
      const r = await api.get(`/auth/produtos/${p.id}/historico`)
      if (r.ok) historicoEventos.value = await r.json()
      else message.error('Não foi possível carregar o histórico')
    } catch {
      message.error('Erro de conexão')
    } finally {
      loadingHistorico.value = false
    }
  }
  watch(showNovoModal, (aberto) => { if (!aberto) novoOrigem.value = null })
  // Produção da etiqueta (2026-11-27): qual etiqueta do anúncio vira o card de
  // Produção. Só vale enquanto a etiqueta continuar no anúncio; nome de produção
  // pede ao menos 2 letras. No grupo, criar produção pede producao/gerenciar.
  const novoProducaoDaEtiqueta = ref<string | null>(null)
  watch(showNovoModal, () => { novoProducaoDaEtiqueta.value = null })
  const etiquetasParaProducao = computed(() => (novoForm.value.tags ?? []).map((t) => t.trim()).filter((t) => t.length >= 2))
  const podeCriarProducao = computed(() => !grupoContexto.value || acessoDe('producao') === 'gerenciar')
  const producaoDaEtiquetaEscolhida = computed(() =>
    novoProducaoDaEtiqueta.value && podeCriarProducao.value && etiquetasParaProducao.value.includes(novoProducaoDaEtiqueta.value)
      ? novoProducaoDaEtiqueta.value : null)
  watch(etiquetasParaProducao, (lista) => { if (novoProducaoDaEtiqueta.value && !lista.includes(novoProducaoDaEtiqueta.value)) novoProducaoDaEtiqueta.value = null })
  async function onPickImagem(e: Event) {
    const input = e.target as HTMLInputElement
    const original = input.files?.[0]
    if (!original) return
    uploadingImg.value = true
    try {
      // Reduz no navegador antes de enviar (economia de dados; HEIC vira JPEG). O servidor normaliza ao guardar.
      let file: File
      try { file = await comprimirParaUpload(original) }
      catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return }
      const form = new FormData()
      form.append('file', file, file.name)
      const di = getDeviceInfo()
      const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
        method: 'POST',
        credentials: CREDENCIAIS_DA_SESSAO,
        headers: {
          ...cabecalhoDeSessao(),
          'x-device-info': JSON.stringify({
            user_agent: di.user_agent, device_type: di.device_type, screen_resolution: di.screen_resolution,
            screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
          }),
        },
        body: form,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? data?.message ?? 'Falha ao enviar imagem'); return }
      novoImagemIds.value.push(data.imagem.id)
      novoImagemPreviews.value.push(data.imagem.imagem_url ?? '')
    } catch { message.error('Erro ao enviar imagem') } finally { uploadingImg.value = false; input.value = '' }
  }
  function removerNovaImagem(i: number) {
    novoImagemIds.value.splice(i, 1)
    novoImagemPreviews.value.splice(i, 1)
  }
  useBackButtonClose(showVendedorOnboarding)
  // F5 / pull-to-refresh não fecha o onboarding: quem está no meio do cadastro
  // (anexando documentos, conferindo requisitos) volta para onde estava.
  persistRef('mercado:vendedorOnboarding:show', showVendedorOnboarding)

  const showAutorizacaoModal = ref(false)
  const enviandoAutorizacao = ref(false)
  const uploadingDoc = ref(false)
  const autForm = ref<{
    categoria: 'assentado' | 'indigena' | 'quilombola' | 'outro' | null
    observacao: string
  }>({ categoria: null, observacao: '' })
  const autDocs = ref<{ imagem_id: string; descricao: string; preview: string }[]>([])
  useBackButtonClose(showAutorizacaoModal)

  function abrirSolicitacao() {
    autForm.value = { categoria: null, observacao: '' }
    autDocs.value = []
    showAutorizacaoModal.value = true
  }

  async function onPickDocumento(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      message.error('Documento muito grande (máximo 5MB)')
      input.value = ''
      return
    }
    uploadingDoc.value = true
    try {
      const form = new FormData()
      const arquivo = await prepararArquivoParaEnvio(file)
      form.append('file', arquivo, arquivo.name)
      // Documento de identificação → bucket PRIVADO (só moderação vê);
      // preview local, o servidor não devolve URL de propósito.
      const res = await api.postForm('/auth/vendedor/autorizacao/documento', form)
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.imagem?.id) {
        message.error(data?.error ?? 'Falha ao enviar documento')
        return
      }
      autDocs.value.push({
        imagem_id: data.imagem.id,
        descricao: file.name,
        preview: URL.createObjectURL(file),
      })
    } catch {
      message.error('Erro ao enviar documento')
    } finally {
      uploadingDoc.value = false
      input.value = ''
    }
  }
  function removerDocumento(i: number) {
    autDocs.value.splice(i, 1)
  }

  async function enviarSolicitacao() {
    if (!autForm.value.categoria || autDocs.value.length === 0) return
    enviandoAutorizacao.value = true
    try {
      const res = await api.post('/auth/sementes/autorizacao', {
        categoria: autForm.value.categoria,
        documentos: autDocs.value.map((d) => ({ imagem_id: d.imagem_id, descricao: d.descricao })),
        observacao: autForm.value.observacao.trim() || null,
      })
      if (res.ok) {
        message.success('Solicitação enviada — aguarde a revisão da moderação.')
        showAutorizacaoModal.value = false
      } else {
        const body = await res.json().catch(() => ({}))
        message.error(body?.error ?? 'Falha ao enviar solicitação')
      }
    } catch {
      message.error('Erro de conexão')
    } finally {
      enviandoAutorizacao.value = false
    }
  }

  /** O que falta no formulário antes de publicar — null quando está pronto. */
  function pendenciaPublicar(): string | null {
    const f0 = novoForm.value
    // Mesma regra do backend: Correios cota pelo peso — sem peso declarado o
    // cálculo cairia no default de 500 g e a diferença sai do bolso de quem
    // posta. Barra aqui para o vendedor corrigir sem perder o formulário.
    if (f0.enviavel_correios && !f0.peso_gramas) return 'Para envio pelos Correios, informe o peso do produto — o frete é calculado por ele'
    if (f0.perecivel == null) return 'Informe se o produto é perecível — isso decide a janela de arrependimento do comprador'
    return null
  }
  /** "Publicar anúncio": valida primeiro (o erro aparece sem abrir nada) e só então pede a confirmação. */
  function pedirConfirmacaoPublicar() {
    const pendencia = pendenciaPublicar()
    if (pendencia) { message.error(pendencia); return }
    showConfirmarPublicar.value = true
  }
  async function confirmarPublicar() {
    if (criando.value) return
    await criarProduto()
    showConfirmarPublicar.value = false
  }
  async function criarProduto() {
    const pendencia = pendenciaPublicar()
    if (pendencia) { message.error(pendencia); return }
    criando.value = true
    try {
      const f = novoForm.value
      const res = await api.post('/auth/produtos', {
        titulo: f.titulo.trim(),
        descricao: f.descricao.trim() || null,
        tags: f.tags,
        // Phase A: N variants in one request. Each variant carries unidade,
        // quantidade_por_unidade (granularity in the base unit), optional
        // rotulo, preco (per pack), and quantidade_inicial (units minted on
        // creation in 'disponivel' status). Doação coerces every variant's
        // price to 0; otherwise we send what the seller typed.
        unidades_tipo: f.unidades_tipo.map((v) => ({
          unidade: v.unidade,
          quantidade_por_unidade: v.quantidade_por_unidade,
          rotulo: v.rotulo.trim() || null,
          preco: f.is_doacao ? 0 : (v.preco ?? 0),
          quantidade_inicial: v.quantidade_inicial ?? 0,
        })),
        semente_crioula: f.semente_crioula,
        is_doacao: f.is_doacao,
        // Only forwarded as `true` when the user explicitly ticked the
        // Lei 10.711/2003 attestation on a semente-crioula listing. Server
        // stamps the timestamp from this boolean (it ignores
        // `compliance_attested = true` on non-semente listings).
        compliance_attested: f.semente_crioula && f.compliance_attested,
        // D80: origem animal leva o registro da inspeção; sem a marca, nada vai.
        origem_animal: f.origem_animal,
        registro_sanitario: f.origem_animal ? f.registro_sanitario.trim() : null,
        // Frete: só produtos não perecíveis viajam pelos Correios; peso e
        // dimensões (por unidade) alimentam a cotação.
        enviavel_correios: f.enviavel_correios,
        perecivel: f.perecivel,
        peso_gramas: f.enviavel_correios ? f.peso_gramas : null,
        altura_cm: f.enviavel_correios ? f.altura_cm : null,
        largura_cm: f.enviavel_correios ? f.largura_cm : null,
        comprimento_cm: f.enviavel_correios ? f.comprimento_cm : null,
        imagem_ids: novoImagemIds.value,
        // Produções escolhidas no "Vincular produção" do cadastro. Até
        // 2026-11-27 só iam quando o modal vinha do card da produção: o seletor
        // tinha voltado ao cadastro em 26/10, mas a escolha feita num anúncio
        // em branco era descartada em silêncio.
        ...(f.atividade_ids.length ? { atividade_ids: f.atividade_ids } : {}),
        // Produção da etiqueta: a API cria (ou reaproveita) e vincula.
        ...(producaoDaEtiquetaEscolhida.value ? { producao_da_etiqueta: producaoDaEtiquetaEscolhida.value } : {}),
        // D42: só quando escolhido; ausente = herda da produção vinculada ou,
        // sem ela, é de quem anuncia (2026-10-20). "Do grupo" (sem produtor,
        // sem repasse) vai como do_grupo.
        ...(grupoContexto.value ? corpoDono(f.responsavel_pessoa_id) : {}),
      })
      if (res.ok) {
        const feito = await res.json().catch(() => ({}))
        // Anúncio de grupo (2026-12-20): ele não aparece na feirinha na hora,
        // vai para a fila de aprovação do grupo. A mensagem diz isso, em vez
        // de "publicado". O servidor manda `aprovacao_pendente`; sem o campo
        // (resposta antiga), vale a lente em que a pessoa está.
        const paraAprovacao = typeof feito?.aprovacao_pendente === 'boolean' ? feito.aprovacao_pendente : !!grupoContexto.value
        if (paraAprovacao) message.success('Anúncio enviado para a aprovação do grupo. Ele aparece na feirinha depois de aprovado.', { duration: 7000 })
        else message.success('Anúncio publicado!')
        // O anúncio saiu, mas a produção da etiqueta pode ter falhado: avisa.
        if (feito?.producao_da_etiqueta_erro) message.warning(`O anúncio foi publicado, mas a produção da etiqueta não foi criada: ${feito.producao_da_etiqueta_erro}`, { duration: 9000 })
        else if (feito?.producao_da_etiqueta && feito.producao_da_etiqueta.vinculada === false) message.warning(`Produção “${feito.producao_da_etiqueta.nome}” ${feito.producao_da_etiqueta.produto_artesanal_criado ? 'criada na aba Produção' : 'já existia na aba Produção'}, mas ainda não foi vinculada ao anúncio: ela não tem registro com foto. Cadastre lá uma produção com foto para ela aparecer na vitrine.`, { duration: 12000 })
        else if (feito?.producao_da_etiqueta?.produto_artesanal_criado) message.info(`Produção “${feito.producao_da_etiqueta.nome}” criada na aba Produção.`, { duration: 6000 })
        showNovoModal.value = false; irMeusAnuncios()
      }
      else {
        const body = await res.json().catch(() => ({}))
        const msg: string = body?.error ?? 'Não foi possível publicar'
        // Cadastro fiscal: a solução está em outra tela — fica inline com a porta.
        if (/cadastro fiscal/i.test(msg)) erroPublicar.value = msg
        else message.error(msg)
      }
    } catch { message.error('Erro de conexão') } finally { criando.value = false }
  }
  async function alternarAtivo(p: Produto) {
    const r = await api.put(`/auth/produtos/${p.id}`, { ativo: !p.ativo })
    if (r.ok) irMeusAnuncios()
  }
  async function removerAnuncio(p: Produto) {
    const r = await api.delete(`/auth/produtos/${p.id}`)
    if (r.ok) { message.success('Anúncio excluído (pode ser recuperado em “Anúncios excluídos”)'); irMeusAnuncios() }
  }
  const anunciosExcluidos = ref<AnuncioExcluido[]>([])
  const anunciosExcluidosVisivel = ref(false)
  const anunciosExcluidosLoading = ref(false)
  const anuncioRestaurandoId = ref<string | null>(null)
  useBackButtonClose(anunciosExcluidosVisivel)
  async function carregarAnunciosExcluidos() {
    anunciosExcluidosLoading.value = true
    try {
      const r = await api.get('/auth/produtos/excluidos')
      if (r.ok) anunciosExcluidos.value = await r.json()
      else { anunciosExcluidos.value = []; message.error('Erro ao carregar anúncios excluídos') }
    } catch { message.error('Erro de conexão') }
    finally { anunciosExcluidosLoading.value = false }
  }
  function abrirAnunciosExcluidos() {
    anunciosExcluidosVisivel.value = true
    void carregarAnunciosExcluidos()
  }
  /** Anúncio da lixeira em recuperação: "Recuperar" abre a edição e o "Salvar" conclui (2026-10-20). */
  const recuperandoAnuncio = ref<AnuncioExcluido | null>(null)
  function recuperarAnuncio(a: AnuncioExcluido) {
    recuperandoAnuncio.value = a
    abrirEditar(a)
  }
  /**
   * Conclui a recuperação depois do PUT da edição.
   *
   * Só o EXCLUÍDO precisa do `restaurar` (limpa o carimbo de exclusão). O
   * reprovado não: a própria edição já zera a reprovação e devolve o anúncio à
   * fila do grupo — chamar `restaurar` depois dava "não está excluído nem
   * reprovado" como se fosse erro. O esgotado também não: na lente do grupo a
   * edição o manda à fila; na pessoal ele volta sozinho quando o estoque salvo
   * é > 0 (sem estoque, segue na lixeira).
   */
  async function concluirRecuperacao(a: AnuncioExcluido): Promise<void> {
    const comEstoque = editForm.value.unidades_tipo.some((v) => (v.estoque ?? 0) > 0)
    if (a.motivo_lixeira === 'excluido') {
      anuncioRestaurandoId.value = a.id
      try {
        const r = await api.post(`/auth/produtos/${a.id}/restaurar`, {})
        if (!r.ok) {
          const body = await r.json().catch(() => null)
          message.error(body?.error ?? 'Alterações salvas, mas não foi possível recuperar o anúncio')
          return
        }
      } catch { message.error('Erro de conexão ao recuperar o anúncio'); return }
      finally { anuncioRestaurandoId.value = null }
    }
    if (grupoContexto.value) {
      message.success(comEstoque
        ? 'Anúncio recuperado — foi para a fila de aprovação do grupo'
        : 'Anúncio recuperado — foi para a fila de aprovação do grupo; ainda sem estoque, não aparece na feirinha até repor')
      return
    }
    if (a.motivo_lixeira === 'esgotado' && !comEstoque) {
      message.warning('Salvo, mas ainda sem estoque: o anúncio continua em “Anúncios excluídos” até ter unidades')
      return
    }
    message.success(a.motivo_lixeira === 'esgotado'
      ? 'Anúncio recuperado — está de volta à prateleira'
      : 'Anúncio recuperado — está pausado; reative quando quiser')
  }

  // ── Confirm pausing / removing a listing ────────────────────────────────────
  // Both route through a warning dialog (same preset as the cart-remove confirm)
  // so a tap on "Pausar venda" or the trash icon never mutates on first click.
  // Reactivating a paused listing is non-destructive, so it stays immediate.
  const anuncioToPause = ref<Produto | null>(null)
  const anuncioToRemove = ref<Produto | null>(null)
  // Bridge the nullable confirm refs to boolean open/close refs so the mobile/
  // system back button closes the confirmation dialog (instead of leaving Mercado).
  const anuncioPauseOpen = computed<boolean>({
    get: () => anuncioToPause.value !== null,
    set: (v) => { if (!v) anuncioToPause.value = null },
  })
  const anuncioRemoveOpen = computed<boolean>({
    get: () => anuncioToRemove.value !== null,
    set: (v) => { if (!v) anuncioToRemove.value = null },
  })
  useBackButtonClose(anuncioPauseOpen)
  useBackButtonClose(anuncioRemoveOpen)
  function confirmarPausar(p: Produto) { anuncioToPause.value = p }
  // Reativar também confirma: a tag no canto do card é pequena e um toque
  // errado colocaria o anúncio de volta no mercado sem ninguém querer.
  const anuncioToReactivate = ref<Produto | null>(null)
  const anuncioReactivateOpen = computed<boolean>({
    get: () => anuncioToReactivate.value !== null,
    set: (v) => { if (!v) anuncioToReactivate.value = null },
  })
  useBackButtonClose(anuncioReactivateOpen)
  function confirmarReativar(p: Produto) { anuncioToReactivate.value = p }
  async function doReativarConfirmed() {
    const p = anuncioToReactivate.value
    anuncioToReactivate.value = null
    if (p) await alternarAtivo(p)
  }
  function confirmarRemover(p: Produto) { anuncioToRemove.value = p }
  async function doPausarConfirmed() {
    const p = anuncioToPause.value
    anuncioToPause.value = null
    if (p) await alternarAtivo(p)
  }
  async function doRemoverConfirmed() {
    const p = anuncioToRemove.value
    anuncioToRemove.value = null
    if (p) await removerAnuncio(p)
  }
  const showEditarModal = ref(false)
  // Modal de etiquetas do card (2026-10-26).
  const showTagsModal = ref(false)
  useBackButtonClose(showTagsModal)
  const tagsAnuncio = ref<{ id: string | null; titulo: string | null; nomes: string[]; salvando: boolean; moderacao: boolean }>({ id: null, titulo: null, nomes: [], salvando: false, moderacao: false })
  // Etiquetas direto no card de "Meus/Nossos anúncios" (2026-12-22, pedido
  // dela): como em Finanças. "+ adicionar etiqueta" abre direto a janela
  // "Adicionar etiqueta" e a escolha é gravada na hora; o ✕ da etiqueta no
  // card tira. A janela do meio ("Etiquetas — anúncio", com Salvar) ficou só
  // para a correção pela moderação, no feed.
  type AnuncioComTags = { id: string; titulo: string | null; tags?: { id: string; nome: string }[] }
  const etiquetaDireta = ref<{ anuncio: AnuncioComTags | null; nomes: string[]; salvando: boolean }>({ anuncio: null, nomes: [], salvando: false })
  function abrirTagsAnuncio(p: AnuncioComTags) {
    if (etiquetaDireta.value.salvando || (p.tags ?? []).length >= 4) return
    etiquetaDireta.value = { anuncio: p, nomes: (p.tags ?? []).map((t) => t.nome), salvando: false }
  }
  async function gravarTagsDoCard(p: AnuncioComTags, nomes: string[], removeu: boolean): Promise<boolean> {
    etiquetaDireta.value.salvando = true
    try {
      const res = await api.put(`/auth/produtos/${p.id}/tags`, { tags: nomes })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { message.error(body?.error ?? 'Não foi possível salvar as etiquetas'); return false }
      p.tags = body.tags ?? []
      const alvo = meusAnuncios.value.find((x) => x.id === p.id)
      if (alvo && alvo !== p) alvo.tags = body.tags ?? []
      message.success(removeu ? 'Etiqueta removida' : 'Etiquetas salvas')
      return true
    } catch { message.error('Erro de conexão'); return false }
    finally { etiquetaDireta.value.salvando = false }
  }
  /** Volta da janela "Adicionar etiqueta": com nome, grava; sem nome, só fechou. */
  function etiquetaEscolhidaNoCard(nome?: string) {
    const { anuncio, nomes } = etiquetaDireta.value
    etiquetaDireta.value = { ...etiquetaDireta.value, anuncio: null }
    if (!anuncio || !nome) return
    void gravarTagsDoCard(anuncio, [...nomes, nome], false)
  }
  /** ✕ da etiqueta no card: some na hora; se o servidor recusar, volta. */
  function tirarTagDoAnuncio(p: AnuncioComTags, t: { id: string }) {
    if (etiquetaDireta.value.salvando) return
    const antes = p.tags ?? []
    const depois = antes.filter((x) => x.id !== t.id)
    if (depois.length === antes.length) return
    p.tags = depois
    void gravarTagsDoCard(p, depois.map((x) => x.nome), true).then((ok) => { if (!ok) p.tags = antes })
  }
  // Moderação da plataforma (2026-11-19): quem tem o acesso de moderação vê o
  // lápis das etiquetas em QUALQUER card do feed e corrige ali mesmo. Fora da
  // lente de grupo, como toda tela de administração (o servidor confere o grant).
  const podeModerarEtiquetas = computed(() => authStore.hasModerationAccess && !grupoContexto.value)
  function abrirTagsModeracao(p: { id: string; titulo: string | null; tags?: { id: string; nome: string }[] }) {
    tagsAnuncio.value = { id: p.id, titulo: p.titulo, nomes: (p.tags ?? []).map((t) => t.nome), salvando: false, moderacao: true }
    void carregarTagsExistentes()
    showTagsModal.value = true
    // 2026-11-29: o modal já abre com o cursor no campo de escrever.
    void nextTick(() => abrirCampoDeEtiqueta('[data-tags-modal]'))
  }
  async function salvarTagsAnuncio() {
    const t = tagsAnuncio.value
    if (!t.id || t.salvando) return
    t.salvando = true
    try {
      const res = await api.put(t.moderacao ? `/auth/moderacao/produtos/${t.id}/tags` : `/auth/produtos/${t.id}/tags`, { tags: t.nomes })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { message.error(body?.error ?? 'Não foi possível salvar as etiquetas'); return }
      const alvo = meusAnuncios.value.find((p) => p.id === t.id)
      if (alvo) alvo.tags = body.tags ?? []
      // No feed: recarrega, porque os botões de filtro do topo mudam junto.
      if (t.moderacao) void loadProdutos()
      showTagsModal.value = false
      message.success('Etiquetas salvas')
    } catch { message.error('Erro de conexão') }
    finally { t.salvando = false }
  }
  watch(showEditarModal, (v) => { if (v) void carregarTagsExistentes() })
  useBackButtonClose(showEditarModal)
  const salvandoEdicao = ref(false)
  /** "Recuperar anúncio?" — confirmação do "Salvar e recuperar" (2026-10-20). */
  const showConfirmarRecuperar = ref(false)
  useBackButtonClose(showConfirmarRecuperar)
  async function confirmarRecuperar() {
    if (salvandoEdicao.value) return
    await salvarEdicao()
    showConfirmarRecuperar.value = false
  }
  // Fechou a edição sem salvar: não é mais uma recuperação pela lixeira
  // (recuperandoAnuncio é declarado antes, junto da lixeira; o watch fica aqui
  // porque precisa destes refs já criados — const não é içado).
  watch(showEditarModal, (aberto) => { if (!aberto && !salvandoEdicao.value) recuperandoAnuncio.value = null })
  const editandoProdutoId = ref<string | null>(null)
  const editForm = ref<{
    /** Etiquetas (2026-10-26). */
    tags: string[];
    titulo: string; descricao: string;
    unidades_tipo: EditVariante[];
    responsavel_pessoa_id: string | null;
    /** D80: origem animal + registro da inspeção sanitária. */
    origem_animal: boolean; registro_sanitario: string;
  }>({ titulo: '', descricao: '', unidades_tipo: [], responsavel_pessoa_id: null, tags: [], origem_animal: false, registro_sanitario: '' })
  const editVariantesRemovidas = ref<string[]>([])
  const editImagens = ref<ProdutoImg[]>([])
  const editUploadingImg = ref(false)
  const responsavelHistorico = ref<ResponsavelHistoricoLinha[]>([])
  const loadingResponsavelHistorico = ref(false)
  async function carregarResponsavelHistorico(produtoId: string) {
    responsavelHistorico.value = []
    if (!grupoContexto.value) return
    loadingResponsavelHistorico.value = true
    try {
      const r = await api.get(`/auth/produtos/${produtoId}/responsavel-historico`)
      if (r.ok) responsavelHistorico.value = await r.json()
    } catch { /* trilha é leitura extra; o formulário segue */ } finally { loadingResponsavelHistorico.value = false }
  }

  function abrirEditar(p: Produto) {
    editandoProdutoId.value = p.id
    void carregarResponsavelHistorico(p.id)
    editForm.value = {
      titulo: p.titulo ?? '',
      descricao: p.descricao ?? '',
      unidades_tipo: (p.variantes ?? []).map((v) => ({
        id: v.id,
        unidade: v.unidade ?? 'kg',
        quantidade_por_unidade: v.quantidade_por_unidade,
        rotulo: v.rotulo ?? '',
        preco: v.preco,
        estoque: v.disponivel,
      })),
      responsavel_pessoa_id: donoDoForm(p),
      tags: (p.tags ?? []).map((t) => t.nome),
      origem_animal: p.origem_animal === true,
      registro_sanitario: p.registro_sanitario ?? '',
    }
    editVariantesRemovidas.value = []
    editImagens.value = [...(p.imagens ?? [])]
    provenanciaCarregada.value = false
    void carregarProvenancia()
    showEditarModal.value = true
  }

  function addEditVariante() {
    editForm.value.unidades_tipo.push({ id: null, unidade: 'kg', quantidade_por_unidade: 1, rotulo: '', preco: null, estoque: 1 })
  }
  function removeEditVariante(i: number) {
    const v = editForm.value.unidades_tipo[i]
    if (v?.id) editVariantesRemovidas.value.push(v.id)
    editForm.value.unidades_tipo.splice(i, 1)
  }

  async function onPickEditImagem(e: Event) {
    const input = e.target as HTMLInputElement
    const original = input.files?.[0]
    if (!original || !editandoProdutoId.value) return
    editUploadingImg.value = true
    try {
      // Reduz no navegador antes de enviar (economia de dados; HEIC vira JPEG). O servidor normaliza ao guardar.
      let file: File
      try { file = await comprimirParaUpload(original) }
      catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return }
      const form = new FormData()
      form.append('file', file, file.name)
      const di = getDeviceInfo()
      const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
        method: 'POST',
        credentials: CREDENCIAIS_DA_SESSAO,
        headers: {
          ...cabecalhoDeSessao(),
          'x-device-info': JSON.stringify({
            user_agent: di.user_agent, device_type: di.device_type,
            screen_resolution: di.screen_resolution,
            screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
          }),
        },
        body: form,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? data?.message ?? 'Falha ao enviar imagem'); return }
      // Attach to the listing right away so a cancelled edit still keeps the photo.
      const r2 = await api.post(`/auth/produtos/${editandoProdutoId.value}/imagens`, { imagem_id: data.imagem.id })
      if (!r2.ok) { message.error('Falha ao adicionar foto ao anúncio'); return }
      const added = await r2.json().catch(() => ({}))
      editImagens.value.push({
        id: added?.id ?? data.imagem.id,
        imagem_url: data.imagem.imagem_url ?? '',
        principal: editImagens.value.length === 0,
      })
      await recarregarAnuncios()
    } catch { message.error('Erro ao enviar imagem') } finally { editUploadingImg.value = false; input.value = '' }
  }

  /**
   * Refresh the Anúncios list after an edit that lands on the server OUTSIDE the
   * modal's save. Photos attach and detach immediately (so a cancelled edit still
   * keeps them), and since any edit to a grupo listing returns it to the approval
   * queue, the list would otherwise keep showing a listing that is no longer
   * approved — or miss a cover change — until the user navigated away and back.
   *
   * Refetches in place instead of calling `irMeusAnuncios()`: that also flips
   * `venderView`, which is needless churn while the edit modal is open on top.
   */
  async function recarregarAnuncios() {
    try {
      const r = await api.get('/auth/produtos/meus')
      if (r.ok) meusAnuncios.value = await r.json()
    } catch { /* the list just stays as it was */ }
  }

  // Photo removal detaches from the listing immediately (not on the modal's
  // save), so the × routes through the same warning-dialog pattern as the other
  // destructive acts instead of deleting on first tap.
  const editImagemToRemove = ref<ProdutoImg | null>(null)
  const editImagemRemoveOpen = computed<boolean>({
    get: () => editImagemToRemove.value !== null,
    set: (v) => { if (!v) editImagemToRemove.value = null },
  })
  useBackButtonClose(editImagemRemoveOpen)
  async function doRemoverEditImagemConfirmed() {
    const img = editImagemToRemove.value
    editImagemToRemove.value = null
    if (img) await removerEditImagem(img)
  }

  async function removerEditImagem(img: ProdutoImg) {
    if (!editandoProdutoId.value) return
    const r = await api.delete(`/auth/produtos/${editandoProdutoId.value}/imagens/${img.id}`)
    if (r.ok) {
      editImagens.value = editImagens.value.filter((x) => x.id !== img.id)
      await recarregarAnuncios()
    } else message.error('Falha ao remover foto')
  }

  async function salvarEdicao() {
    if (!editandoProdutoId.value) return
    salvandoEdicao.value = true
    try {
      const f = editForm.value
      const patch: Record<string, unknown>[] = f.unidades_tipo.map((v) => {
        const row: Record<string, unknown> = v.id ? { id: v.id } : {}
        row.unidade = v.unidade
        row.quantidade_por_unidade = v.quantidade_por_unidade
        row.rotulo = v.rotulo.trim() || null
        if (v.preco != null) row.preco = v.preco
        // Existing variant → set absolute stock; new variant → mint initial stock.
        if (v.estoque != null && v.estoque >= 0) {
          if (v.id) row.quantidade_disponivel = v.estoque
          else row.quantidade_inicial = v.estoque
        }
        return row
      })
      for (const id of editVariantesRemovidas.value) patch.push({ id, ativo: false })
      const res = await api.put(`/auth/produtos/${editandoProdutoId.value}`, {
        titulo: f.titulo.trim(),
        descricao: f.descricao.trim(),
        tags: f.tags,
        unidades_tipo_patch: patch,
        // D80: origem animal + registro da inspeção sanitária.
        origem_animal: f.origem_animal,
        registro_sanitario: f.origem_animal ? f.registro_sanitario.trim() : null,
        // "De quem é" (D42): null = quem publicou; 'grupo' = do grupo (2026-10-20).
        ...(grupoContexto.value ? corpoDono(f.responsavel_pessoa_id, true) : {}),
        // Vínculos de produção não passam por aqui (modal próprio, pelo ícone do card).
      })
      if (res.ok) {
        const recuperando = recuperandoAnuncio.value && recuperandoAnuncio.value.id === editandoProdutoId.value ? recuperandoAnuncio.value : null
        recuperandoAnuncio.value = null
        if (recuperando) await concluirRecuperacao(recuperando)
        else message.success(grupoContexto.value ? 'Anúncio atualizado — foi para a fila de aprovação do grupo' : 'Anúncio atualizado!')
        showEditarModal.value = false
        irMeusAnuncios()
        // Editado a partir da lixeira: a lista de lá muda (recuperado / estoque reposto sai dela).
        if (anunciosExcluidosVisivel.value) void carregarAnunciosExcluidos()
      }
      else {
        const body = await res.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível salvar')
      }
    } catch { message.error('Erro de conexão') } finally { salvandoEdicao.value = false }
  }

  return {
    abrirAnunciosExcluidos, abrirEditar, abrirHistorico, abrirSolicitacao, abrirTagsAnuncio,
    etiquetaDireta, etiquetaEscolhidaNoCard, tirarTagDoAnuncio,
    abrirTagsModeracao, abrirVincular, addEditVariante, addVariante, anuncioReprovarOpen,
    anuncioRestaurandoId, anuncioToPause, anuncioToReactivate, anuncioToRemove, anuncioToReprovar,
    anunciosExcluidos, anunciosExcluidosLoading, anunciosExcluidosVisivel, atividadeOptions, autDocs,
    autForm, comprouProduto, confirmarPausar, confirmarPublicar, confirmarReativar, confirmarRecuperar,
    confirmarRemover, confirmarReprovar, criando, doPausarConfirmed, doReativarConfirmed,
    doRemoverConfirmed, doRemoverEditImagemConfirmed, doReprovarConfirmed, editForm, editImagemToRemove,
    editImagens, editUploadingImg, enviandoAutorizacao, enviarSolicitacao, erroPublicar,
    etiquetasParaProducao, historicoEventos, historicoTitulo, irResolverPublicar, isOwnProduto,
    loadingHistorico, loadingResponsavelHistorico, novoProducaoDaEtiqueta, novoProvSelectAberto,
    onPickDocumento, onPickEditImagem, onPickImagem, pedirConfirmacaoPublicar, podeAnunciar,
    podeCriarProducao, podeModerarEtiquetas, previewProvenancia, provPreviewId, recuperandoAnuncio,
    recuperarAnuncio, removeEditVariante, removeVariante, removerDocumento, removerNovaImagem,
    reprovandoId, reprovarMotivo, responsavelHistorico, rotuloProvenanciaPorId, salvandoEdicao,
    salvandoVinculo, salvarEdicao, salvarTagsAnuncio, salvarVinculo, showAutorizacaoModal,
    showConfirmarPublicar, showConfirmarRecuperar, showEditarModal, showHistorico, showProvPreview,
    showTagsModal, showVincularModal, tagsAnuncio, unidadeOptions, uploadingDoc,
    uploadingImg, vincularForm, vincularSelectAberto,
  }
}

export type MercadoAnuncios = ReturnType<typeof useMercadoAnuncios>
