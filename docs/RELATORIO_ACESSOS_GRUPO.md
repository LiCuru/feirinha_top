# Relatório — experiência de uso por tipo de acesso (grupo)

> HISTÓRICO (revisado 2026-09-11): este documento descreve o teste de acessos de 2026-08-16 (13 logins, um por grant) e as capturas daquela sessão; o estado atual está em `docs/PERMISSOES_DE_GRUPO.md`. O que mudou desde então: a funcionalidade `compras` (2026-08-22 — um grupo PODE comprar em nome próprio, sob a lente, com `compras / gerenciar` e CNPJ; a frase "um grupo não compra" e a coluna `grupo_comprador_id` "reservada" ficaram para trás), a lente passou a exigir identidade aprovada (2026-08-23), plantio/colheita/processamento viraram `atividade` (D41, 2026-08-30) e entraram as pessoas do grupo sem conta com responsável por item (D42, 2026-09-03). A tabela de acessos e os códigos HTTP dos grants listados continuam válidos.

> Gerado em 2026-08-16 a partir de 13 usuários de teste na **Associação Feirinha da Esquina** (dev), um por permissão. Versão visual (com as mesmas capturas embutidas): artefato “Guia dos Acessos do Grupo”. Regras: `docs/PERMISSOES_DE_GRUPO.md`.

## Como ler

- **Lente**: a pessoa continua ela mesma; escolhe “Atuando como Associação…” e cada tela pede a permissão certa.
- **Permissão** = funcionalidade / acesso: `producao` (Nossa Produção), `produtos` (Mercado do grupo), `financeiro` (Nossas Finanças), `perfil` (o grupo em si), `entrega_*` (baixa nas entregas). Acessos: `visualizar`, `gerenciar`, `aprovar` (só produtos), `entregar` (só entregas).
- `gerenciar` ⊃ `visualizar`; em entregas `gerenciar` ⊃ `entregar`; **`gerenciar` NÃO ⊃ `aprovar`**; criador e `perfil / gerenciar` passam em tudo.
- Na tela: etiqueta “Você pode gerenciar / visualizar / aprovar”; sem permissão o botão não aparece e o estado vazio diz qual permissão pedir.

## As pessoas de teste (senha `Senha123!`)

| Pessoa | E-mail | Permissão |
|---|---|---|
| Maria Vendedora | `maria.seller@example.com` | criou o grupo (nenhuma permissão precisa ser concedida) |
| Vera Produção | `teste.plantas.ver@acessos.example.com` | producao / visualizar |
| Geraldo Produção | `teste.plantas.ger@acessos.example.com` | producao / gerenciar |
| Vitória Produtos | `teste.produtos.ver@acessos.example.com` | produtos / visualizar |
| Gustavo Produtos | `teste.produtos.ger@acessos.example.com` | produtos / gerenciar |
| Aparecida Produtos | `teste.produtos.aprovar@acessos.example.com` | produtos / aprovar |
| Valdir Finanças | `teste.financeiro.ver@acessos.example.com` | financeiro / visualizar |
| Glória Finanças | `teste.financeiro.ger@acessos.example.com` | financeiro / gerenciar |
| Paulo Perfil | `teste.perfil.ger@acessos.example.com` | perfil / gerenciar — “gestão do grupo (acesso total)” |
| Elias Entrega | `teste.entrega.entregar@acessos.example.com` | entrega_local / entregar |
| Gilda Entrega | `teste.entrega.ger@acessos.example.com` | entrega_local / gerenciar |
| Cida Convidada | `teste.convidado@acessos.example.com` | producao / visualizar — convite ainda não aceito |
| Estevão Estranho | `teste.estranho@acessos.example.com` | nenhuma |

Script: `API/scripts/seed-acessos-teste.ts --env docker` (idempotente; depende do grupo da Associação criado pelo `seed-marketplace.ts` — ou do @feirinha-da-esquina já existente no banco de dev).

## Mapa geral (✓ = conseguiu, ✗ = 403)

