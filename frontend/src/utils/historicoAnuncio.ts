/**
 * Rótulos do histórico do ANÚNCIO (produto_evento + tabelas append-only,
 * ProdutoVendaService.historico). Usados no "i" de Meus/Nossos Anúncios do
 * Mercado e no "i" dos cards de Produção/Finanças (2026-10-23), para o mesmo
 * evento ter o mesmo nome nas duas telas.
 */
export const HISTORICO_LABELS: Record<string, string> = {
  criado: 'Anúncio criado',
  titulo_alterado: 'Título alterado',
  descricao_alterada: 'Descrição alterada',
  preco_alterado: 'Preço alterado',
  variante_adicionada: 'Variante adicionada',
  variante_removida: 'Variante removida',
  variante_alterada: 'Variante editada',
  estoque_adicionado: 'Estoque adicionado',
  estoque_removido: 'Estoque removido',
  foto_adicionada: 'Foto adicionada',
  foto_removida: 'Foto removida',
  capa_alterada: 'Foto de capa alterada',
  ativado: 'Anúncio ativado',
  desativado: 'Anúncio desativado',
  destacado: 'Anúncio destacado',
  destaque_removido: 'Destaque removido',
  excluido: 'Anúncio excluído',
  restaurado: 'Anúncio recuperado',
  producao_vinculada: 'Produção vinculada',
  producao_desvinculada: 'Produção desvinculada',
  enviado_para_aprovacao: 'Enviado para aprovação (editado)',
  migrado_para_grupo: 'Migrado da conta pessoal para o grupo',
  // 2026-12-20: detalhe = nome da etiqueta.
  etiqueta_adicionada: 'Etiqueta adicionada',
  etiqueta_removida: 'Etiqueta removida',
  aprovado: 'Anúncio aprovado',
  reprovado: 'Anúncio reprovado',
  // D42: "de quem é" (pessoa do grupo). detalhe = nome da pessoa.
  responsavel_definido: 'Responsável definida',
  responsavel_herdado: 'Responsável herdada da produção',
  responsavel_alterado: 'Responsável alterada',
}

/** Tipo de produção → rótulo (D60: tipo único "producao"; os antigos ficam para registros velhos). */
const ROTULO_PRODUCAO: Record<string, string> = { producao: 'Produção', plantio: 'Plantio', colheita: 'Colheita', fabricacao: 'Fabricação' }

export function historicoAnuncioLabel(tipo: string, detalhe: string | null | undefined): string {
  const base = HISTORICO_LABELS[tipo] ?? tipo
  if (tipo === 'preco_alterado' && detalhe) return `${base} para R$ ${Number(detalhe).toFixed(2).replace('.', ',')}`
  if (tipo === 'producao_vinculada' && detalhe) return `${base}: ${ROTULO_PRODUCAO[detalhe] ?? detalhe}`
  if (detalhe) return `${base}: ${detalhe}`
  return base
}
