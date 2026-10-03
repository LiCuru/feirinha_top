# Guia geral — dominar o sistema Feirinha Top

> Este é o currículo para eu entender e CONTROLAR o meu próprio sistema, sem ler os 77 docs
> soltos. Cada documento desta pasta é um tema: tem um **guia de estudo** (objetivo,
> pré-requisitos, autoavaliação) e **material** (o que é, as tabelas, o caminho no código,
> a experiência do usuário e a jornada). Mapa rápido dos fluxos-espinha também em
> `../SEIS_FLUXOS_ESPINHA.md`. Visão geral do produto em
> `../../EXPLICADOR_GERAL_DO_SISTEMA.md` e arquitetura em `../../ARCHITECTURE.md`.

## Como usar

- **Um tema por sessão de estudo.** Curtas e frequentes vencem maratonas (modo economia + curso).
- **Siga a ordem.** Cada tema usa o que o anterior ensinou.
- **Leia o código, não só sobre ele.** Para cada tema, abra a rota em `API/src/index.ts`,
  siga para o controller, depois o service, depois a tabela em `banco_de_dados/criacao_das_tabelas.sql`.
  Rotas autenticadas passam por `...A` (authenticateSession + monitorThreats).
- **Feche cada tema respondendo à autoavaliação EM VOZ ALTA.** Se você explica, você domina.
- **IA é tutora, não produtora.** Peça para explicar um trecho ou te questionar; não para escrever.

## Ordem do currículo

**Parte I — a espinha (o que todo o resto reusa)**
1. `01_login_e_sessao.md` — quem é o usuário e como o sistema confia nele.
2. `02_cadastro_produto_venda.md` — o que se vende.
3. `03_compra.md` — o coração do marketplace.
4. `04_lente_de_grupo.md` — como tudo muda ao agir "como grupo".
5. `05_repasses_do_grupo.md` — o dinheiro do grupo chegando a quem produziu.
6. `06_seguranca_da_sessao.md` — a defesa a cada requisição (onde o curso encontra o código).

**Parte II — finanças e produção**
7. `07_minhas_financas.md` — a lente individual (gastos, ganhos, minha parte).
8. `08_nossas_financas.md` — a lente de grupo (nunca mistura com a individual).
9. `12_produto_proveniencia_e_compartilhamento.md` — ligar o anúncio ao plantio/colheita/produto artesanal.
10. `13_grupo_producao_coletiva_e_individual.md` — como o grupo se relaciona com a produção dele e com a de cada pessoa.

**Parte III — governança e segurança operacional**
11. `11_controle_de_acesso_de_grupos.md` — grants, pessoas do grupo, quem pode o quê.
12. `09_moderacoes.md` — identidade, denúncia, conteúdo, repasse atrasado.
13. `10_dashboard_de_seguranca.md` — a ferramenta de operador (ameaças, dispositivos, IPs).

## Convenção de cada documento

Cada tema segue o mesmo molde:
- **Objetivo** — o que vou saber ao fim.
- **Pré-requisitos** — temas que preciso ter visto antes.
- **O que é** — o conceito em linguagem simples.
- **Modelo de dados** — as tabelas principais.
- **Caminho no código** — tela → rota → controller → service → banco.
- **Experiência do usuário e jornada** — o passo a passo de quem usa, e o que sente.
- **Regras que não são óbvias** — as armadilhas e decisões de projeto.
- **Autoavaliação** — perguntas para responder em voz alta.

## Meta realista

Parte I em algumas semanas de sessões curtas. Partes II e III conforme a necessidade. Não
é "saber tudo para sempre" — é ter controle suficiente para fazer deploy, ensinar, defender
e estender sem depender de ninguém. Esse controle chega muito antes do "tudo".