| O que a pessoa tenta fazer | Criador do grupo | producao / visualizar | producao / gerenciar | produtos / visualizar | produtos / gerenciar | produtos / aprovar | financeiro / visualizar | financeiro / gerenciar | gestão do grupo (acesso total) | entrega_local / entregar | entrega_local / gerenciar | Convite pendente | Sem grupo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Agir como o grupo (a lente) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Nossa Produção — ver | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Nossos Anúncios — ver | ✓ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Vendas do grupo — ver | ✓ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Fila de aprovação — ver | ✓ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Anunciar com a marca do grupo | – | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Aprovar um anúncio | – | – | – | – | ✗ | ✓ | – | ✗ | – | – | ✗ | – | – |
| Fila de entregas — abrir | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Histórico de entregas | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✓ | ✗ | ✗ |
| Nossas Finanças — ver | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Minha parte (quinhão / entregas) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Lançar gasto/ganho do grupo | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Definir a comissão do grupo | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Repasses do grupo — ver | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Editar o perfil do grupo | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Convidar / dar permissão | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Conceder perfil / gerenciar | – | – | – | – | – | – | – | – | ✗ | – | – | – | – |
| Ver a lista de membros | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Ver a autorização de venda do grupo | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |


## Criador do grupo — Maria Vendedora

Quem criou o grupo pode tudo, sempre — e é a única pessoa que dá ou tira o super-acesso `perfil / gerenciar`. Não consegue “sair” do grupo.

![criador-1-producao](acessos/criador-1-producao.jpg)
*Nossa Produção com “Você pode gerenciar”: lápis, lixeira, “+ foto”, “+ plantio” — tudo aparece.*

![criador-2-financas](acessos/criador-2-financas.jpg)
*Nossas Finanças: caixa completo do grupo, frete, e os dois modos no rodapé (Nossas ↔ Minhas).*

![criador-3-mercado-venda](acessos/criador-3-mercado-venda.jpg)
*Mercado → Venda: “+ Anunciar produto”, lápis e lixeira em cada anúncio, “Pausar venda”.*

![criador-3b-aprovar](acessos/criador-3b-aprovar.jpg)
*Aba Aprovar Anúncios com “Você pode aprovar” — o criador passa em tudo, inclusive aprovar.*

![criador-3c-entregas](acessos/criador-3c-entregas.jpg)
*Fila de entregas com o botão “Registrar entrega” em qualquer método.*

![criador-4b-membros](acessos/criador-4b-membros.jpg)
*Página do grupo → Membros: badge “Criador”, cada permissão como etiqueta que fecha (×), e o formulário Conceder acesso.*

![criador-4c-financeiro](acessos/criador-4c-financeiro.jpg)
*Dados financeiros: Pix, CNPJ, autorização de venda (só o criador solicita) e comissão editável.*

**Pode:** Agir como o grupo (a lente); Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Minha parte (quinhão / entregas); Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão; Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** —

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 200, plantios: listar → 200, anúncios do grupo: listar → 200, vendas do grupo: listar → 200, fila de aprovação: ver → 200, entregas: fila → 200, entregas: histórico → 200, finanças: resumo do grupo → 200, finanças: minha parte → 200, lançar atividade (POST) → 201, definir comissão (PUT) → 200, repasses do grupo: pendências → 200, editar bio do grupo (PUT) → 200, buscar usuários p/ convidar → 200, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## producao / visualizar — Vera Produção

Só olha a produção do grupo (plantas, plantios, colheitas, processamentos). Nenhum botão de mexer aparece. Não vê Mercado nem finanças do grupo.

![plantas-ver-1-producao](acessos/plantas-ver-1-producao.jpg)
*“Você pode visualizar”: a produção do grupo aparece sem nenhum controle de edição — nem o lápis do nome, nem lixeiras nas linhas, nem a barra de “+ planta”.*

![plantas-ver-2-financas](acessos/plantas-ver-2-financas.jpg)
*Sem financeiro, a tela abre em “Minhas finanças” (só a própria parte, que é de todo membro — por isso sem etiqueta); tocar em “Nossas finanças” abre a face do grupo com a etiqueta vermelha e o painel no lugar do caixa.*

