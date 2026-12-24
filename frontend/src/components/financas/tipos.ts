// Formas dos dados de Finanças partilhadas entre a tela (GastosResumo.vue) e
// as partes dela.

export interface ResponsavelRef { id: string; nome: string; sem_conta: boolean; usuario?: { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null } | null }

/** Frete das vendas — card próprio, FORA de total_geral/total_earned (os
 *  totais são de produção e produto; frete é repasse de custo de envio). */
export interface FreteMovimento { compra_id: string; data: string; metodo: string; tipo: 'recebido' | 'pago'; valor: number; pendente: boolean }
/** Resumo financeiro do pedido para o modal do extrato — sem comprador nem
 *  endereço: acesso a finanças não é acesso operacional. */
export interface FretePedidoItem { titulo: string; quantidade: number; valor_unitario: number }
export interface FreteEntregador { nome: string | null; username_slug: string | null }
export interface FretePedido { compra_id: string; data: string; status: string; metodo: string; total: number; frete_recebido: number; frete_pago: number | null; frete_pago_entregador?: number | null; entregador?: FreteEntregador | null; itens: FretePedidoItem[] }
/** Tarifa estimada do banco nos pedidos pagos pelo Pix conferido pelo banco (2026-12-22). */
export interface ResumoTarifaBanco { recebido: number; tarifa: number; pedidos?: { compra_id: string; data: string; recebido: number; tarifa: number }[] }
export interface ResumoFrete { recebido_correios: number; recebido_local: number; pago_correios: number; pago_entregador?: number; extrato?: FreteMovimento[]; pedidos?: FretePedido[] }

export interface ComissaoCompra { compra_id: string; data: string; quantidade: number; vendido: number; parte_grupo: number | null; quinhao: number | null; status?: string }
export interface ComissaoProduto { post_id: string; titulo: string; unidades: number; vendido: number; parte_grupo: number | null; quinhao: number | null; imagens: string[]; responsavel?: ResponsavelRef | null; compras: ComissaoCompra[] }
export interface ComissaoPessoa { chave: string; nome: string; vendido: number; parte_grupo: number; quinhao: number; compras: number }
export interface Comissao { produtos: ComissaoProduto[]; pessoas: ComissaoPessoa[]; totais: { vendido: number; grupo: number; quinhoes: number; compras: number; sem_divisao: number } }
