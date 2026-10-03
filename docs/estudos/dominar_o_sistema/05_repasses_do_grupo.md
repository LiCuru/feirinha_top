# 05 — Repasses do grupo

> Parte I do currículo. Ver `00_GUIA_GERAL.md`. Pré: `03` (compra), `04` (lente de grupo).

## Objetivo
Entender como, quando um grupo vende, o valor é dividido entre quem produziu e como se prova
que cada produtor recebeu. Usa compra (de onde vem o valor) + lente de grupo (quem recebe).

## O que é
Quando a venda é do grupo, o dinheiro cai na conta do grupo (ou de quem recebeu o Pix), e o
grupo precisa **repassar** a parte de cada produtor. O repasse é feito em **lotes**, por
pessoa, com comprovante, e tem trava e alerta quando atrasa.

## Modelo de dados
- `repasse` — o quanto é devido a cada favorecido por compra/papel.
- `grupo_repasse_lote` — um pagamento a um favorecido (`produtor_id` ou `pessoa_id`), valor,
  `pago_por`, `pago_em`, `confirmado_em`, `qr_code_key`.
- `grupo_repasse_comprovante` — o comprovante do lote (imagem no bucket privado), rejeição.

## Caminho no código
- Rotas (lente/admin de grupo): `/auth/grupos/:grupoId/repasses/pendencias`, `/por-pessoa`,
  `/atraso` (`API/src/index.ts:987+`) → `src/services/marketplace/grupoRepasseService.ts`.
- Moderação: `/auth/moderacao/repasses-atrasados` (`index.ts:992`).
- Financeiro da plataforma (outro nível): `/auth/financeiro/repasses` (`index.ts:1046`).

## Experiência do usuário e jornada
1. O grupo vende; cada venda gera uma pendência de repasse por produtor.
2. Quem tem grant financeiro no grupo vê as pendências, por pessoa.
3. Paga o produtor por Pix (anexa o comprovante; o QR do lote fica arquivado).
4. **O produtor favorecido confirma** que recebeu — só ele fecha o ciclo.
5. Se passa de 30 dias sem repassar, dispara alerta e o grupo fica travado para anunciar
   até pagar.
O que o produtor sente: "o grupo vendeu o meu, e eu vejo o quanto é meu e confirmo quando
cai na conta". O que o gestor sente: "tenho a lista do que devo e a prova de cada pagamento".

## Regras que não são óbvias
- "Pago" de verdade = confirmado pelo FAVORECIDO, não só marcado pelo gestor.
- Atraso > 30 dias → alerta à moderação/gestora + trava de anúncio do grupo.
- Quinhão por pessoa pode ir para `grupo_pessoa` sem conta (modelo gestora-cêntrico).
- Comprovante de repasse mora no bucket privado, servido por proxy autenticado.

## Autoavaliação
- Quando um grupo vende, o que gera a pendência de repasse e como o valor é dividido?
- Por que "pago" só conta quando o favorecido confirma?
- O que acontece se o grupo atrasa o repasse além de 30 dias?
