// A porta de entrada do serviço de pedidos.
//
// O código de cada assunto mora num arquivo próprio (compraCheckout, compraPagamento,
// compraCancelamento…). Esta classe só junta tudo sob o nome `CompraService`, que é
// o que os controllers, os outros serviços e os testes chamam.

import { CompraBase } from './compraBase';
import { CompraMotoboy } from './compraMotoboy';
import { CompraConsulta } from './compraConsulta';
import { CompraRateio } from './compraRateio';
import { CompraCheckout } from './compraCheckout';
import { CompraCancelamento } from './compraCancelamento';
import { CompraPagamento } from './compraPagamento';
import { CompraEntrega } from './compraEntrega';
import { CompraEtiqueta } from './compraEtiqueta';
import { CompraNotaFiscal } from './compraNotaFiscal';
import { CompraReembolso } from './compraReembolso';
import { RECUSA_MOTIVOS, CANCELAMENTO_MOTIVOS } from './compraSerializacao';
import type { RecusaMotivo, CancelamentoMotivo } from './compraSerializacao';
export { RECUSA_MOTIVOS, CANCELAMENTO_MOTIVOS };
export type { RecusaMotivo, CancelamentoMotivo };
export { ENTREGA_NAO_REALIZADA_MOTIVOS } from './compraEntrega';
export type { EntregaNaoRealizadaMotivo } from './compraEntrega';

export class CompraService {
    // ── compraBase.ts ──
    static readonly ENTREGA_FUNCIONALIDADE = CompraBase.ENTREGA_FUNCIONALIDADE;
    static readonly donoMelhorEnvio = CompraBase.donoMelhorEnvio;
    static readonly linkDeRastreio = CompraBase.linkDeRastreio;
    static readonly postagemDeBalcaoPermitida = CompraBase.postagemDeBalcaoPermitida;
    static readonly podeLerCompra = CompraBase.podeLerCompra;

    // ── compraMotoboy.ts ──
    static readonly chamarMotoboy = CompraMotoboy.chamarMotoboy;
    static readonly cancelarMotoboy = CompraMotoboy.cancelarMotoboy;
    static readonly situacaoDoEntregador = CompraMotoboy.situacaoDoEntregador;
    static readonly verCorrida = CompraMotoboy.verCorrida;
    static readonly pedirCorrida = CompraMotoboy.pedirCorrida;
    static readonly confirmarMotoboy = CompraMotoboy.confirmarMotoboy;
    static readonly recusarMotoboy = CompraMotoboy.recusarMotoboy;
    static readonly avisarEntregaDaCorrida = CompraMotoboy.avisarEntregaDaCorrida;

    // ── compraConsulta.ts ──
    static readonly getById = CompraConsulta.getById;
    static readonly listMine = CompraConsulta.listMine;
    static readonly listMineRecorte = CompraConsulta.listMineRecorte;
    static readonly pendenciasColheitaPorGrupo = CompraConsulta.pendenciasColheitaPorGrupo;
    static readonly listSales = CompraConsulta.listSales;
    static readonly temVendaPendente = CompraConsulta.temVendaPendente;
    static readonly listEntregas = CompraConsulta.listEntregas;
    static readonly historicoEntregas = CompraConsulta.historicoEntregas;

    // ── compraRateio.ts ──
    static readonly computeSplit = CompraRateio.computeSplit;

    // ── compraCheckout.ts ──
    static readonly QUANTIDADE_MAX_POR_ITEM = CompraCheckout.QUANTIDADE_MAX_POR_ITEM;
    static readonly create = CompraCheckout.create;
    static readonly createFromCart = CompraCheckout.createFromCart;

    // ── compraCancelamento.ts ──
    static readonly cancelarReservasAbertasDoCarrinho = CompraCancelamento.cancelarReservasAbertasDoCarrinho;
    static readonly cancelarPendentesDoComprador = CompraCancelamento.cancelarPendentesDoComprador;
    static readonly encerrarVendasDoVendedorSuspenso = CompraCancelamento.encerrarVendasDoVendedorSuspenso;
    static readonly encerrarVendasDoGrupoSuspenso = CompraCancelamento.encerrarVendasDoGrupoSuspenso;
    static readonly colocarEmQuarentena = CompraCancelamento.colocarEmQuarentena;
    static readonly cancelar = CompraCancelamento.cancelar;
    static readonly recusarComprovantePix = CompraCancelamento.recusarComprovantePix;
    static readonly encerrarPedidosComComprovanteRecusado = CompraCancelamento.encerrarPedidosComComprovanteRecusado;
    static readonly expirarPedidosNaoPagos = CompraCancelamento.expirarPedidosNaoPagos;

