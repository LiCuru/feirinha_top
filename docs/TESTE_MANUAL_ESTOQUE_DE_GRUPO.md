# Teste manual — controle de estoque em anúncio de grupo

Escrito 2026-09-16. Roteiro para conferir, no app do dev, que o estoque de um
anúncio **com a marca do grupo** se comporta como o desenho manda. A parte
automática já existe: `API/tests/services/estoqueGrupo.test.ts` (6 casos, os
mesmos seis passos abaixo). Este roteiro é a camada humana: o que só o olho
pega (texto, botão desabilitado, número na vitrine, fila de aprovação).

Tempo estimado: 40–60 min com o elenco já semeado.

---

## Como o estoque funciona (para saber o que esperar)

Não existe um "contador". Cada unidade à venda é **uma linha** na tabela
`produto_unidade`, com um status:

| Status | Significa | Como entra / sai |
|---|---|---|
| `disponivel` | na prateleira, aparece na vitrine | nasce no cadastro ou no ajuste de estoque; some no ajuste para baixo |
| `reservado` | presa a um pedido pendente (Pix ainda não confirmado) | comprador fecha o pedido → reservada; cancelamento ou reserva vencida → volta a `disponivel` |
| `vendido` | pedido pago | vendedor confirma o pagamento |
| `devolvido` | pedido reembolsado — **terminal**, não volta à prateleira | vendedor reembolsa |

A vitrine mostra só as `disponivel`. O que é **específico de grupo**:

1. Só quem tem `produtos / gerenciar` (ou quem criou o grupo, ou `perfil /
   gerenciar`) mexe no estoque — não importa quem cadastrou o anúncio.
2. Anúncio de grupo só vende com o endosso do grupo em pé (`aprovado_em`).
3. **Toda edição**, inclusive só o estoque, derruba o endosso: o anúncio volta
   para "Aguardando aprovação" e sai da vitrine até alguém com `aprovar`
   aprovar de novo.
4. Repasse atrasado (> 30 dias) trava **anunciar de novo**, mas o que já está
   no ar continua vendendo e ajustável. Isso é o comportamento atual — o passo
   6 é para você decidir se é o desejado.

---

## 0. Preparação

```bash
cd API
npx ts-node scripts/seed-marketplace.ts --env docker      # se o banco dev estiver vazio
npx ts-node scripts/seed-acessos-teste.ts --env docker    # elenco da Associação (RELATORIO_ACESSOS_GRUPO.md)
```

Dev com **Pix manual** (`PAGAMENTO_MANUAL=true`): o comprador "paga por fora"
e o vendedor clica *Confirmar pagamento recebido* em **Vendas feitas**.
Senha de todo mundo: `Senha123!`.

⚠ A Associação só aparece na feirinha **seg–sex** (janela de pedidos). Fora
disso, ajuste em *Grupo → Horários* antes de começar.

### Elenco

| Papel neste roteiro | Pessoa | E-mail | Permissão na Associação |
|---|---|---|---|
| Criadora do grupo (aprova) | Maria Vendedora | `maria.seller@example.com` | criadora — passa em tudo |
| Gestora de anúncios (ajusta estoque, cancela, reembolsa) | Gustavo Produtos | `teste.produtos.ger@acessos.example.com` | `produtos / gerenciar` |
| Aprovadora | Aparecida Produtos | `teste.produtos.aprovar@acessos.example.com` | `produtos / aprovar` |
| Só olha | Vitória Produtos | `teste.produtos.ver@acessos.example.com` | `produtos / visualizar` |
| Sem grupo | Estevão Estranho | `teste.estranho@acessos.example.com` | nenhuma |
| Compradora 1 | Pedro Comprador | `pedro.buyer@example.com` | — |
| Compradora 2 | Lia Compradora | `lia.buyer@example.com` | — |

Duas janelas de navegador (ou uma normal + uma anônima) ajudam: uma com a
lente do grupo, outra com o comprador.

### Como ligar a lente do grupo

Toque no **avatar no canto superior** → escolha *Associação Feirinha da
Esquina*. O avatar muda e o título passa a dizer "Atuando como Associação…".
O Mercado passa a abrir em **Nossos Anúncios**; a feirinha para comprar fica
em *Comprar como eu* (sai da lente).

### Como olhar o estoque real no banco (opcional, mas é a prova)

