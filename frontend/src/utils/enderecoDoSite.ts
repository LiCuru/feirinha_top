/**
 * O endereço desta instalação como a pessoa o vê na barra do navegador
 * (exemplo.org), para os textos que mostram o endereço público de um perfil
 * ou de um grupo (2026-12-07). Vem do próprio navegador: nenhum domínio fica
 * escrito no código, e a feirinha de outra pessoa mostra o endereço dela.
 */
export const ENDERECO_DO_SITE: string =
  typeof window !== 'undefined' && window.location?.host ? window.location.host : ''