![plantas-ver-3-mercado-venda](acessos/plantas-ver-3-mercado-venda.jpg)
*Mercado na lente é o Mercado do grupo: abre em Nossos Anúncios e, sem produtos, o lugar do conteúdo é o painel “Vender pelo grupo” — o grupo pode vender, você não tem acesso, quem gerencia, e Pedir acesso (aqui já pedido). A feirinha é sua: “Comprar como eu” sai da lente.*

![plantas-ver-2b-repasses](acessos/plantas-ver-2b-repasses.jpg)
*Repasses: abre em “Meus repasses” (a parte dela, sem etiqueta); “Repasses do grupo” abre com a etiqueta vermelha e o painel no lugar da lista.*

![plantas-ver-3g-comprar-como-eu](acessos/plantas-ver-3g-comprar-como-eu.jpg)
*Depois de “Comprar como eu”: lente desligada, Feirinha pessoal, botões “Compra · Venda” de novo. Um grupo não compra — quem compra é a pessoa, com o Pix e o endereço dela.*

![plantas-ver-3f-pedido](acessos/plantas-ver-3f-pedido.jpg)
*“Pedir acesso” avisa quem gerencia (Maria e Paulo): “Vera pediu acesso a produtos”; um segundo pedido na mesma semana não avisa de novo — o painel mostra “Pedido enviado”.*

![plantas-ver-4b-membros](acessos/plantas-ver-4b-membros.jpg)
*Página do grupo: vê quem tem qual papel (governança é de todos), mas sem e-mails, sem convidados pendentes, sem × nas etiquetas e sem formulário de conceder.*

**Pode:** Agir como o grupo (a lente); Nossa Produção — ver; Minha parte (quinhão / entregas); Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 200, plantios: listar → 200, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 403, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## producao / gerenciar — Geraldo Produção

Cadastra e edita a produção do grupo (planta, plantio, colheita, processamento, fotos). Continua sem acesso a anúncios e finanças.

![plantas-ger-1-producao](acessos/plantas-ger-1-producao.jpg)
*“Você pode gerenciar”: os mesmos controles do criador nesta tela — lápis, “+ foto”, “+ plantio”, barra de cadastro embaixo.*

![plantas-ger-3-mercado-venda](acessos/plantas-ger-3-mercado-venda.jpg)
*Gerenciar a produção não abre o lado Venda: Nossos Anúncios mostra o painel da porta trancada, com Pedir acesso.*

![plantas-ger-4c-financeiro](acessos/plantas-ger-4c-financeiro.jpg)
*Dados financeiros escondidos: Pix e CNPJ só para quem tem financeiro ou gerencia o grupo.*

**Pode:** Agir como o grupo (a lente); Nossa Produção — ver; Minha parte (quinhão / entregas); Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 200, plantios: listar → 200, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 403, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## produtos / visualizar — Vitória Produtos

Vê os anúncios do grupo, as vendas feitas e a fila de aprovação — mas não anuncia, não edita, não aprova. Não vê produção nem finanças.

![produtos-ver-3-mercado-venda](acessos/produtos-ver-3-mercado-venda.jpg)
*Nossos Anúncios com “Você pode visualizar”: sem “+ Anunciar”, sem lápis, sem “Pausar venda” — só o (i) do histórico.*

![produtos-ver-3e-vendas](acessos/produtos-ver-3e-vendas.jpg)
*Vendas feitas do grupo: lê tudo, não dá baixa.*

![produtos-ver-3b-aprovar](acessos/produtos-ver-3b-aprovar.jpg)
*Vê a fila de aprovação (transparência), mas os botões Aprovar/Reprovar não aparecem.*

![produtos-ver-1-producao](acessos/produtos-ver-1-producao.jpg)
*Sem producao, a aba Nossa Produção continua visível: dentro, no lugar das plantas, o painel explica e deixa pedir acesso.*

