/**
 * O nome desta instalação em todos os textos das telas (2026-12-05). Vem de
 * VITE_NOME_DA_FEIRINHA; sem ela, "Feirinha Top".
 *
 * Existe para quem roda a própria feirinha e para distinguir duas feirinhas
 * lado a lado no teste da federação (scripts/federacao-dev.sh). O título do
 * index.html e o manifesto são trocados em vite.config.ts; os e-mails e a
 * prévia de link, na API (NOME_DA_FEIRINHA). Os Termos e a Política ficam de
 * fora: são documentos. Os textos supõem um nome feminino ("na …", "da …").
 */
export const NOME_DA_FEIRINHA: string =
  String(import.meta.env.VITE_NOME_DA_FEIRINHA ?? '').trim().slice(0, 40) || 'Feirinha Top'
