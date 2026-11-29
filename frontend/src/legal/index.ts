/**
 * Textos redigidos dos Termos de Uso e da Política de Privacidade.
 *
 * São a FONTE dos documentos: a administração carrega o texto em
 * /admin/termos ("Carregar texto redigido"), preenche os campos entre
 * colchetes e publica. Enquanto nada estiver publicado, a página pública
 * (/privacidade, /termos-de-uso) mostra este texto com um aviso de "em
 * revisão". O aceite (/termos) e o portão da API usam SÓ a versão publicada.
 */
import termosDeUso from './termos-de-uso.txt?raw'
import politicaDePrivacidade from './politica-de-privacidade.txt?raw'

export const TEXTO_TERMOS_DE_USO: string = termosDeUso
export const TEXTO_POLITICA_DE_PRIVACIDADE: string = politicaDePrivacidade

/** Data que aparece na primeira linha "Versão de ..." dos textos. */
export const DATA_REDACAO = '29/11/2026'

/**
 * Campos que a responsável precisa preencher antes de publicar:
 * `[NOME COMPLETO DA RESPONSÁVEL]`, `[E-MAIL DE CONTATO]`, `[CIDADE/UF]`.
 * Só colchetes em MAIÚSCULAS contam, para não confundir com citação de lei.
 */
export function placeholdersPendentes(texto: string): string[] {
  const achados = texto.match(/\[[A-ZÀ-Ú][A-ZÀ-Ú0-9 \/\-]*\]/g) ?? []
  return [...new Set(achados)]
}
