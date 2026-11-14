# Teste manual — repasses do grupo

Escrito 2026-09-17. Roteiro para conferir, no app do dev, que o dinheiro de
uma venda **com a marca do grupo** chega a quem produziu e a quem entregou,
do jeito que o desenho manda (D42 quinhão por pessoa, "pago = confirmado por
quem recebeu" de 2026-09-07, D48 atraso suspende o grupo). A parte automática
já existe e passou hoje (26 casos em 5 suítes da API + 5 da tela):

| Suíte | O que cobre |
|---|---|
| `API/tests/services/repasseService.test.ts` | janela do CDC (perecível libera na entrega; não perecível 7 dias), fila, pagar, duplicata, reembolso tira da fila |
| `API/tests/services/grupoRepassePessoa.test.ts` | quinhão por pessoa (com e sem conta), legado (quem publicou), Minhas finanças na lente |
| `API/tests/services/grupoRepasseComprovante.test.ts` | avisos do comprovante (primeiro, tardio, reenvio) e o selo após confirmar |
| `API/tests/services/grupoRepasseAtraso.test.ts` | detecção do atraso, trava do anúncio, alerta à moderação e à gestora, destrava ao pagar |
| `API/tests/services/repasseLembreteService.test.ts` | o relógio (sexta 8h lembrete; diário 9h atraso + escada + lembretes de confirmação) |
| `API/tests/utils/repasseCiclo.test.ts` | D53: vencimento a partir do dia do repasse (semanal/mensal, São Paulo), validação do par ciclo+dia |
| `API/tests/services/grupoRepasseEscada.test.ts` | D53: sem dia não anuncia; escada V-2/V/V+7/V+12 uma vez cada; V+15 bloqueia; comprovante recusado reabre a dívida e pagar de novo move a linha; lembrete de confirmação 2d/7d; `politica()` e histórico de gestoras |
| `API/tests/services/emailAviso.test.ts` | D53: aviso de repasse sai por e-mail com link da tela e de descadastro; token adulterado recusado; descadastro e religar |
| `frontend/src/components/__tests__/RepassesGrupo.test.ts` | tabela "Por pessoa", faixa de atraso, lote de pessoa sem conta |

Este roteiro é a camada humana: o que só o olho pega (texto, botão que some,
sino que chega, valor na tela).

> **D53 (2026-10-03) — o que mudou e o que conferir a olho:** (1) em
> Configurações do grupo há o cartão **Dia do repasse**; sem ele, "Anunciar"
> recusa com "Defina o dia do repasse…". (2) Na tela de Repasses, o botão
> **"i" Como funciona o repasse** abre sozinho na primeira visita e mostra o
> dia, o próximo vencimento, quem responde (e o link "Ver histórico de
> gestoras") e quando cada aviso sai. (3) Um aviso de repasse clicado (sino,
> push ou e-mail) abre a face certa com o lote destacado; para o produtor com
> lote em aberto, o diálogo de confirmação já vem aberto. (4) Recusar o
> comprovante marca o lote como **contestado** nas duas faces e o valor volta
> em "Pendente" (e na faixa de atraso, se o vencimento já passou). (5) O
> rodapé de cada e-mail tem "parar de receber", que leva a
> `/avisos/descadastrar` e grava o descadastro sem login. (6) O convite com
> Financeiro/gerenciar mostra o parágrafo do que a pessoa assume.

Tempo estimado: 60–90 min com o elenco já semeado. O Passo 7 (atraso) exige
mexer no banco.

---

## Como o repasse funciona (para saber o que esperar)

Numa venda do grupo o comprador paga **para o grupo** (Pix do grupo). O grupo
então deve a cada favorecido a parte dele. Cada dívida passa por estes
estados:

| Estado | Onde aparece | Como entra / sai |
|---|---|---|
| **aguardando liberação** | Repasses do grupo, sem botão de pagar | venda paga **e** entregue, mas ainda na janela de arrependimento do CDC: perecível libera **na hora da entrega**; não perecível libera **7 dias** depois |
| **pendente** | Repasses do grupo → lista de pendências, com QR/copia-e-cola e botão *Enviar comprovante e registrar pagamento* | a janela venceu; some quando a gestora registra o pagamento |
| **aguardando confirmação do produtor** | lote pago, etiqueta amarela | a gestora registrou o Pix (com ou sem comprovante); some quando quem recebe confirma |
| **recebimento confirmado** | lote pago, etiqueta verde | o favorecido tocou *Já recebi, confirmar* — é o único estado que conta como **Confirmado** na tabela "Por pessoa" |
| **pago — sem confirmação no app** | lote de **pessoa sem conta**, etiqueta azul | fica aqui para sempre; o comprovante anexado pela gestora é o registro |

O que mais importa saber:

1. **Quem recebe** é o **responsável** do anúncio ("De quem é", no modal de
   anunciar/editar): uma pessoa do grupo, com conta ou sem. Sem responsável
   vale a regra antiga: quem publicou o anúncio.
2. **Duas dívidas por venda quando há entrega na cidade:** o quinhão do
   produtor e o **frete** para quem registrou a entrega (etiqueta 🛵 entrega,
   sempre uma conta, porque quem entregou fez login). Retirada no local e
   Correios **não** geram repasse de entrega.
3. **Permissão:** só `financeiro / gerenciar` (ou a criadora, ou `perfil /
   gerenciar`) vê o botão de pagar. `financeiro / visualizar` vê tudo, sem
   botão. Sem grant nenhum a tela abre em **Meus repasses**, que é de todo
   membro.
4. **Meus repasses** é o outro lado: cada pessoa vê os lotes em que é
   favorecida (na aba *Repasses* de Minhas plantas, fora da lente) e é ali
   que confirma ou marca o comprovante como inválido.
5. **Atraso:** quinhão liberado há **mais de 30 dias** sem repasse. Faixa
   vermelha em Repasses do grupo, etiqueta "N dias" na linha da pessoa, aba
   *Repasses* da Moderação, e o grupo **para de vender** (D48) até pagar a
   parcela vencida. A notificação (sino/push) do atraso sai só pelo relógio
   diário das 9h, uma vez a cada 6 dias por grupo.
6. **Lembrete semanal:** sexta 8h, sino "Repasses a fazer" para quem gerencia
   o financeiro, se houver pendência. Não tem botão para forçar; só o teste
   automatizado cobre.

---

## 0. Preparação

```bash
cd API
npx ts-node --transpile-only scripts/seed-marketplace.ts --env docker   # se o banco dev estiver vazio
npx ts-node scripts/seed-acessos-teste.ts --env docker    # elenco da Associação (RELATORIO_ACESSOS_GRUPO.md)
```

Dev com **Pix manual** (`PAGAMENTO_MANUAL=true`): o comprador "paga por fora"
e o vendedor clica *Confirmar pagamento recebido* em **Vendas feitas**.
Senha de todo mundo: `Senha123!`.

⚠ A Associação só aparece na feirinha **seg–sex** (janela de pedidos). Fora
disso, ajuste em *Grupo → Horários* antes de começar.

⚠ Se a Associação estiver em **atraso** de um teste anterior (faixa vermelha
em Repasses do grupo), pague ou desfaça o recuo no banco (Passo 7) antes de
começar — com atraso o grupo não anuncia nem vende.

### Elenco

| Papel neste roteiro | Pessoa | E-mail | Permissão na Associação |
|---|---|---|---|
| Criadora do grupo (anuncia, aprova, paga) | Maria Vendedora | `maria.seller@example.com` | criadora — passa em tudo |
| Tesoureira (paga os repasses) | Glória Finanças | `teste.financeiro.ger@acessos.example.com` | `financeiro / gerenciar` |
| Só olha o dinheiro | Valdir Finanças | `teste.financeiro.ver@acessos.example.com` | `financeiro / visualizar` |
| Produtora COM conta (responsável do anúncio, confirma o recebimento) | Vera Produção | ver `RELATORIO_ACESSOS_GRUPO.md` | `producao / …` — sem `financeiro` |
| Produtora SEM conta | Dona Cida | — (criada no Passo 5) | pessoa do grupo, sem login |
| Entregador | Elias Entrega | ver `RELATORIO_ACESSOS_GRUPO.md` | `entrega_local` |
| Gestora de anúncios | Gustavo Produtos | `teste.produtos.ger@acessos.example.com` | `produtos / gerenciar` |
| Comprador 1 (Londrina, entrega na cidade) | Pedro Comprador | `pedro.buyer@example.com` | — |
| Compradora 2 (Rolândia) | Lia Compradora | `lia.buyer@example.com` | — |
| Moderação da plataforma | a sua conta | — | `moderacao / gerenciar` |

Antes de começar, confira que **Vera** e **Elias** têm chave Pix no perfil
(Perfil → dados de recebimento). Sem chave, a pendência aparece sem o
QR/copia-e-cola e sem valor para copiar — a gestora ainda pode registrar o
pagamento, mas o roteiro conta com o botão *Copiar Pix*.

Três janelas de navegador ajudam: lente do grupo (Maria/Glória), produtora
(Vera) e comprador (Pedro).

### Como ligar a lente do grupo

Toque no **avatar no canto superior** → escolha *Associação Feirinha da
Esquina*. O título passa a dizer "Atuando como Associação…". **Repasses do
grupo** fica em *Minhas plantas → Repasses* com a lente ligada; **Meus
repasses** é a mesma aba **sem** a lente (ou o seletor no alto da tela).

### Como olhar no banco (opcional, mas é a prova)

```bash
docker exec -it database psql -U ecde_user -d ecde_db -c "
SELECT id, status, paid_at, liberacao_prevista
  FROM compra
 WHERE grupo_vendedor_id = (SELECT id FROM grupo WHERE username_slug = 'associacao-feirinha-da-esquina')
 ORDER BY \"timestamp\" DESC LIMIT 5;"
```

(Usuário e banco vêm do `DATABASE_URL` do `.env.docker`. Se o slug do grupo
for outro, pegue-o da URL da vitrine `/g/<slug>`.)

---

## Passo 1 — Venda perecível com responsável: a pendência nasce na entrega

1. **Maria**, com a lente: Mercado → *Anunciar* → "Alface de teste",
   1 variante (unidade, R$ 10), Estoque 10, **Perecível: Sim**, entrega na
   cidade ligada, **De quem é: Vera**. Salvar → *Aguardando aprovação* →
   **Aprovar**.
2. **Pedro** (sem lente): compra **2** com entrega no endereço dele →
   *Confirmar e gerar Pix*.
3. **Maria** (ou Gustavo), lente: *Vendas feitas* → **Confirmar pagamento
   recebido**.
4. **Glória**, lente: *Repasses* → olha a tela **antes** da entrega.
5. **Elias**, lente: *Nossas entregas pendentes* → pedido de Pedro →
   **Registrar** → modal "Confirmar entrega?" → confirmar.
6. **Glória**: *Repasses* de novo. **Valdir**: a mesma tela. **Vera** (sem
   lente): *Minhas plantas → Repasses*.

Esperado:
- [ ] Passo 4: a venda **não** aparece como pendência (paga, mas não entregue).
- [ ] Passo 6, Glória: **duas** pendências novas — *Vera* (quinhão da venda)
      e *Elias* com a etiqueta **🛵 entrega** (o frete local do grupo, R$ 8 no
      seed). Cada uma com "Venda 1 · liberada <hoje>", QR + botão
      **📋 Copiar Pix (R$ X)** e **📎 Enviar comprovante e registrar pagamento**.
- [ ] O quinhão de Vera é **menor ou igual** ao vendido (R$ 20 menos a
      parte do grupo). Anote o valor: ele volta nos passos seguintes.
- [ ] Tabela **Por pessoa**: linha *Vera* com Vendido R$ 20, Quinhão = o valor
      da pendência, Confirmado R$ 0, Aguardando R$ 0, **Pendente** = quinhão.
- [ ] **Valdir** vê as mesmas pendências e a tabela, **sem** os botões de
      copiar/enviar (etiqueta de acesso diz "visualizar").
- [ ] **Vera**, em Meus repasses: **nada ainda** ("Você ainda não tem
      repasses de nenhum grupo" ou lista vazia) — pendência é do grupo, o lote
      só existe depois de pagar.
- [ ] Banco: `status = entregue`, `liberacao_prevista` = hora da entrega
      (perecível libera na hora).

## Passo 2 — Não perecível espera 7 dias

1. **Maria**, lente: *Anunciar* → "Mel de teste", R$ 30, **Perecível: Não**,
   De quem é: Vera. Aprovar.
2. **Pedro** compra 1, Maria confirma o pagamento, **Elias** registra a
   entrega.
3. **Glória**: *Repasses*.

Esperado:
- [ ] A venda do mel aparece **sem** botão de pagar, com o texto de
      "aguardando liberação" e a data prevista (hoje + 7 dias). O frete de
      Elias dessa venda também espera.
- [ ] Banco: `liberacao_prevista` = entrega + 7 dias.
- [ ] Para seguir o roteiro sem esperar uma semana, libere no banco:

```bash
docker exec -it database psql -U ecde_user -d ecde_db -c "
UPDATE compra SET liberacao_prevista = now() - interval '1 minute'
 WHERE id = '<uuid do pedido do mel>';"
```

- [ ] Recarregue: virou **pendência** normal, com botão de pagar.

## Passo 3 — Pagar: com o comprovante anexado o repasse já está pago (D90)

1. **Glória**, lente: pendência de *Vera* (alface) → **📋 Copiar Pix** → cole
   num bloco de notas: o copia-e-cola traz o valor exato e a chave da Vera
   (a gestora não digita nada).
2. **Glória**: **📎 Enviar comprovante e registrar pagamento** → escolhe uma
   imagem qualquer (é o "comprovante" do Pix feito por fora).
3. **Vera** (sem lente): sino → *Minhas plantas → Repasses*.
4. **Vera**: só olha o lote — não há nada a confirmar.
5. **Glória**: *Repasses*.

Esperado:
- [ ] Passo 2: mensagem "Pagamento registrado e comprovante enviado…"; a
      pendência de Vera **sumiu**; em *Lotes já pagos* apareceu o lote com a
      etiqueta verde **pago — comprovante anexado** e a miniatura do
      comprovante.
- [ ] *Por pessoa*, linha Vera: Pendente caiu a R$ 0, **Pago** = quinhão.
      (Comprovante anexado = pago, sem esperar a Vera. Não há coluna "Sem
      comprovante".)
- [ ] Passo 3: Vera recebeu **um** sino, "Repasse do grupo a caminho" (o
      comprovante junto do pagamento **não** gera um segundo aviso). Em Meus
      repasses o lote está lá, com o comprovante para abrir, a etiqueta
      **pago — comprovante anexado**, o aviso "Se o Pix chegou na sua conta,
      não precisa fazer nada" e um único botão: **✕ Não recebi / comprovante
      inválido**, com a data-limite ("até dd/mm/aaaa", 15 dias do
      comprovante — D91). **Não** existe botão de confirmar nem abre modal
      sozinho.
- [ ] Passo 4: nos dias seguintes a Vera **não** recebe lembrete pedindo
      confirmação.
- [ ] Passo 5: *Por pessoa* segue com **Pago** = quinhão. O botão *Anexar
      outro comprovante* continua disponível no lote.
- [ ] Tente pagar de novo a mesma venda: não há como — a pendência não existe
      mais (o servidor recusa duplicata; o teste automático cobre).

## Passo 4 — Comprovante errado: a Vera recusa, a Glória manda outro

Use o lote do **mel** (liberado no Passo 2).

1. **Glória**: pendência de Vera (mel) → **📎 Enviar comprovante e registrar
   pagamento** → mande uma imagem **claramente errada** (qualquer foto).
2. **Vera**: sino; Meus repasses → abre o comprovante → usa o botão de marcar
   o comprovante como **inválido**.
3. **Vera**: tenta **confirmar** o recebimento agora.
4. **Glória**: sino; *Repasses* → lote do mel → **📎 Anexar outro comprovante**
   → imagem "certa".
5. **Vera**: sino → confirma.

Esperado:
- [ ] Passo 2: mensagem "Comprovante marcado como inválido — o grupo foi
      avisado."; Glória recebe o sino **"Comprovante recusado"**.
- [ ] Passo 3: **não dá** para confirmar enquanto o único comprovante está
      recusado e nenhum novo chegou (botão desabilitado ou recusa do
      servidor). Lote sem comprovante nenhum continuaria confirmável — a
      trava é só "recusou e não veio outro".
- [ ] Passo 4: botão diz **Anexar outro comprovante** (já havia um); Vera
      recebe o sino **"Novo comprovante do repasse"**.
- [ ] Passo 5: confirmado; Glória recebe "Repasse confirmado"; o lote mostra
      os dois comprovantes, o primeiro marcado como recusado.

## Passo 5 — Pessoa sem conta: o comprovante é o registro, ninguém confirma

1. **Maria**, lente: *Grupo → Pessoas sem conta* → nome "Dona Cida", chave
   Pix (qualquer e-mail de teste) → salvar.
2. **Maria**: *Anunciar* → "Couve de teste", R$ 5, Perecível Sim, **De quem
   é: Dona Cida** → aprovar.
3. **Lia** compra 3, com **retirada no local** (para não gerar frete).
   Maria confirma o pagamento; Maria (ou Elias) registra a entrega/retirada.
4. **Glória**: *Repasses*.
5. **Glória**: paga a pendência de Dona Cida com comprovante.
6. **Valdir** e **Vera**: sinos.

Esperado:
- [ ] Passo 4: pendência *Dona Cida* com a etiqueta **sem conta**; **não**
      há pendência 🛵 entrega (retirada não tem frete). *Por pessoa*: linha
      "Dona Cida · sem conta".
- [ ] Passo 5: mensagem "Pagamento registrado e comprovante enviado — pessoa
      sem conta, sem aviso nem confirmação."; o lote ganha a etiqueta azul
      **pago — sem confirmação no app (pessoa sem conta)**.
- [ ] *Por pessoa*, Dona Cida: **Aguardando** = quinhão, para sempre; o
      título da célula explica que a prova é o comprovante.
- [ ] Passo 6: **ninguém** recebeu sino por esse lote (não há conta a avisar).
- [ ] Sem comprovante o botão não registra (o arquivo é obrigatório nesse
      caminho).

## Passo 6 — Entrega: o frete vai para quem entregou, uma vez só

1. **Glória**: pendência **🛵 entrega** de *Elias* (alface, Passo 1) →
   Copiar Pix → **📎 Enviar comprovante e registrar pagamento**.
2. **Elias** (sem lente): sino → *Minhas plantas → Repasses* → confirma.
3. **Lia** compra 1 alface com **Correios** (se o anúncio permitir) ou com
   retirada; Maria confirma o pagamento e registra a baixa.
4. **Glória**: *Repasses*.

Esperado:
- [ ] Passo 1: o lote nasce com a etiqueta 🛵 entrega; a chave Pix usada é a
      do **perfil do Elias** (não do anúncio).
- [ ] Passo 2: Elias vê o lote em Meus repasses e confirma; Glória recebe
      "Repasse confirmado".
- [ ] Passo 4: a venda de Lia gera pendência **só do produtor** — Correios e
      retirada **não** viram repasse de entrega.
- [ ] Extra (opcional): **Pedro** em Minhas compras toca **Não recebi** no
      pedido do alface. A entrega **não** se desfaz e a pendência/lote de
      repasse **continua** (o relógio já correu); o pedido ganha a etiqueta
      "não recebido" e o vendedor é chamado a conferir.

## Passo 7 — Atraso (> 30 dias): faixa vermelha, moderação e grupo suspenso

Este passo exige um quinhão liberado há mais de 30 dias sem repasse.

1. **Maria**, lente: *Anunciar* "Cenoura de teste", R$ 10, perecível, De quem
   é: Vera → aprovar. **Pedro** compra 1 e **também** deixa **um segundo
   pedido pendente** de 1 alface **sem pagar** (vai atravessar a suspensão).
2. Maria confirma o pagamento da cenoura; Elias registra a entrega.
   **Não pague o repasse.**
3. Recue a liberação no banco:

```bash
docker exec -it database psql -U ecde_user -d ecde_db -c "
UPDATE compra SET liberacao_prevista = now() - interval '45 days'
 WHERE id = '<uuid do pedido da cenoura>';"
```

4. **Glória**: *Repasses*. **A sua conta**: */moderacao* → aba **Repasses**.
5. **Pedro** (sem lente): recarrega a feirinha e a vitrine `/g/<slug>`.
6. **Gustavo**, lente: *Anunciar* qualquer coisa. **Maria**: tenta aprovar
   algo na fila.
7. **Maria**: *Vendas feitas* → o pedido pendente do alface → *Confirmar
   pagamento recebido*.
8. **Glória**: paga a pendência da cenoura (Vera).
9. **Pedro**: feirinha de novo. **Gustavo**: anuncia de novo.

Esperado:
- [ ] Passo 4, Glória: faixa vermelha **"Repasse atrasado há 45 dias — o
      grupo precisa pagar"**, com o **total atrasado** (só a parcela vencida:
      a cenoura) e o **total devido** (tudo que se deve a quem está em
      atraso — inclui o frete de Elias dessa venda, se ainda pendente).
      *Por pessoa*, Vera: etiqueta vermelha **45 dias**.
- [ ] Passo 4, moderação: a aba diz **Repasses (1)** e lista a Associação com
      valor, favorecidos e dias — essa lista é calculada na hora, não depende
      do relógio.
- [ ] Passo 5: **nenhum** anúncio da Associação na feirinha nem na vitrine.
- [ ] Passo 6: anunciar e aprovar **recusados** com a mensagem que diz quanto,
      a quem e "os anúncios do grupo ficam suspensos".
- [ ] Passo 7: **passa** — pedido já feito não é tocado.
- [ ] Passo 8: a faixa **some na hora**; moderação volta a **Repasses (0)**;
      *Por pessoa*, Vera: Aguardando = quinhão (ainda não confirmado — pagar
      destrava, confirmar é outro passo).
- [ ] Passo 9: anúncios de volta; anunciar passa.
- [ ] **Sino/push do atraso** ("Repasse atrasado — o grupo precisa pagar" para
      Glória/Maria e "Grupo com repasse atrasado" para a moderação) só sai no
      relógio das **9h** do dia seguinte, uma vez a cada 6 dias por grupo. Se
      quiser ver, deixe o atraso no banco até depois das 9h de amanhã e
      confira os sinos; senão confie no teste automático (caso "alerta").

---

## Limpeza

Confirme (Vera/Elias) ou deixe os lotes de teste; cancele pedidos pendentes
que sobraram (*Vendas feitas*) e desative os anúncios "… de teste" (Editar →
desativar). Se deixou algum `liberacao_prevista` recuado sem pagar, **pague
ou desfaça** — senão a Associação amanhece suspensa e o alerta vai para a
moderação às 9h.

## Achados

(Anote aqui: data, passo, o que viu, o que esperava.)

| Data | Passo | Visto | Esperado | Situação |
|---|---|---|---|---|
| | | | | |