    // ── compraPagamento.ts ──
    static readonly anexarComprovante = CompraPagamento.anexarComprovante;
    static readonly lembrarBaixasPendentes = CompraPagamento.lembrarBaixasPendentes;
    static readonly getComprovanteArquivo = CompraPagamento.getComprovanteArquivo;
    static readonly getQrCodeArquivo = CompraPagamento.getQrCodeArquivo;
    static readonly confirmarPagamento = CompraPagamento.confirmarPagamento;
    static readonly markPaidByTxid = CompraPagamento.markPaidByTxid;
    static readonly varrerPixDoBanco = CompraPagamento.varrerPixDoBanco;
    static readonly conferirPixDoPedido = CompraPagamento.conferirPixDoPedido;
    static readonly conferirPixPorTxid = CompraPagamento.conferirPixPorTxid;

    // ── compraEntrega.ts ──
    static readonly TENTATIVA_REPETIDA_MS = CompraEntrega.TENTATIVA_REPETIDA_MS;
    static readonly marcarSeparado = CompraEntrega.marcarSeparado;
    static readonly marcarConferido = CompraEntrega.marcarConferido;
    static readonly marcarEntregue = CompraEntrega.marcarEntregue;
    static readonly anexarComprovanteFrete = CompraEntrega.anexarComprovanteFrete;
    static readonly getComprovanteFreteArquivo = CompraEntrega.getComprovanteFreteArquivo;
    static readonly reverterStatus = CompraEntrega.reverterStatus;
    static readonly registrarEntregaNaoRealizada = CompraEntrega.registrarEntregaNaoRealizada;
    static readonly reportarNaoEntregue = CompraEntrega.reportarNaoEntregue;

    // ── compraEtiqueta.ts ──
    static readonly gerarEtiqueta = CompraEtiqueta.gerarEtiqueta;
    static readonly imprimirEtiqueta = CompraEtiqueta.imprimirEtiqueta;
    static readonly cancelarEtiqueta = CompraEtiqueta.cancelarEtiqueta;
    static readonly buscarRastreiosPendentes = CompraEtiqueta.buscarRastreiosPendentes;

    // ── compraNotaFiscal.ts ──
    static readonly anexarNotaFiscal = CompraNotaFiscal.anexarNotaFiscal;
    static readonly getNotaFiscalArquivo = CompraNotaFiscal.getNotaFiscalArquivo;
    static readonly solicitarNotaFiscal = CompraNotaFiscal.solicitarNotaFiscal;
    static readonly linhasCsvFiscal = CompraNotaFiscal.linhasCsvFiscal;
    static readonly linhasCsvVendas = CompraNotaFiscal.linhasCsvVendas;
    static readonly resumoFiscalVendas = CompraNotaFiscal.resumoFiscalVendas;
    static readonly lembrarNotasPendentes = CompraNotaFiscal.lembrarNotasPendentes;

    // ── compraReembolso.ts ──
    static readonly anexarComprovanteReembolso = CompraReembolso.anexarComprovanteReembolso;
    static readonly getComprovanteReembolsoArquivoPorImagem = CompraReembolso.getComprovanteReembolsoArquivoPorImagem;
    static readonly getComprovanteReembolsoArquivo = CompraReembolso.getComprovanteReembolsoArquivo;
    static readonly confirmarReembolsoRecebido = CompraReembolso.confirmarReembolsoRecebido;
    static readonly contestarReembolso = CompraReembolso.contestarReembolso;
    static readonly encerrarReembolsosSilenciosos = CompraReembolso.encerrarReembolsosSilenciosos;
    static readonly refund = CompraReembolso.refund;
    static readonly autoAceitarDevolucoesSilenciosas = CompraReembolso.autoAceitarDevolucoesSilenciosas;
    static readonly arrependimentoPublico = CompraReembolso.arrependimentoPublico;
    static readonly linhasDevolucao = CompraReembolso.linhasDevolucao;
    static readonly solicitarDevolucao = CompraReembolso.solicitarDevolucao;
    static readonly registrarDevolucaoRecebida = CompraReembolso.registrarDevolucaoRecebida;
    static readonly aceitarDevolucao = CompraReembolso.aceitarDevolucao;
}