**Pode:** Agir como o grupo (a lente); Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Minha parte (quinhão / entregas); Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossa Produção — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 200, vendas do grupo: listar → 200, fila de aprovação: ver → 200, anunciar (POST produtos) → 403, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 403, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## produtos / gerenciar — Gustavo Produtos

Anuncia com a marca do grupo, edita, pausa, remove, dá baixa nas entregas. O anúncio que ele cria entra numa fila e só vai ao ar depois que alguém com `aprovar` libera — gerenciar não aprova.

![produtos-ger-3-mercado-venda](acessos/produtos-ger-3-mercado-venda.jpg)
*“Você pode gerenciar”: “+ Anunciar produto”, lápis, lixeira, “Pausar venda”, “Vincular produção”.*

![produtos-ger-3c-entregas](acessos/produtos-ger-3c-entregas.jpg)
*Quem gerencia produtos também vê a fila de entregas e pode registrar entrega.*

![produtos-ger-0-sino](acessos/produtos-ger-0-sino.jpg)
*O sino: “Seu anúncio foi aprovado pelo grupo” — o anúncio de teste que ele criou passou pela fila.*

![produtos-ger-2-financas](acessos/produtos-ger-2-financas.jpg)
*Sem financeiro: Finanças abre na própria parte (quinhão e entregas dele); “Nossas finanças” continua ali e, ao abrir, mostra o painel.*

**Pode:** Agir como o grupo (a lente); Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Minha parte (quinhão / entregas); Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossa Produção — ver; Aprovar um anúncio; Nossas Finanças — ver; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 200, vendas do grupo: listar → 200, fila de aprovação: ver → 200, anunciar (POST produtos) → 201, aprovar anúncio → 403, entregas: fila → 200, entregas: histórico → 200, finanças: resumo do grupo → 403, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## produtos / aprovar — Aparecida Produtos

A responsabilidade separada: aprova ou reprova anúncios dos membros antes de irem à feirinha, e é avisada quando um novo entra na fila. Vê os anúncios, mas não anuncia nem edita.

![produtos-aprovar-3b-aprovar](acessos/produtos-aprovar-3b-aprovar.jpg)
*Aprovar Anúncios com “Você pode aprovar” — aqui os botões Aprovar / Reprovar existem.*

![produtos-aprovar-0-sino](acessos/produtos-aprovar-0-sino.jpg)
*O sino: “Anúncio aguardando aprovação” chegou quando Gustavo anunciou.*

![produtos-aprovar-3-mercado-venda](acessos/produtos-aprovar-3-mercado-venda.jpg)
*Nossos Anúncios em modo leitura: aprovar não é anunciar nem editar.*

**Pode:** Agir como o grupo (a lente); Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Aprovar um anúncio; Minha parte (quinhão / entregas); Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossa Produção — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 200, vendas do grupo: listar → 200, fila de aprovação: ver → 200, anunciar (POST produtos) → 403, aprovar anúncio → 200, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 403, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## financeiro / visualizar — Valdir Finanças

Lê o caixa do grupo (Nossas finanças), os repasses pendentes e os dados bancários (Pix, CNPJ, comissão). Não lança, não edita, não paga repasse.

![financeiro-ver-2-financas](acessos/financeiro-ver-2-financas.jpg)
*Nossas Finanças com “Você pode visualizar”: caixa, frete, lançamentos — sem “+ Atividade”, sem lápis, sem lixeira.*

![financeiro-ver-4c-financeiro](acessos/financeiro-ver-4c-financeiro.jpg)
*Dados financeiros visíveis (Pix, CNPJ, comissão), mas os campos ficam travados.*

![financeiro-ver-3-mercado-venda](acessos/financeiro-ver-3-mercado-venda.jpg)
*Sem produtos, Nossos Anúncios mostra o painel — o grupo pode vender, você não tem acesso, quem gerencia, Pedir acesso.*

**Pode:** Agir como o grupo (a lente); Nossas Finanças — ver; Minha parte (quinhão / entregas); Repasses do grupo — ver; Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 200, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 200, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## financeiro / gerenciar — Glória Finanças