```bash
docker exec -it database psql -U ecde_user -d ecde_db -c "
SELECT pu.status, count(*)
  FROM produto_unidade pu
  JOIN produto_unidade_tipo t ON t.id = pu.produto_unidade_tipo_id
  JOIN produto_venda p ON p.id = t.produto_id
  JOIN produto_titulo ti ON ti.produto_id = p.id
 WHERE ti.titulo ILIKE 'Farinha de teste%'
 GROUP BY pu.status;"
```

(Usuário e banco vêm do `DATABASE_URL` do `.env.docker`. Para um anúncio
específico, troque o filtro por `WHERE p.id = '<uuid do anúncio>'`.)

---

## Passo 1 — Co-membro ajusta o estoque de anúncio que não é dele; o anúncio volta à fila

1. **Maria**, com a lente: Mercado → *Anunciar* → título "Farinha de teste",
   1 variante (unidade, R$ 10), **Estoque 5**. Salvar.
2. Ainda como Maria: em *Aguardando aprovação* → **Aprovar**.
3. **Pedro** (sem lente): na feirinha o card mostra **5 disponíveis**.
4. **Gustavo**, com a lente: *Nossos Anúncios* → o card diz "5 em estoque" →
   **Editar** → campo **Estoque** → 8 → salvar.

Esperado:
- [ ] Salvou sem erro (Gustavo não cadastrou o anúncio; o grant basta).
- [ ] O anúncio **sumiu** de Nossos Anúncios e apareceu em *Aguardando aprovação*.
- [ ] **Pedro** recarrega a feirinha: o anúncio **não aparece** (endosso derrubado).
- [ ] *Histórico* do anúncio tem a linha "enviado para aprovação" com o nome de Gustavo.
- [ ] Banco: `disponivel = 8`.
- [ ] Aparecida (ou Maria) aprova de novo → Pedro vê **8 disponíveis**.

Observação a anotar: reduzir o estoque (8 → 2) **não deixa rastro no
histórico** (só reposição vira "Estoque adicionado", e mesmo assim só se
passou mais de 1 minuto do cadastro). Se isso incomodar, é uma pendência de
auditoria, não um bug de estoque.

## Passo 2 — Quem só olha (e quem está fora) não mexe

1. **Vitória**, com a lente: *Nossos Anúncios* → abre "Farinha de teste".
2. **Estevão** (sem grupo): tenta abrir o anúncio por link direto e editar.

Esperado:
- [ ] Vitória vê o anúncio e o "8 em estoque", mas **não tem** botão Editar
      (ou, se tiver, o salvar dá "Você não tem permissão para gerenciar os
      anúncios deste grupo").
- [ ] Estevão: 403 / "não tem permissão".
- [ ] O anúncio **continua aprovado** (tentativa recusada não derruba o endosso).
- [ ] Banco: `disponivel = 8`, nada mudou.

## Passo 3 — Ajuste absoluto com pedido pendente: reservadas ficam intactas

1. **Pedro**: coloca **3** no carrinho → *Confirmar e gerar Pix*. **Não pague.**
2. Banco: `disponivel = 5`, `reservado = 3`. Feirinha mostra **5 disponíveis**.
3. **Gustavo**, lente: Editar → Estoque **2** → salvar. Aparecida aprova.
4. Banco: `disponivel = 2`, `reservado = 3` (as 3 de Pedro continuam presas).
5. **Gustavo**: Editar → Estoque **0** → salvar. Aparecida aprova.
6. **Lia**: tenta comprar 1.
7. **Gustavo**: Editar → Estoque **10** → salvar. Aparecida aprova.

Esperado:
- [ ] Passo 4: o pedido de Pedro continua **pendente** em *Vendas feitas*
      (zerar a prateleira não cancela pedido).
- [ ] Passo 6: card de Lia diz **esgotado**, stepper desabilitado; se ela
      forçar, "Quantidade indisponível em estoque". Banco: `reservado` segue 3.
- [ ] Passo 7: banco `disponivel = 10`, `reservado = 3`; feirinha mostra 10.
- [ ] Em nenhum momento o número ficou negativo.

## Passo 4 — Pendente de aprovação não vende, mesmo com estoque

1. **Gustavo**, lente: *Anunciar* → "Bolo de teste", Estoque 5. **Não aprovar.**
2. **Pedro**: procura "Bolo de teste" na feirinha.
3. Se Pedro tiver o link direto do anúncio (ou já o tinha no carrinho de uma
   sessão anterior), tenta fechar o pedido.
4. Aparecida aprova. Pedro compra 1 (não paga).
5. **Gustavo** muda só o **título** para "Bolo de teste torrado". Salva.
6. **Lia** tenta comprar 1.

Esperado:
- [ ] Passo 2: não aparece na feirinha.
- [ ] Passo 3: "Este anúncio aguarda a aprovação do grupo e não está à venda
      no momento". Banco: `disponivel = 5`, `reservado = 0` (a recusa vem
      antes da reserva — nada fica preso).
