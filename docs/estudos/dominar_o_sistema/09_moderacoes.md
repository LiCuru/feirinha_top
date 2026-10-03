# 09 — Moderações

> Parte III do currículo. Ver `00_GUIA_GERAL.md`. Pré: `11` (controle de acesso).

## Objetivo
Entender os fluxos de moderação: aprovar identidade, tratar denúncias, moderar conteúdo e
acompanhar repasse atrasado. É o trabalho de quem tem grant `moderacao`.

## O que é
Moderação é o conjunto de decisões humanas que mantêm a plataforma confiável: quem é quem
(identidade), o que é denunciado, o que é conteúdo impróprio, e quem está deixando de pagar
produtor. Tudo gated por grant `moderacao/gerenciar`.

## Modelo de dados
- `usuario_identidade` — documento enviado para moderação: pendente → aprovada | rejeitada.
- `denuncia` — denúncias sobre produto/atividade/planta/usuário, com status e review.
- Conteúdo: moderação de imagem (SightEngine) e de texto nos serviços de conteúdo.
- Repasse atrasado: `grupo_repasse_lote` sem repasse > 30 dias (ver doc 05).

## Caminho no código
- Identidade: `/auth/moderacao/identidades`, `/:id/aprovar`, `/:id/rejeitar`, `/:id/arquivo`
  (`API/src/index.ts:975-978`) → `src/services/user/identidadeService.ts`.
- Denúncias: `/auth/denuncias`, `/auth/denuncias/:id/review` (`index.ts:1010-1011`) →
  `src/services/social/denunciaService.ts`.
- Conteúdo: `src/services/content/moderationService.ts` / `contentModerationService.ts`.
- Repasse atrasado: `/auth/moderacao/repasses-atrasados` (`index.ts:992`).

## Experiência do usuário e jornada
**Moderadora:** abre a fila → vê documentos de identidade pendentes → abre o arquivo (bucket
privado, só ela e o dono veem) → aprova ou rejeita (reenvio volta a pendente). Vê denúncias
e decide. Acompanha grupos em atraso de repasse.
**Usuário comum:** envia o documento e espera; é só ao ser aprovado que a lente de grupo
libera. Pode denunciar um produto.
O que a moderadora sente: "tenho uma fila clara e as ferramentas para decidir com contexto".
O que o usuário sente: "mandei meu documento e sei que alguém confiável vai avaliar".

## Regras que não são óbvias
- Identidade aprovada é PRÉ-REQUISITO da lente de grupo (liga com docs 04 e 11).
- O arquivo de identidade só é visto pelo dono ou por quem tem grant moderacao (IDOR — ver
  `docs/relatorios_pentest/2026-09-12_idor_arquivos_privados.md`).
- Repasse atrasado não é só alerta: trava o grupo de anunciar até pagar (doc 05).
- Moderação de conteúdo mistura automático (SightEngine) + decisão humana.

## Autoavaliação
- Quais são os quatro fluxos de moderação e o que cada um resolve?
- Por que a aprovação de identidade é pré-requisito para a lente de grupo?
- Quem pode ver o arquivo de um documento de identidade, e por quê?