A tesoureira: lança gastos e ganhos do grupo, corrige lançamentos de qualquer membro, registra repasses e define a comissão do grupo. Não mexe em produção, anúncios nem no perfil do grupo.

![financeiro-ger-2-financas](acessos/financeiro-ger-2-financas.jpg)
*“Você pode gerenciar”: “+ Atividade”, lápis e lixeira em cada lançamento (inclusive os de outros membros), “ver excluídos”.*

![financeiro-ger-4c-financeiro](acessos/financeiro-ger-4c-financeiro.jpg)
*Comissão do grupo com “Salvar comissão” — decisão financeira, não de perfil.*

**Pode:** Agir como o grupo (a lente); Nossas Finanças — ver; Minha parte (quinhão / entregas); Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Aprovar um anúncio; Fila de entregas — abrir; Histórico de entregas; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, aprovar anúncio → 403, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 200, finanças: minha parte → 200, lançar atividade (POST) → 201, definir comissão (PUT) → 200, repasses do grupo: pendências → 200, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## gestão do grupo (acesso total) — Paulo Perfil

O super-acesso: equivale ao criador em tudo (perfil, membros, permissões, produção, anúncios, finanças, entregas). Só NÃO pode conceder ou tirar `perfil / gerenciar` de alguém — isso é do criador.

![perfil-ger-4b-membros](acessos/perfil-ger-4b-membros.jpg)
*Membros: etiquetas fecham e há formulário de conceder — mas “gestão do grupo (acesso total)” não aparece no seletor, e a própria etiqueta dele não fecha (só o criador concede/remove).*

![perfil-ger-4c-financeiro](acessos/perfil-ger-4c-financeiro.jpg)
*Dados financeiros abertos e editáveis (equivale ao criador).*

![perfil-ger-3-mercado-venda](acessos/perfil-ger-3-mercado-venda.jpg)
*Mercado com “Você pode gerenciar” — sem nenhum grant de produtos.*

![perfil-ger-3b-aprovar](acessos/perfil-ger-3b-aprovar.jpg)
*E aprova também: can_manage passa em todas as checagens.*

**Pode:** Agir como o grupo (a lente); Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Minha parte (quinhão / entregas); Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão; Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Anunciar com a marca do grupo; Conceder perfil / gerenciar

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 200, plantios: listar → 200, anúncios do grupo: listar → 200, vendas do grupo: listar → 200, fila de aprovação: ver → 200, anunciar (POST produtos) → 403, entregas: fila → 200, entregas: histórico → 200, finanças: resumo do grupo → 200, finanças: minha parte → 200, lançar atividade (POST) → 201, definir comissão (PUT) → 200, repasses do grupo: pendências → 200, editar bio do grupo (PUT) → 200, buscar usuários p/ convidar → 200, conceder perfil/gerenciar a outro → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## entrega_local / entregar — Elias Entrega

Abre a fila de entregas do grupo e dá baixa nos pedidos de entrega na cidade. Não vê o histórico nem os totais, e não vê anúncios, produção ou finanças (só a própria parte).

![entrega-entregar-3c-entregas](acessos/entrega-entregar-3c-entregas.jpg)
*Fila de entregas: só os pedidos de entrega na cidade têm “Registrar entrega” ativo — Correios e retirada ficam travados.*

![entrega-entregar-3-mercado-venda](acessos/entrega-entregar-3-mercado-venda.jpg)
*Venda existe por causa das entregas, mas Nossos Anúncios mostra o painel da porta trancada em vez dos anúncios — sem erro vermelho.*

![entrega-entregar-2-financas](acessos/entrega-entregar-2-financas.jpg)
*Finanças: só a própria parte (entregas que ele fez e o que tem a receber).*

**Pode:** Agir como o grupo (a lente); Fila de entregas — abrir; Minha parte (quinhão / entregas); Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Histórico de entregas; Nossas Finanças — ver; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, entregas: fila → 200, entregas: histórico → 403, finanças: resumo do grupo → 403, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## entrega_local / gerenciar — Gilda Entrega

