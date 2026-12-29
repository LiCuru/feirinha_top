// Do carrinho ao Pix: porta do endereço, compra pelo grupo, frete no
// checkout, teto de pedidos, comprovante e conferência do Pix.
//
// Parte da tela do Mercado (src/views/Mercado.vue). Quem junta as partes é o
// useMercado.ts; as seções da tela leem tudo pelo useMercadoCtx().

import { computed, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { on as onRealtime } from '../../utils/realtime'
import { useThemeVars } from 'naive-ui'
import { api } from '../../utils/api'
import { pushPermissao, ativarPush } from '../../utils/push'
import { usePeriodoFiltro } from '../../utils/usePeriodoFiltro'
import { carregarRecursos, compraPorGrupo } from '../../utils/recursos'
import { grupoContexto, setGrupoContexto } from '../../stores/GrupoContexto'
import { podeGerenciar } from '../../stores/GrupoPermissoes'
import { copyText } from '../../utils/clipboard'
import { type GrupoComprador, type ItemInformal } from '../../components/CompraPeloGrupoBloco.vue'
import { type Divisao } from '../../components/DivisaoPagamento.vue'
import { enviarComprovanteArquivo, ehTimeout } from '../../utils/comprovante'
import { confirmarArquivo } from '../../utils/confirmarArquivo'
import { useBackButtonClose } from '../../utils/backButtonClose'
import type {
  CartGrupo, CartLine, CheckoutItens, Compra, ComprovantePix, Endereco, FreteMetodo, GrupoFrete,
  UserRef, WhatsappItem,
} from './tipos'
import type { MercadoBase } from './useMercadoBase'
import { ehReservaAberta, formatBRL } from './useMercadoBase'

export function sairDoGrupoParaComprar() {
  // Trocar a lente recarrega o que depende dela (os watches de grupoContexto).
  setGrupoContexto(null)
}
/** Bloco copiável "destinatário da nota" no card da venda. */
/** Página de rastreamento dos Correios com o objeto já preenchido. */
/** O link de acompanhamento é do site dos Correios: só vale para código no
 *  formato deles. Código de outra transportadora (etiqueta do Melhor Envio)
 *  aparece só para copiar. */
export function ehCodigoDosCorreios(codigo?: string | null): boolean {
  return /^[A-Z]{2}\d{9}[A-Z]{2}$/.test((codigo ?? '').trim().toUpperCase())
}
/** Rastreio das outras transportadoras: o site de rastreio do Melhor Envio (aceita o código sem login). */
export function linkMelhorRastreio(codigo: string): string {
  return `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(codigo.trim())}`
}
export function linkRastreioCorreios(codigo: string): string {
  return `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(codigo)}`
}

// Cart steppers accept both the +/- buttons and direct typing. `inputmode:
// 'numeric'` makes mobile pop the number pad when the field is tapped, so a
// quantity can be entered straight from the keypad instead of tapping + many
// times. (Not readonly — that's what used to block typing.)
export const numericKeypadInput = { inputmode: 'numeric' } as const

// Parser for n-input-number that accepts comma OR dot as the decimal separator
// (pt-BR keyboards often only offer the comma). Strips spaces/currency symbols
// and normalises the comma to a dot before parsing. Returns null for empty /
// partial input so n-input-number keeps its usual behaviour.
export function parseNumberLoose(input: string): number | null {
  const cleaned = (input ?? '').replace(/[^\d,.-]/g, '').replace(',', '.')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null
  const n = Number(cleaned)
  return Number.isNaN(n) ? null : n
}
// Prazo do cancelamento automático após recusa (só texto; a regra é do servidor).
export const horasRecusa = 48
export const MOTIVO_RECUSA_ROTULO: Record<string, string> = {
  valor_diferente: 'valor diferente', favorecido_errado: 'favorecido errado',
  nao_esta_no_extrato: 'não está no extrato', ilegivel: 'ilegível', outro: 'outro',
}
export function motivoRecusaTexto(cp: ComprovantePix | null | undefined): string {
  if (!cp) return ''
  const m = cp.motivo ? MOTIVO_RECUSA_ROTULO[cp.motivo] ?? cp.motivo : ''
  return [m, cp.nota].filter(Boolean).join(' — ')
}

/**
 * "Para onde vai o seu dinheiro" do cartão de pagamento Pix, em linhas no
 * mesmo desenho da lista de produtos (nome / detalhe / valor). Mesma conta do
 * DivisaoPagamento: a linha de quem recebe mostra só a mercadoria e o frete
 * vira linha própria, dizendo para quem vai. Compra antiga sem `divisao` → [].
 */
export function divisaoLinhas(c: Compra): Array<{ nome: string; detalhe: string; valor: number }> {
  const d = ((c as any).divisao ?? null) as Divisao | null
  if (!d) return []
  const linhas: Array<{ nome: string; detalhe: string; valor: number }> = []
  const freteGrupo = d.frete?.para === 'grupo' ? d.frete.valor : 0
  const freteProdutor = d.frete?.para === 'produtor' ? d.frete.valor : 0
  if (d.grupo) {
    linhas.push({
      nome: `Grupo${d.grupo.nome ? ` — ${d.grupo.nome}` : ''}`,
      detalhe: d.grupo.pct != null && d.grupo.pct > 0 ? `${d.grupo.pct}% dos produtos` : 'pelos produtos',
      valor: d.grupo.valor - freteGrupo,
    })
    if (freteGrupo > 0) linhas.push({ nome: 'Frete', detalhe: 'vai para o grupo', valor: freteGrupo })
  }
  const produtores = d.produtores ?? []
  // D174: venda de grupo traz só a soma de quem produziu, sem nomes.
  if (d.grupo && !produtores.length) {
    const valor = d.produtor.valor - freteProdutor
    if (valor > 0) linhas.push({ nome: 'Quem produziu', detalhe: 'pelos produtos', valor })
    return linhas
  }
  if (produtores.length > 1) {
    for (const p of produtores) linhas.push({ nome: `Produtor${p.nome ? ` — ${p.nome}` : ''}`, detalhe: 'pelos produtos', valor: p.valor })
  } else {
    linhas.push({ nome: `Produtor${produtores[0]?.nome ? ` — ${produtores[0].nome}` : ''}`, detalhe: 'pelos produtos', valor: d.produtor.valor - freteProdutor })
    if (freteProdutor > 0) linhas.push({ nome: 'Frete', detalhe: 'vai para o produtor', valor: freteProdutor })
  }
  return linhas
}

/** Link wa.me para o comprador mandar o comprovante, com texto pré-preenchido. */
export function waComprovanteLink(c: Compra): string | null {
  const numero = (c.pix?.contato_whatsapp ?? '').replace(/\D/g, '')
  if (!numero) return null
  const texto = `Olá! Segue o comprovante do Pix do meu pedido na Feirinha (${formatBRL(c.pix?.valor ?? c.total)}).`
  return `https://wa.me/${numero.length <= 11 ? '55' + numero : numero}?text=${encodeURIComponent(texto)}`
}

export function grupoFreteKey(g: GrupoFrete): string {
  return `${g.usuario_vendedor_id ?? ''}::${g.grupo_vendedor_id ?? ''}`
}
/** Minhas compras → "Pagar com PIX": mesmo modal e layout do checkout, com um pedido só. */
/** "Pagar com PIX" no card: pedido aguardando pagamento, com permissão, e SEM
 *  comprovante em conferência. Comprovante enviado e ainda não recusado pelo
 *  vendedor trava o botão — a pendência é a confirmação, não o pagamento; se
 *  o vendedor recusar, o botão volta para o reenvio. */
// ── Pix pelo Open Finance (2026-10-13) ───────────────────────────────────────
export function podePagarPix(c: Compra): boolean {
  if (!c.pix || c.status !== 'pending' || !podeGerenciar('compras')) return false
  const comprovante = c.pix.comprovante
  if (comprovante && !comprovante.rejeitado_em) return false
  return true
}
/** Monta `?desde=&incluir=` das listas de pedidos; '' = histórico inteiro. */
export function recortePedidosQuery(desde: number | null, expandidas: Record<string, boolean>, carregadas: Compra[]): string {
  if (desde == null) return ''
  // O pedido que um aviso mandou abrir vem sempre, mesmo fora do período.
  const incluir = Object.keys(expandidas).find((id) => expandidas[id] && !carregadas.some((c) => c.id === id))
  return `?desde=${encodeURIComponent(new Date(desde).toISOString())}${incluir ? `&incluir=${incluir}` : ''}`
}
/** Rola até o card de um pedido em Minhas Compras (espera a lista renderizar). */
export async function rolarAteCompra(compraId: string, noReembolso = false): Promise<boolean> {
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    await nextTick()
    // A procura dura até 2 segundos. Se a página foi embora nesse meio tempo
    // (nos testes, o ambiente é desmontado quando o arquivo termina), não há
    // mais onde procurar: para sem erro.
    if (typeof document === 'undefined') return false
    const card = document.querySelector(`[data-compra-id="${CSS.escape(compraId)}"]`)
    // Aviso do comprovante do reembolso: a tela para no bloco do reembolso,
    // que fica no fim do card aberto (sem ele, cai no topo do card).
    const el = (noReembolso ? card?.querySelector('[data-reembolso-bloco]') : null) ?? card
    if (el) {
      el.scrollIntoView({ block: noReembolso && el !== card ? 'center' : 'start', behavior: 'smooth' })
      return true
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  return false
}

// ── Convite de web push (avisos de comprovante) ─────────────────────────────
// A permissão é pedida AQUI, num gesto, e não no boot do app: pedido fora de
// gesto vira bloqueio permanente do navegador. O convite mora em Vendas
// feitas porque é onde o valor é autoevidente — quem olha vendas quer saber
// de comprovantes.
export const CONVITE_PUSH_DISPENSADO = 'mercado:convitePushDispensado'

export function useMercadoCarrinho(parteBase: MercadoBase) {
  const {
    cartStore, comprarView, compras, loadProdutos, lotes, message, modo, pagamentoManual, showCartModal,
  } = parteBase

  // ── Período das compras — mesmo idioma de Minhas finanças e Minhas vendas:
  // presets + dois pickers, recorte no cliente. Default: últimos 7 dias; "Tudo"
  // a um toque para quem procura um pedido antigo. A data é a do pedido.
  // Período de Compras feitas (atalhos + dois seletores): ver usePeriodoFiltro.
  const comprasFiltro = usePeriodoFiltro()
  const { preset: comprasPreset, from: comprasFromDate, to: comprasToDate, aplicar: aplicarComprasPreset, aoMudarData: onComprasDateChange } = comprasFiltro
  const comprasPeriodo = computed(() => {
    const from = comprasFromDate.value
    const to = comprasToDate.value
    if (from == null && to == null) return compras.value
    const DIA = 24 * 60 * 60 * 1000
    return compras.value.filter((c) => {
      const t = new Date(c.criado_em).getTime()
      return (from == null || t >= from) && (to == null || t < to + DIA)
    })
  })
  const comprasVisiveis = computed(() => comprasPeriodo.value.filter((c) => !ehReservaAberta(c)))
  const vendas = ref<Compra[]>([])
  const loadingPedidos = ref(false)

  // "Minhas Compras" shows each order as a collapsible *batch* (one purchase from
  // a vendor, holding many units). Tapping a batch header expands its full item
  // listing + the per-order actions. Keyed by compra id; several can be open.
  const comprasExpandidas = ref<Record<string, boolean>>({})
  const enderecos = ref<Endereco[]>([])
  const whatsapps = ref<WhatsappItem[]>([])
  const whatsappsOk = ref(false)
  // CPF do comprador (2026-11-22): obrigatório na compra pessoal — fica gravado
  // no pedido. Só importa aqui se a conta já tem um; o número em si vem de
  // volta dentro de cada pedido (`comprador_cpf`).
  const temCpf = ref(false)
  const temNome = ref(false) // nome também é obrigatório para comprar
  const nomePerfil = ref('') // nome que a conta já tem (ex.: veio do Google)
  const cpfOk = ref(false)
  const enderecoSel = ref<string | null>(null)

  // ── Compra pelo grupo (CNPJ) — a LENTE decide ───────────────────────────────
  // O carrinho é da pessoa; EM NOME DE QUEM o pedido fecha é a lente: sob a
  // lente do grupo a compra é do grupo (CNPJ + endereço do grupo + nota fiscal
  // obrigatória + sem itens informais); sem lente, da pessoa. Não há seletor
  // nem confirmação — só os pré-requisitos, inline (CompraPeloGrupoBloco), e o
  // painel trancado para quem não tem compras/gerenciar. O id do grupo vai no
  // BODY do checkout (o servidor confere o grant), além do header da lente.
  const meusGruposCompra = ref<GrupoComprador[]>([])
  const gruposCompraProntos = ref(false)
  const erroCompraGrupo = ref<string | null>(null)
  const removendoInformais = ref(false)
  /** Endereço do grupo escolhido no bloco (só sob a lente). */
  const enderecoGrupoSel = ref<string | null>(null)
  /** CNPJ + endereço do grupo + sem informais (CompraPeloGrupoBloco). */
  const compraGrupoPronta = ref(false)
  /** O grupo da lente como comprador — só com compras/gerenciar. */
  const grupoCompradorLente = computed<GrupoComprador | null>(() => {
    const id = grupoContexto.value?.id
    if (!id) return null
    const g = meusGruposCompra.value.find((x) => x.id === id) ?? null
    return g && g.compras_acesso === 'gerenciar' ? g : null
  })
  /** Sob a lente, grupos carregados, e sem compras/gerenciar: porta trancada. */
  const lenteSemGerenciarCompras = computed(() => !!grupoContexto.value && gruposCompraProntos.value && !grupoCompradorLente.value)
  // Compra em nome do grupo desligada para o lançamento (2026-11-28,
  // utils/recursos.ts): sob a lente não se fecha pedido nem se lista "Compras do
  // grupo" — a tela avisa e oferece sair do grupo. O servidor recusa igual.
  void carregarRecursos()
  const compraPeloGrupoDesligada = computed(() => !!grupoContexto.value && !compraPorGrupo.value)
  // Stepper do carrinho: erro do servidor vira aviso; o aumento recusado por
  // estar atuando como grupo já abre o modal próprio (`avisado`).
  async function mudarQuantidadeNoCarrinho(item: { produto: Parameters<typeof cartStore.setQuantity>[0]; variante: Parameters<typeof cartStore.setQuantity>[1] }, v: number | null) {
    const res = await cartStore.setQuantity(item.produto, item.variante, v)
    if (!res.ok && res.error && !res.avisado) message.error(res.error)
  }
  /** Endereço que vai no checkout: do grupo (sob a lente) ou o pessoal. */
  const enderecoAtivoId = computed(() => (grupoContexto.value ? enderecoGrupoSel.value : enderecoSel.value))
  /** Itens de vendedor informal — recusados em compra em nome de empresa. */
  const itensInformaisCarrinho = computed<ItemInformal[]>(() =>
    cartStore.items
      .filter((i) => (i.produto.vendedor_perfil_fiscal ?? 'nao_contribuinte') === 'nao_contribuinte')
      .map((i) => ({ varianteId: i.variante.id, titulo: i.produto.titulo ?? 'item' })),
  )
  async function loadMeusGruposCompra() {
    try {
      const r = await api.get('/auth/grupos')
      if (!r.ok) return
      const lista = await r.json()
      meusGruposCompra.value = Array.isArray(lista)
        ? lista.map((g: any) => ({
            id: g.id, nome: g.nome ?? null, username_slug: g.username_slug ?? null, cnpj: g.cnpj ?? null,
            compras_acesso: g.compras_acesso ?? null, perfil_gerenciar: g.perfil_gerenciar === true,
          }))
        : []
    } catch { /* sem grupos: compra sempre pessoal */ }
    finally { gruposCompraProntos.value = true }
  }
  // Trocar a lente zera o que era do grupo anterior (endereço, erro, pronto).
  watch(() => grupoContexto.value?.id ?? null, () => {
    erroCompraGrupo.value = null
    enderecoGrupoSel.value = null
    compraGrupoPronta.value = false
  })
  async function removerItensInformais() {
    removendoInformais.value = true
    try {
      await Promise.all(itensInformaisCarrinho.value.map((i) => cartStore.removeByVariantId(i.varianteId)))
    } finally { removendoInformais.value = false }
  }
  /** Código de rastreio dos Correios (cards de compra, venda e histórico de entregas). */
  async function copiarRastreio(codigo: string) {
    const ok = await copyText(codigo)
    if (ok) message.success('Código de rastreio copiado')
    else message.error('Não foi possível copiar')
  }
  async function copiarDestinatarioNota(c: Compra) {
    const g = c.comprador_grupo
    if (!g) return
    const texto = [g.razao_social ?? g.nome, g.cnpj ? `CNPJ ${g.cnpj}` : null, g.endereco_completo].filter(Boolean).join('\n')
    const ok = await copyText(texto)
    if (ok) message.success('Destinatário copiado')
    else message.error('Não foi possível copiar')
  }
  function onLocalizacaoMudou() {
      lotes.value = 1
      loadProdutos()
  }

  // Sinais + e − do stepper do carrinho no mesmo azul `info` dos cards
  // (ProdutoCard.estiloSinal): a cor do tema, lida em vez de fixada em hex.
  const themeVars = useThemeVars()
  // Cor da lente (verde na pessoa, âmbar no grupo) nos itens de uma venda
  // e de uma compra.
  const estiloItemSeparar = computed(() => ({ color: themeVars.value.primaryColor }))
  // Item clicável do card da VENDA: o azul do botão "Compartilhar" do card de
  // produto (azul = dá para tocar). A quantidade × preço fica no branco de
  // sempre (2026-12-07).
  const estiloItemClicavel = computed(() => ({ color: themeVars.value.infoColor }))
  const estiloSinal = computed(() => ({ color: themeVars.value.infoColor }))
  // Mobile back button / browser back closes the cart instead of navigating away,
  // using the same composable that handles the bell popover.
  useBackButtonClose(showCartModal)

  // ── Porta do carrinho: endereço e WhatsApp obrigatórios ─────────────────────
  // Sem endereço cadastrado (2026-10-10) ou sem WhatsApp (2026-10-11), abrir o
  // carrinho abre também, POR CIMA dele, o EnderecoObrigatorioModal (aviso +
  // campos para cadastrar o que falta); o carrinho fica visível atrás e só
  // fica usável depois que a pessoa cadastra ou fecha a porta (aí vale o aviso
  // interno e o botão de pagar desativado). Sob a lente do grupo a compra usa
  // o endereço do grupo (CompraPeloGrupoBloco), então a parte do endereço não
  // se aplica — a do WhatsApp sim: quem clica é quem o vendedor vai chamar. Se
  // a consulta falhar, não travamos: nada abre por cima.
  const enderecosOk = ref(false) // GET /auth/profile/enderecos respondeu 2xx
  const carrinhoSemEndereco = computed(() =>
    enderecosOk.value && !grupoContexto.value && enderecos.value.length === 0,
  )
  const carrinhoSemWhatsapp = computed(() => whatsappsOk.value && whatsapps.value.length === 0)
  // Sob a lente do grupo a compra sai no CNPJ do grupo: o CPF não se aplica.
  const carrinhoSemCpf = computed(() => cpfOk.value && !grupoContexto.value && !temCpf.value)
  // Nome vale também sob a lente do grupo: quem clica é a pessoa do pedido.
  const carrinhoSemNome = computed(() => cpfOk.value && !temNome.value)
  // Na primeira compra (ainda sem CPF) o campo do nome aparece mesmo quando a
  // conta já tem um — quem entrou com Google confere o nome que veio de lá.
  // Só o nome FALTANDO abre a porta; aqui é só o que ela mostra.
  const carrinhoPedeNome = computed(() => carrinhoSemNome.value || carrinhoSemCpf.value)
  // A porta é DERIVADA: aberta enquanto o carrinho está aberto e não há
  // endereço. Cobre os dois caminhos — abrir o carrinho já sem endereço, ou a
  // consulta terminar com o carrinho já aberto (CartIcon liga `showModal`
  // antes de o Mercado montar) — e cadastrar fecha a porta sozinho (a lista
  // deixa de estar vazia) com o carrinho ainda aberto.
  const showEnderecoGate = computed(() => showCartModal.value && (carrinhoSemEndereco.value || carrinhoSemWhatsapp.value || carrinhoSemCpf.value || carrinhoSemNome.value))
  // Sem useBackButtonClose próprio: carrinho + porta são UMA camada para o
  // Voltar do celular. A porta não empilha marcador de histórico, então o
  // Voltar cai no marcador do carrinho e fecha os dois de uma vez. Pelo X ou
  // toque fora, fechar a porta fecha o carrinho pelo mesmo motivo: ele não
  // serve para nada sem endereço, e deixá-lo aberto atrás só fazia a pessoa
  // apertar Voltar duas vezes. O "Confirmar endereço?" dentro do modal tem o
  // próprio marcador, por isso o Voltar nele fecha só o diálogo.
  function fecharPortaDoEndereco() {
    showCartModal.value = false
  }
  function onEnderecoAdicionado(e: Endereco) {
    enderecos.value = [e, ...enderecos.value]
    enderecoSel.value = e.id
  }
  function onCpfAdicionado() {
    temCpf.value = true
  }
  function onNomeAdicionado(nome: string) {
    nomePerfil.value = nome
    temNome.value = true
  }
  function onWhatsappAdicionado(w: WhatsappItem) {
    whatsapps.value = [w, ...whatsapps.value]
  }

  // Modal de pagamento aberto pelo "Confirmar e gerar Pix" (um Pix por
  // vendedor/grupo). Back fecha em vez de navegar para fora do Mercado.
  const showCheckoutModal = ref(false)
  useBackButtonClose(showCheckoutModal)
  const checkoutCompras = ref<Compra[]>([])

  // Upload do comprovante do Pix (foto OU PDF) numa chamada só: o multipart de
  // /auth/compras/:id/comprovante/arquivo sobe o arquivo e faz o vínculo.
  // Reenvio permitido enquanto o pedido aguarda (o servidor troca o vínculo).
  const enviandoComprovante = ref<string | null>(null)

  // ── D123: Pix conferido pelo banco ──────────────────────────────────────────
  // Só acontece com o grupo cuja conta quem fez o deploy ligou. Enquanto o
  // modal do Pix está aberto, a tela pergunta ao servidor a cada 8 s (e na
  // volta do app do banco) se o pagamento já caiu; o botão "Já paguei" faz a
  // mesma pergunta na hora. O servidor segura as consultas ao banco.
  const conferindoPix = ref<string | null>(null)
  let pixAutoTimer: ReturnType<typeof setInterval> | null = null

  function temPixAutomaticoAberto(): boolean {
    return showCheckoutModal.value && checkoutCompras.value.some((x) => x.pix?.confirmacao_automatica && x.pix.status !== 'paid')
  }

  /** Uma pergunta ao servidor por pedido. Devolve true se este pedido acabou de ser pago. */
  async function conferirPixAutomatico(c: Compra): Promise<boolean> {
    const r = await api.post(`/auth/compras/${c.id}/conferir-pix`, {})
    if (!r.ok) return false
    const atualizado = await r.json().catch(() => null) as Compra | null
    if (!atualizado?.id) return false
    const i = checkoutCompras.value.findIndex((x) => x.id === c.id)
    if (i >= 0) checkoutCompras.value[i] = atualizado
    return atualizado.pix?.status === 'paid'
  }

  /** O banco confirmou: mesmo desfecho do comprovante enviado — carrinho ressincroniza e a pessoa cai em Compras feitas. */
  async function aposPixConfirmadoPeloBanco(c: Compra) {
    message.success('Pagamento confirmado pelo banco — pedido em andamento')
    void cartStore.hydrate(true)
    const faltaPagar = checkoutCompras.value.some((x) => x.pix?.status !== 'paid' && !x.pix?.comprovante)
    if (faltaPagar) { await loadMinhasCompras(); return }
    showCheckoutModal.value = false
    fecharFluxoDoCarrinho()
    modo.value = 'comprar'
    comprasExpandidas.value[c.id] = true
    await irMinhasCompras()
    void rolarAteCompra(c.id)
    oferecerNotificacoesDaCompra()
  }

  let rodadaPixAuto = false
  async function rodadaPixAutomatico() {
    if (!temPixAutomaticoAberto()) { pararPixAutomatico(); return }
    if (rodadaPixAuto || document.visibilityState !== 'visible') return
    rodadaPixAuto = true
    try {
      for (const c of [...checkoutCompras.value]) {
        if (!c.pix?.confirmacao_automatica || c.pix.status === 'paid') continue
        if (await conferirPixAutomatico(c)) { await aposPixConfirmadoPeloBanco(c); break }
      }
    } catch { /* sem rede: a próxima rodada tenta de novo */ }
    finally { rodadaPixAuto = false }
  }

  async function jaPagueiPix(c: Compra) {
    if (conferindoPix.value) return
    conferindoPix.value = c.id
    try {
      if (await conferirPixAutomatico(c)) await aposPixConfirmadoPeloBanco(c)
      else message.info('O banco ainda não registrou este Pix. Se você acabou de pagar, espere alguns segundos — a tela confere sozinha.')
    } catch { message.error('Erro de conexão') }
    finally { conferindoPix.value = null }
  }

  function pararPixAutomatico() {
    if (pixAutoTimer) { clearInterval(pixAutoTimer); pixAutoTimer = null }
    document.removeEventListener('visibilitychange', rodadaPixAutomatico)
  }

  watch([showCheckoutModal, checkoutCompras], () => {
    if (!temPixAutomaticoAberto()) { pararPixAutomatico(); return }
    if (pixAutoTimer) return
    pixAutoTimer = setInterval(() => { void rodadaPixAutomatico() }, 8000)
    // Voltou do app do banco: confere já, sem esperar o intervalo.
    document.addEventListener('visibilitychange', rodadaPixAutomatico)
  })

  // D164: quando o banco avisa o servidor (webhook), o pedido fecha em um ou
  // dois segundos e o aviso "Pagamento confirmado" chega pelo canal do sino.
  // Com a tela do Pix aberta, ele dispara a conferência na hora, sem esperar
  // os 8 s. Sem o canal ao vivo, o intervalo acima continua resolvendo.
  const pararAvisoDoPix = onRealtime('notificacao', (n) => {
    if (n?.tipo === 'pedido_pago' && temPixAutomaticoAberto()) void rodadaPixAutomatico()
  })
  onBeforeUnmount(() => { pararAvisoDoPix(); pararPixAutomatico() })

  async function anexarComprovante(c: Compra, e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    // Preview antes de subir: toque errado no seletor não vira comprovante.
    if (!(await confirmarArquivo(file, { titulo: 'Enviar este comprovante?' }))) { input.value = ''; return }
    enviandoComprovante.value = c.id
    try {
      // Upload compartilhado com o fluxo de share target — ver utils/comprovante.
      // Sem campo de E2E na tela (removido a pedido): o servidor segue aceitando null.
      const res = await enviarComprovanteArquivo(c.id, file, null)
      const atualizado = await res.json().catch(() => ({}))
      if (!res.ok) {
        message.error(atualizado?.error ?? 'Falha ao enviar o comprovante')
        // Recusa típica: o pedido foi cancelado/reembolsado enquanto esta tela
        // estava aberta. Recarrega a lista para o botão desatualizado sumir em
        // vez de continuar convidando o clique.
        if (res.status === 400) await loadMinhasCompras()
        return
      }
      message.success('Comprovante enviado — aguardando a confirmação do vendedor')
      // Reflete o comprovante onde o pedido estiver aberto (checkout ou "Ver PIX").
      const i = checkoutCompras.value.findIndex((x) => x.id === c.id)
      if (i >= 0) checkoutCompras.value[i] = atualizado
      // D55: com o comprovante o pedido deixou de ser carrinho (o servidor
      // tirou as linhas) e passa a aparecer em Minhas Compras.
      void cartStore.hydrate(true)
      // Comprovante enviado → Minhas Compras, no card deste pedido (2026-10-11):
      // o que resta à pessoa é acompanhar a confirmação, e é lá que ela está.
      // Com mais de um Pix na tela (um por vendedor), só sai quando TODOS já
      // têm comprovante — senão a pessoa perderia o QR do outro pagamento.
      const faltaPagar = checkoutCompras.value.some((x) => x.pix?.status !== 'paid' && !x.pix?.comprovante)
      if (faltaPagar) { await loadMinhasCompras(); return }
      showCheckoutModal.value = false
      fecharFluxoDoCarrinho()
      modo.value = 'comprar'
      comprasExpandidas.value[c.id] = true
      await irMinhasCompras()
      void rolarAteCompra(c.id)
      oferecerNotificacoesDaCompra()
    } catch (err) {
      message.error(ehTimeout(err)
        ? 'O envio demorou demais e foi cancelado — verifique a conexão e tente de novo.'
        : 'Erro ao enviar o comprovante')
    }
    finally { enviandoComprovante.value = null; input.value = '' }
  }

  const devolucaoAutoAceiteDias = ref<number | null>(null)

  async function carregarModoPagamento() {
    try {
      const r = await api.get('/auth/pagamento/modo')
      if (r.ok) {
        const d = await r.json()
        pagamentoManual.value = d?.manual !== false
        devolucaoAutoAceiteDias.value = typeof d?.devolucao_auto_aceite_dias === 'number' ? d.devolucao_auto_aceite_dias : null
      }
    } catch { /* sem prazo, as telas não citam o aceite automático */ }
  }

  // Per-line removal confirmation, keyed by product id (not array index) so the
  // grouped-by-seller render order doesn't matter — when the id is non-null the
  // dialog is open, on confirm we drop the matching cart line.
  const idToRemove = ref<string | null>(null)
  // Ponte nullable → boolean para o Back do celular fechar o confirm (mesmo
  // esquema de `compraCancelOpen`). O confirm abre por cima do carrinho, que
  // também está na pilha; o Back fecha só o de cima.
  const removeConfirmOpen = computed<boolean>({
    get: () => idToRemove.value !== null,
    set: (v) => { if (!v) idToRemove.value = null },
  })
  useBackButtonClose(removeConfirmOpen)
  const confirmRemoveText = computed(() => {
    const id = idToRemove.value
    if (!id) return ''
    // idToRemove holds the variant id now.
    const it = cartStore.items.find((i) => i.variante.id === id)
    const t = it?.produto.titulo ?? 'este item'
    const label = it?.variante.rotulo ? ` (${it.variante.rotulo})` : ''
    return `“${t}${label}” vai sair do carrinho.`
  })
  function askRemoveById(id: string) {
    idToRemove.value = id
  }
  function cancelRemove() {
    idToRemove.value = null
  }
  function doRemoveConfirmed() {
    if (idToRemove.value) {
      // `idToRemove` was set from the cart-line UI, which now holds the
      // variant id (produto_unidade_tipo_id) — that's what the backend
      // DELETE /auth/carrinho/itens/:tipoId expects.
      cartStore.removeByVariantId(idToRemove.value)
      idToRemove.value = null
    }
  }
  const carrinhoPorVendedor = computed<CartGrupo[]>(() => {
    const map = new Map<string, CartGrupo>()
    for (const item of cartStore.items) {
      const g = (item.produto as any).grupo_vendedor ?? null
      const key = g?.id ? `g:${g.id}` : `u:${item.produto.vendedor?.id ?? ''}`
      let grupo = map.get(key)
      if (!grupo) {
        grupo = {
          vendedorKey: key,
          vendedor: g ? null : (item.produto.vendedor as UserRef | null),
          grupoVendedor: g,
          items: [],
          total: 0,
        }
        map.set(key, grupo)
      }
      grupo.items.push({ produto: item.produto, variante: item.variante, quantidade: item.quantidade } as CartLine)
      grupo.total += (item.variante.preco ?? 0) * item.quantidade
    }
    return Array.from(map.values())
  })

  // Per-seller "Pagar com PIX" state. While one seller is checking out the
  // other groups' buttons disable so the user can't race two requests.
  const finalizandoVendedorKey = ref<string | null>(null)
  const freteCtx = ref<{ itens: CheckoutItens; grupos: GrupoFrete[] } | null>(null)
  const showFreteAviso = ref(false)
  const showFreteEscolha = ref(false)
  const freteEscolhas = ref<Record<string, FreteMetodo>>({})
  /** Títulos dos itens perecíveis do checkout em curso (linha do CDC art. 49). */
  const itensPereciveisCheckout = computed(() => {
    const ids = new Set((freteCtx.value?.itens ?? []).map((i) => i.produto_unidade_tipo_id))
    return cartStore.items
      .filter((i) => ids.has(i.variante.id) && i.produto.perecivel === true)
      .map((i) => i.produto.titulo ?? 'item')
  })
  useBackButtonClose(showFreteAviso)
  useBackButtonClose(showFreteEscolha)
  const itensSemEntrega = computed(() => freteCtx.value?.grupos.flatMap((g) => g.itens_sem_entrega) ?? [])
  const gruposComOpcoes = computed(() => freteCtx.value?.grupos.filter((g) => g.opcoes.length > 0) ?? [])
  const freteTotalEscolhido = computed(() => {
    let total = 0
    for (const g of gruposComOpcoes.value) {
      const op = g.opcoes.find((o) => o.metodo === freteEscolhas.value[grupoFreteKey(g)])
      if (op) total += op.valor
    }
    return total
  })

  async function finalizarVendedor(grupo: CartGrupo) {
    if (grupo.items.length === 0) return
    // Um checkout por vez: dois toques rápidos não podem virar dois Pix.
    if (finalizandoVendedorKey.value !== null) return
    // Linha que já virou pedido nesta sessão (ficou no carrinho por corrida ou
    // API antiga): não gera um segundo Pix — tira do carrinho e aponta o pedido.
    const jaComprados = grupo.items.filter((i) => cartStore.foiCompradaNestaSessao(i.variante.id))
    if (jaComprados.length > 0) {
      message.warning('Esse pedido já foi gerado — veja o Pix em Minhas compras. Para comprar de novo, adicione o item ao carrinho outra vez.')
      void cartStore.concluirCheckout(jaComprados.map((i) => i.variante.id))
      return
    }
    // Phase A: cart lines transact on variants (produto_unidade_tipo_id), not
    // listings. Each cart item now carries `variante.id` (the tipo id) which
    // the backend SKIP LOCKED claim runs against.
    const itens = grupo.items.map((i) => ({
      produto_unidade_tipo_id: i.variante.id,
      quantidade: i.quantidade,
    }))
    finalizandoVendedorKey.value = grupo.vendedorKey
    try {
      await iniciarCheckoutComFrete(itens)
    } finally {
      finalizandoVendedorKey.value = null
    }
  }

  async function iniciarCheckoutComFrete(itens: CheckoutItens) {
    if (itens.length === 0) return
    // Endereço é obrigatório: é ele que diz se o vendedor atende a região, e
    // isso vale também para a retirada no local. O backend recusa sem ele.
    if (!enderecoAtivoId.value) {
      message.error('Escolha um endereço — é por ele que conferimos se o vendedor atende sua região')
      return
    }
    let aval: { grupos: GrupoFrete[] } | null = null
    try {
      const r = await api.post('/auth/compras/frete', {
        itens, endereco_id: enderecoAtivoId.value,
        ...(grupoCompradorLente.value ? { grupo_comprador_id: grupoCompradorLente.value.id } : {}),
      })
      if (r.ok) aval = await r.json()
    } catch { /* avaliação de frete nunca bloqueia o checkout */ }
    if (!aval) { await executarCheckout(itens, []); return }

    freteCtx.value = { itens, grupos: aval.grupos }
    if (aval.grupos.some((g) => g.itens_sem_entrega.length > 0)) {
      showFreteAviso.value = true
      return
    }
    const esc: Record<string, FreteMetodo> = {}
    for (const g of aval.grupos) {
      const primeira = g.opcoes[0]
      if (primeira) esc[grupoFreteKey(g)] = primeira.metodo
    }
    freteEscolhas.value = esc
    if (aval.grupos.some((g) => g.opcoes.length > 0)) {
      showFreteEscolha.value = true
    } else {
      await executarCheckout(itens, [])
    }
  }

  /** Modal de aviso → remove do carrinho os itens sem entrega e recomeça. */
  async function removerItensSemEntrega() {
    const ctx = freteCtx.value
    if (!ctx) return
    const remover = new Set(itensSemEntrega.value.map((i) => i.produto_unidade_tipo_id))
    await Promise.all([...remover].map((id) => cartStore.removeByVariantId(id)))
    const restantes = ctx.itens.filter((i) => !remover.has(i.produto_unidade_tipo_id))
    showFreteAviso.value = false
    if (restantes.length === 0) {
      message.info('Nenhum item restante deste vendedor pode ser entregue no seu endereço.')
      return
    }
    await iniciarCheckoutComFrete(restantes)
  }

  /** Modal de escolha → confirma métodos e fecha o pedido. */
  async function confirmarFreteEFinalizar() {
    const ctx = freteCtx.value
    if (!ctx) return
    const fretes = gruposComOpcoes.value.flatMap((g) => {
      const metodo = freteEscolhas.value[grupoFreteKey(g)]
      if (!metodo) return []
      return [{
        usuario_vendedor_id: g.usuario_vendedor_id,
        grupo_vendedor_id: g.grupo_vendedor_id,
        metodo,
      }]
    })
    showFreteEscolha.value = false
    await executarCheckout(ctx.itens, fretes)
  }

  async function executarCheckout(
    itens: CheckoutItens,
    fretes: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; metodo: FreteMetodo }[],
  ) {
    try {
      const res = await api.post('/auth/compras/carrinho', {
        itens, endereco_id: enderecoAtivoId.value, fretes,
        ...(grupoCompradorLente.value ? { grupo_comprador_id: grupoCompradorLente.value.id } : {}),
      })
      if (res.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        // Teto de pedidos em aberto: modal, para a pessoa ler com calma qual é
        // a pendência (pagar, ou esperar o vendedor confirmar) antes de seguir.
        if (body?.code === 'LIMITE_PEDIDOS_PENDENTES') {
          limitePedidosMsg.value = body.error ?? 'Você tem pedidos em aberto. Pague ou cancele antes de fazer um novo.'
          fecharFluxoDoCarrinho()
          showLimitePedidos.value = true
          return
        }
        // D179: pedido acima do teto de quem vende. O carrinho fica guardado e
        // a pessoa recebe um aviso quando puder pagar.
        if (body?.code === 'PEDIDO_AGUARDA_LIBERACAO') {
          pedidoEmConfirmacaoMsg.value = body.error ?? 'Este pedido precisa de uma confirmação. Avisaremos você quando puder pagar.'
          fecharFluxoDoCarrinho()
          showPedidoEmConfirmacao.value = true
          return
        }
        // Compra em nome do grupo: o 422/403 do servidor (sem CNPJ, auto-compra,
        // item informal, grant revogado…) aparece inline no bloco do carrinho,
        // não em toast.
        if (grupoCompradorLente.value && (res.status === 422 || res.status === 403 || res.status === 400)) {
          erroCompraGrupo.value = body?.error ?? 'Não foi possível comprar em nome do grupo'
          cartStore.showModal = true
          return
        }
        message.error(body?.error ?? 'Não foi possível finalizar a compra')
        return
      }
      checkoutCompras.value = await res.json()
      // Pedido gerado: daqui só se volta a Minhas compras, nunca à etapa de
      // dados/geração do Pix. Fecha carrinho e modais de frete antes de abrir
      // o pagamento.
      fecharFluxoDoCarrinho()
      // D55 — Pix MANUAL: o pedido continua no carrinho até o comprovante entrar
      // (o servidor não apagou as linhas; "Pagar com PIX" de novo devolve o
      // mesmo Pix). Só se ressincroniza o carrinho. No PSP o que virou pedido
      // sai do carrinho na hora, como antes.
      const manual = checkoutCompras.value.some((c) => !!c.pix?.chave)
      if (manual) void cartStore.hydrate(true)
      else void cartStore.concluirCheckout(itens.map((i) => i.produto_unidade_tipo_id))
      showCheckoutModal.value = true
    } catch { message.error('Erro de conexão') }
  }

  // ── Teto de pedidos em aberto (MED-6) ───────────────────────────────────────
  const showLimitePedidos = ref(false)
  const limitePedidosMsg = ref('')
  const showPedidoEmConfirmacao = ref(false)
  const pedidoEmConfirmacaoMsg = ref('')
  useBackButtonClose(showPedidoEmConfirmacao)
  /** "Ver minhas compras" do aviso: fecha o modal e cai na lista de pedidos. */
  async function irMinhasComprasDoAviso() {
    showLimitePedidos.value = false
    modo.value = 'comprar'
    await irMinhasCompras()
  }

  /** Fecha tudo que antecede o pagamento: carrinho, aviso e escolha de frete. */
  function fecharFluxoDoCarrinho() {
    showFreteEscolha.value = false
    showFreteAviso.value = false
    freteCtx.value = null
    cartStore.showModal = false
  }
  // Fechar o pagamento (Back do celular, X, clique fora) fecha o fluxo INTEIRO:
  // depois de pagar/anexar o comprovante a pessoa cai no Mercado, não de volta
  // no carrinho com um "Pagar com PIX" armado para o mesmo pedido.
  watch(showCheckoutModal, (aberto) => {
    if (!aberto) fecharFluxoDoCarrinho()
  })
  function reabrirPix(c: Compra) {
    if (!podePagarPix(c)) return
    checkoutCompras.value = [c]
    showCheckoutModal.value = true
  }

  // ── Carrinho (Phase 6) — all backed by the shared CartStore ────────────────

  // The single "finalizar everything" function was replaced by the per-seller
  // `finalizarVendedor` (see above) when the cart was grouped by seller.
  async function copiar(text: string | null) {
    if (!text) return
    try { await navigator.clipboard.writeText(text); message.success('Código copiado') } catch { /* ignore */ }
  }


  // ── Pedidos / vendas ─────────────────────────────────────────────────────────
  /** Silent loader for the buyer's orders — used both by the "Minhas compras" */
  /** view switch and on mount (so `comprouProduto` works on the listing grid */
  /** immediately, without waiting for the user to open the orders tab). */
  // Sequência da última chamada: montagem + deep-link (+ troca de lente) podem
  // disparar duas cargas — só a mais recente escreve em `compras`, senão a
  // resposta atrasada (de outra lente) sobrescreve a certa.
  let comprasSeq = 0
  // Carga por período (2026-11-13): a tela pede ao servidor só os pedidos a
  // partir do início do período escolhido (mais os ainda em andamento, de
  // qualquer data, e o que um aviso mandou abrir). Antes vinha o histórico
  // inteiro a cada abertura. `comprasDesdeCarregado`: undefined = nada carregado
  // ainda; null = histórico inteiro; número = início do que foi carregado.
  let comprasDesdeCarregado: number | null | undefined = undefined
  // Quantos pedidos encerrados, mais antigos que o período, ficaram no servidor.
  const comprasMaisAntigos = ref(0)
  // Anúncios já comprados em QUALQUER data (vem do servidor na carga por
  // período): libera a nota no card mesmo com a compra fora do que foi carregado.
  const produtosCompradosServidor = ref<string[]>([])
  /** `silencioso`: recarrega sem trocar a lista pelo indicador de carga — a
   *  tela não pisca nem perde a rolagem (atualização ao vivo, 2026-12-22). */
  async function loadMinhasCompras(silencioso = false) {
    const seq = ++comprasSeq
    // Sob a lente com a compra pelo grupo desligada não há lista do grupo a mostrar.
    await carregarRecursos()
    if (seq !== comprasSeq) return
    if (compraPeloGrupoDesligada.value) { compras.value = []; comprasMaisAntigos.value = 0; loadingPedidos.value = false; return }
    if (!silencioso) loadingPedidos.value = true
    const desde = comprasFromDate.value
    try {
      const r = await api.get(`/auth/compras/minhas${recortePedidosQuery(desde, comprasExpandidas.value, compras.value)}`)
      if (seq !== comprasSeq) return
      const body = r.ok ? await r.json() : []
      // Com `desde` o servidor responde { itens, mais_antigos, produtos_comprados };
      // sem ele, a lista inteira (forma antiga).
      if (Array.isArray(body)) {
        compras.value = body
        comprasMaisAntigos.value = 0
        produtosCompradosServidor.value = []
      } else {
        compras.value = Array.isArray(body?.itens) ? body.itens : []
        comprasMaisAntigos.value = Number(body?.mais_antigos) || 0
        produtosCompradosServidor.value = Array.isArray(body?.produtos_comprados) ? body.produtos_comprados : []
      }
      if (r.ok) comprasDesdeCarregado = desde
    } finally { if (seq === comprasSeq) loadingPedidos.value = false }
    // O recorte default (7 dias) nunca pode esconder a lista inteira: quem tem
    // compras, mas nenhuma na última semana, abriria a aba num vazio que parece
    // bug, não filtro. Enquanto o usuário não mexeu no período, se a janela
    // default não contém nada — ou não contém o pedido que um deep-link mandou
    // abrir expandido — o recorte cai para "Tudo".
    // Vale também quando o que existe ficou no servidor (`comprasMaisAntigos`):
    // o período passa a "Tudo" e o watch abaixo busca o histórico inteiro.
    if (!comprasFiltro.tocado() && (compras.value.length > 0 || comprasMaisAntigos.value > 0)) {
      const visiveis = comprasVisiveis.value
      const deepLinkEscondido = Object.keys(comprasExpandidas.value).some((id) =>
        comprasExpandidas.value[id] && compras.value.some((c) => c.id === id) && !visiveis.some((c) => c.id === id))
      if (visiveis.length === 0 || deepLinkEscondido) {
        comprasPreset.value = 'all'
        comprasFromDate.value = null
        comprasToDate.value = null
      }
    }
  }
  // O período foi alargado para antes do que está carregado (ou para "Tudo"):
  // busca de novo. Encurtar o período não busca nada, o filtro local resolve.
  watch(comprasFromDate, (novo) => {
    if (comprasDesdeCarregado === undefined || comprasDesdeCarregado === null) return
    if (novo == null || novo < comprasDesdeCarregado) void loadMinhasCompras()
  })
  async function irMinhasCompras() {
    comprarView.value = 'compras'
    await loadMinhasCompras()
  }
  const pushPermissaoAtual = ref(pushPermissao())
  const convitePushDispensado = ref((() => {
    try { return sessionStorage.getItem(CONVITE_PUSH_DISPENSADO) === '1' } catch { return false }
  })())
  const ativandoPush = ref(false)
  const mostrarConvitePush = computed(() =>
    pushPermissaoAtual.value === 'default' && !convitePushDispensado.value && vendas.value.length > 0)

  const mostrarConvitePushCompras = computed(() =>
    pushPermissaoAtual.value === 'default' && !convitePushDispensado.value && compras.value.length > 0)

  async function onAtivarPush(de: 'vendas' | 'compras') {
    ativandoPush.value = true
    try {
      const r = await ativarPush()
      pushPermissaoAtual.value = pushPermissao()
      if (r === 'ok') message.success(de === 'compras'
        ? 'Avisos ativados — você fica sabendo na hora quando a sua compra andar.'
        : 'Avisos ativados — você fica sabendo na hora que um comprovante chegar.')
      else if (r === 'negado') message.warning('Permissão negada pelo navegador — para reativar, use as configurações do site.')
      else message.error('Não foi possível ativar os avisos agora.')
    } finally { ativandoPush.value = false }
  }

  function dispensarConvitePush() {
    convitePushDispensado.value = true
    try { sessionStorage.setItem(CONVITE_PUSH_DISPENSADO, '1') } catch { /* sem storage, volta a oferecer */ }
  }

  // ── Modal "Ative as notificações" ao terminar a compra (2026-11-23) ─────────
  // O momento em que o aviso mais vale: a pessoa acabou de pagar e daqui em
  // diante só espera. Abre a cada compra terminada enquanto a permissão estiver
  // por decidir — inclusive depois de um "Agora não" no convite da lista, que é
  // outro momento. "Agora não" aqui cala também o convite da lista, que está
  // logo atrás do modal, até o fim da sessão.
  const showAtivarNotificacoes = ref(false)
  useBackButtonClose(showAtivarNotificacoes)
  function oferecerNotificacoesDaCompra() {
    pushPermissaoAtual.value = pushPermissao()
    if (pushPermissaoAtual.value === 'default') showAtivarNotificacoes.value = true
  }
  async function ativarNotificacoesDoModal() {
    await onAtivarPush('compras')
    showAtivarNotificacoes.value = false
  }
  function recusarNotificacoesDoModal() {
    showAtivarNotificacoes.value = false
    dispensarConvitePush()
  }

  return {
    anexarComprovante, aplicarComprasPreset, askRemoveById, ativandoPush, ativarNotificacoesDoModal,
    cancelRemove, carregarModoPagamento, carrinhoPedeNome, carrinhoPorVendedor, carrinhoSemCpf,
    carrinhoSemEndereco, carrinhoSemNome, carrinhoSemWhatsapp, checkoutCompras, compraGrupoPronta,
    compraPeloGrupoDesligada, comprasExpandidas, comprasFromDate, comprasPreset, comprasToDate,
    comprasVisiveis, conferindoPix, confirmRemoveText, confirmarFreteEFinalizar, copiar,
    copiarDestinatarioNota, copiarRastreio, cpfOk, devolucaoAutoAceiteDias, dispensarConvitePush,
    doRemoveConfirmed, enderecoAtivoId, enderecoGrupoSel, enderecoSel, enderecos, enderecosOk,
    enviandoComprovante, erroCompraGrupo, estiloItemClicavel, estiloItemSeparar, fecharPortaDoEndereco,
    finalizandoVendedorKey, finalizarVendedor, freteEscolhas, freteTotalEscolhido, grupoCompradorLente,
    gruposComOpcoes, gruposCompraProntos, idToRemove, irMinhasCompras, irMinhasComprasDoAviso,
    itensInformaisCarrinho, itensPereciveisCheckout, itensSemEntrega, jaPagueiPix,
    lenteSemGerenciarCompras, limitePedidosMsg, loadMeusGruposCompra, loadMinhasCompras, loadingPedidos,
    mostrarConvitePush, mostrarConvitePushCompras, mudarQuantidadeNoCarrinho, nomePerfil,
    oferecerNotificacoesDaCompra, onAtivarPush, onComprasDateChange, onCpfAdicionado,
    onEnderecoAdicionado, onLocalizacaoMudou, onNomeAdicionado, onWhatsappAdicionado, pararPixAutomatico,
    produtosCompradosServidor, reabrirPix, recusarNotificacoesDoModal, removendoInformais,
    removerItensInformais, removerItensSemEntrega, showAtivarNotificacoes, showCheckoutModal,
    showEnderecoGate, showFreteAviso, showFreteEscolha, showLimitePedidos, showPedidoEmConfirmacao, pedidoEmConfirmacaoMsg, temCpf, temNome, vendas,
    whatsapps, whatsappsOk,
  }
}

export type MercadoCarrinho = ReturnType<typeof useMercadoCarrinho>