- [ ] Passo 4: `disponivel = 4`, `reservado = 1`.
- [ ] Passo 5: anúncio volta para *Aguardando aprovação*; some da feirinha.
- [ ] Passo 6: Lia recebe a mesma mensagem de "aguarda a aprovação"; banco
      **não mudou** (4 / 1).
- [ ] Aprovar de novo → Lia compra → 3 / 2.

## Passo 5 — Cancelar devolve; pagar vende; reembolsar NÃO devolve à prateleira

Use "Farinha de teste" (10 disponíveis, 3 reservadas de Pedro).

1. **Gustavo**, lente: *Vendas feitas* → pedido de Pedro (3 un.) → **Cancelar**
   → motivo *Sem estoque*.
2. Banco: `disponivel = 13`, `reservado = 0`. Feirinha: 13.
3. **Pedro** compra **2** de novo. Banco: 11 / 2.
4. **Gustavo**: *Vendas feitas* → **Confirmar pagamento recebido**.
5. Banco: `disponivel = 11`, `vendido = 2`. Feirinha: 11.
6. **Gustavo** tenta **Cancelar** esse pedido pago.
7. **Gustavo**: **Reembolsar** → anexa uma imagem qualquer como comprovante da
   transferência → confirmar.

Esperado:
- [ ] Passo 1: o *Histórico do pedido* mostra "cancelar" com o nome de
      Gustavo (não o de Maria, que é a vendedora de registro).
- [ ] Passo 6: botão ausente ou "Pedido não pode mais ser cancelado".
- [ ] Passo 7: o modal avisa "Reembolsar é irreversível (estoque vira
      devolvido, comprador avisado)". Sem comprovante, **não reembolsa**.
- [ ] Depois: banco `disponivel = 11`, `vendido = 0`, `devolvido = 2`.
      Feirinha **continua 11** — as 2 não voltam sozinhas. Se o produto
      voltou fisicamente, a gestora repõe pelo Editar → Estoque.
- [ ] Pedro recebeu o sino "pedido reembolsado".

## Passo 6 — Repasse atrasado: trava anunciar, não o que já está no ar

Este passo exige um quinhão liberado há mais de 30 dias sem repasse. Duas
formas de chegar lá:

- **Rápida (banco):** pegue um pedido do grupo já pago e entregue e recue o
  campo `liberacao_prevista` da tabela `compra` em 45 dias. Confira em *Grupo → Repasses* que aparece o alerta
  "atrasado há N dias".
- **Ou pule** e confie no teste automatizado (caso 6), que simula o atraso.

Com o grupo em atraso:

1. **Gustavo**, lente: *Anunciar* um anúncio novo.
2. **Pedro**: compra 1 de "Farinha de teste".
3. **Gustavo**: Editar "Farinha de teste" → Estoque 20 → salvar. Aparecida aprova.
4. **Lia**: compra 1.

Esperado (comportamento **atual**, para você julgar):
- [ ] Passo 1: bloqueado — "atrasado há N dias: R$ X para Y pessoas do grupo".
- [ ] Passo 2: compra **passa**. Banco: reservado +1.
- [ ] Passo 3: ajuste **passa**; re-aprovação **passa** (a trava não está no aprovar).
- [ ] Passo 4: compra **passa**.

Pergunta a decidir depois do teste: com repasse atrasado, o grupo deve
continuar vendendo o que já está no ar? Hoje a regra (D-2026-09-07) é
"não anuncia até pagar"; ela não alcança checkout, ajuste nem re-aprovação.
Se a resposta for "não deve vender", a mudança é uma linha no checkout e
outra no `aprovar`, e o caso 6 do teste automatizado passa a esperar erro.

---

## Limpeza

Cancele os pedidos pendentes que sobraram (Gustavo, *Vendas feitas*) e
desative os anúncios de teste (Editar → desativar) para não poluir a
feirinha do elenco.

## Achados

(Anote aqui: data, passo, o que viu, o que esperava.)

| Data | Passo | Visto | Esperado | Situação |
|---|---|---|---|---|
| | | | | |