Tudo que o entregador faz, mais o Histórico de entregas (quem entregou o quê, quanto tem a receber). gerenciar implica entregar.

![entrega-ger-3c-entregas](acessos/entrega-ger-3c-entregas.jpg)
*Mesma fila do entregador…*

![entrega-ger-3d-entregas-historico](acessos/entrega-ger-3d-entregas-historico.jpg)
*…mais o Histórico de entregas com totais a repassar por entregador.*

**Pode:** Agir como o grupo (a lente); Fila de entregas — abrir; Histórico de entregas; Minha parte (quinhão / entregas); Ver a lista de membros; Ver a autorização de venda do grupo

**Não pode:** Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Aprovar um anúncio; Nossas Finanças — ver; Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 200, grupo (dados) → 200, membros (lista) → 200, vendedor-autorizacao/status → 200, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, aprovar anúncio → 403, entregas: fila → 200, entregas: histórico → 200, finanças: resumo do grupo → 403, finanças: minha parte → 200, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## Convite pendente — Cida Convidada

Recebeu um convite (e a notificação), mas até aceitar em Perfil → Meus grupos não é membro: não consegue agir como o grupo, e nada do grupo aparece para ela.

![convidado-0-meus-grupos](acessos/convidado-0-meus-grupos.jpg)
*Perfil → Meus grupos: nenhum grupo ainda; o convite aparece embaixo com Aceitar / Recusar.*

![convidado-0-sino](acessos/convidado-0-sino.jpg)
*O sino: “Convite para o grupo …” — foi avisada.*

**Pode:** —

**Não pode:** Agir como o grupo (a lente); Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Minha parte (quinhão / entregas); Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão; Ver a lista de membros; Ver a autorização de venda do grupo

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 403, grupo (dados) → 403, membros (lista) → 403, vendedor-autorizacao/status → 403, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 403, finanças: minha parte → 403, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## Sem grupo — Estevão Estranho

Usuário comum, fora do grupo. Toda tentativa de agir como o grupo é recusada; só vê o que é público (a vitrine /g/…).

![estranho-0-meus-grupos](acessos/estranho-0-meus-grupos.jpg)
*Nenhum grupo, nenhum convite. Nada da Associação aparece em lugar nenhum.*

**Pode:** —

**Não pode:** Agir como o grupo (a lente); Nossa Produção — ver; Nossos Anúncios — ver; Vendas do grupo — ver; Fila de aprovação — ver; Anunciar com a marca do grupo; Fila de entregas — abrir; Histórico de entregas; Nossas Finanças — ver; Minha parte (quinhão / entregas); Lançar gasto/ganho do grupo; Definir a comissão do grupo; Repasses do grupo — ver; Editar o perfil do grupo; Convidar / dar permissão; Ver a lista de membros; Ver a autorização de venda do grupo

<details><summary>Códigos HTTP</summary>

minhas-permissoes → 403, grupo (dados) → 403, membros (lista) → 403, vendedor-autorizacao/status → 403, plantas: listar → 403, plantios: listar → 403, anúncios do grupo: listar → 403, vendas do grupo: listar → 403, fila de aprovação: ver → 403, anunciar (POST produtos) → 403, entregas: fila → 403, entregas: histórico → 403, finanças: resumo do grupo → 403, finanças: minha parte → 403, lançar atividade (POST) → 403, definir comissão (PUT) → 403, repasses do grupo: pendências → 403, editar bio do grupo (PUT) → 403, buscar usuários p/ convidar → 403, meus convites (sem lente) → 200, meus grupos (sem lente) → 200

</details>

## Achados do teste (corrigidos na mesma sessão) — inclui as verificações de sessão/login

- **Nossa Produção sem permissão mostrava “Erro ao carregar plantas” (toast vermelho) e um vazio que mandava “usar os botões abaixo” — sem botão nenhum.** Agora: sem toast; o vazio diz “peça a permissão producao / visualizar”. Membro visualizar num grupo vazio lê “O grupo ainda não cadastrou nenhuma planta”.
- **A aba “Aprovar Anúncios” aparecia para qualquer membro na lente (também para quem só tem producao) — e dava 403 ao abrir.** Agora só aparece com algum acesso a produtos.
- **Uma falha de rede numa única chamada a /auth/me (ao trocar de tela) derrubava a sessão inteira — a pessoa era mandada de volta ao login. Na roça, sem sinal, isso ia acontecer o tempo todo.** Agora: só 401/403 apagam a sessão; erro de rede ou 5xx mantém o token e tenta /auth/me uma segunda vez.
- **Portas trancadas: primeiro foram escondidas (aba Nossa Produção e botão Venda sumiam sem grant); revisto no dia seguinte — num grupo que está aprendendo a ferramenta, quem não vê a porta não sabe o que existe nem pede.** Regra final: portas visíveis; a porta trancada se explica no próprio lugar do conteúdo (painel, não modal — mesma experiência em Nossos Anúncios, Vendas, Nossa Produção, Nossas Finanças e Repasses do grupo): o estado do grupo (ex.: autorizado a vender), a sua situação, quem gerencia (por nome) e “Pedir acesso” — que avisa os gestores uma vez por semana. O 403 continua sem botão vermelho: o painel É a resposta.
- **A lista de membros mostrava e-mails e convidados pendentes a qualquer membro.** Agora: quem não gerencia vê nomes e papéis (governança é de todos), sem e-mails e sem quem ainda não aceitou o convite.
- **“perfil / gerenciar” parecia “edita a página do grupo”, mas é acesso total.** Agora aparece como “gestão do grupo (acesso total)” nas etiquetas, no seletor e nas notificações, com a explicação de a quem dar.
- **Sem grant nenhum numa tela ainda alcançável (ex.: entregador em Nossos Anúncios), a tela ficava sem etiqueta; e na Nossa Produção ainda sobravam o lápis do nome, lixeiras de plantio/colheita/processamento e os controles do detalhe do processamento para quem só visualiza.** Agora a etiqueta diz “Você não tem acesso” (vermelha) e todos esses controles seguem producao / gerenciar.
- **A sessão estava presa ao User-Agent completo (que muda a cada atualização mensal do Chrome/Samsung Internet) e à resolução crua da tela (que no Android vira quando o celular deita) — cada atualização ou rotação derrubava a sessão: “o app me deslogou do nada”.** Agora a sessão compara família do navegador + família do sistema + tipo de aparelho + tela física (sem orientação) + profundidade de cor. Atualizar o navegador ou virar o celular não desloga; um token usado de outra máquina ou outro navegador continua caindo. A impressão exata segue identificando o aparelho para bloqueios e limites.
- **O limite de login por IP (10 a cada 15 min) contava logins bem-sucedidos. Na roça muitos celulares saem com o mesmo IP (CGNAT da operadora, ou o roteador do salão da associação): numa noite de cadastro presencial, a 11ª pessoa recebia “Muitas tentativas”.** Agora só falhas contam (uma resposta 2xx devolve a vaga). Força bruta continua coberta pelo bloqueio por conta (5 tentativas) + captcha.
- **Na lente, o Mercado abria na Feirinha (compra) como se o grupo fosse comprar — mas um grupo não compra (ninguém pediu; seria excesso), e o Pix/endereço eram sempre da pessoa: confuso.** Agora, na lente, o Mercado é o lado Venda (Nossos Anúncios, com etiqueta); o botão vira “Comprar como eu” e sai da lente para a feirinha pessoal. A coluna `grupo_comprador_id` fica reservada e documentada: só nasceria com um grant `compras`.
- **Verificado, sem mudança: atrás do Cloudflare (nuvem laranja → balanceador → ingress → pod) o detector de spoofing de IP fica quieto (o vizinho de socket é IP privado) e é só de log; o IP real vem de CF-Connecting-IP. Os logouts vistos no dev pelo túnel eram a sessão sendo apagada por erro de rede (já corrigido acima), não o detector.** Regra que fica: a origem nunca deve ser exposta sem o Cloudflare — sem ele, esse header pode ser forjado para driblar limites por IP.
