# Frete e postagem — como o cálculo e o fluxo de envio funcionam

> Revisado em 2026-11-30 (D114): o Delivery pode cobrar por km de rota, e
> o pedido de Delivery pode ser levado por motoboy chamado pelo WhatsApp
> (§8). O Uber Direct, que entrou em 29/11 (D113), foi retirado no dia
> seguinte, antes de ser usado. Na tela o método `local` se chama
> "Delivery".

> Revisado em 2026-11-29 (D111): entrou a integração com o Melhor Envio,
> opcional e por vendedor. Quem conecta a própria conta tem cotação real e
> etiqueta comprada pelo pedido (§7). Para quem não conecta, tudo abaixo
> continua valendo como está. A decisão "sem agregadores" do §6 foi
> revista pela operadora nesse dia.

> Revisado em 2026-09-11: a baixa nos Correios agora exige rastreio + valor pago + recibo (não é mais opcional; `frete_custo_real` e `frete_comprovante_imagem_id` existem e alimentam o card de Frete do Gastos); Correios só para vendedor que emite nota; a nota fiscal trava o clique de entregue/postado quando é obrigatória; na UI o método `local` aparece como "Entrega".

> Última revisão: 2026-08-02. Código de referência:
> `API/src/services/marketplace/freteService.ts` (orquestração),
> `correiosFreteService.ts` (cotação Correios), `correiosTabelaPac.ts`
> (tabela de preços), `compraService.ts` (split e workflow),
> `API/scripts/calibrar-frete-correios.ts` (calibração).

> **Revisado em 2026-12-05 (D117): o despacho passou a existir só pelo
> Melhor Envio.** Saíram a estimativa por tabela dos Correios, a cotação pelo
> contrato dos Correios, o script de calibração e as variáveis `CORREIOS_*` e
> `FRETE_CORREIOS_MARGEM_PCT`. O que vale hoje para o despacho está na
> **seção 7**. As seções 2 (cotação Correios), 4 (postagem no balcão) e 5 (era
> do contrato) descrevem o caminho antigo e ficam como histórico: a postagem
> digitada da seção 4 ainda roda, mas só para pedido feito antes desta data
> (cotado pela estimativa) e para compra em nome de grupo.
>
> Em uma frase: sem a conta do Melhor Envio de quem vende conectada não há
> opção de despacho no carrinho; sem etiqueta gerada não há baixa do
> despacho.

## 1. Os três métodos de entrega

Cada pedido tem no máximo um `frete_metodo`:

| Método | O que é | Frete | Quem configura |
|---|---|---|---|
| `local` | Entrega feita pelo vendedor/grupo (na UI: "Entrega" / "Entrega na cidade") | Taxa fixa (`entrega_local_valor`; 0 = grátis, NULL = não oferece) mais, opcionalmente, R$ por km de rota (`entrega_local_km_valor`; ver §8) | Vendedor ou grupo + lista de cidades atendidas (`entrega_local_cidade`) |
| `correios` | Despacho postal (PAC) | Calculado por peso × distância (ver §2) | Opt-in `envio_correios` no perfil/grupo **e** `enviavel_correios` no anúncio |
| `retirada` | Comprador busca no local | Sem frete (valor 0) | Opt-in `retirada_local` |

Regras estruturais:

- **Perecíveis não viajam pelos Correios** — `enviavel_correios` nasce
  `false` e é opt-in por anúncio (proibição da transportadora, não escolha
  nossa). Como o produto real da feirinha é majoritariamente perecível, o
  Correios é deliberadamente uma **cauda pequena** do sistema: sementes,
  conservas, café, artesanato.
- **Peso é obrigatório em anúncio enviável.** A cotação é por peso; sem
  declaração o cálculo cairia no default de 500 g e a diferença sairia do
  bolso de quem posta. Criação e edição validam o estado final
  (`produtoVendaService`); o formulário barra antes de enviar.
- Config resolve **grupo primeiro, usuário como fallback**
  (`freteService.configDoVendedor`).
- **Despacho pede o cadastro fiscal respondido** (D112, 2026-11-29; antes
  era "só para quem emite nota"). Quem vende só com CPF
  (`nao_contribuinte`) liga o opt-in e vê um aviso: o pacote vai com
  declaração de conteúdo, por conta dela. O risco de retenção do pacote
  continua existindo (ver `NOTA_FISCAL.md`). **Desde a D158 (2026-12-20)**
  ligar o opt-in continua liberado, mas a etiqueta de cada pedido só é
  gerada com a chave da nota fiscal anexada; a tela avisa disso no lugar
  do aviso da declaração.

## 2. Cotação Correios — a arquitetura em camadas

> **Histórico (D117, 2026-12-05).** Este caminho foi removido; ver o aviso no topo e a seção 7.

`CorreiosFreteService.cotar()` nunca lança erro (cotação não pode derrubar
o checkout) e resolve nesta ordem:

```
cotar(origem, destino, peso, dims)
  ├── com CORREIOS_USUARIO + CORREIOS_CODIGO_ACESSO + CORREIOS_CONTRATO:
  │     cotarCws()  → API oficial (CWS), preço de CONTRATO, zona real
  │     (em erro de rede: cai para a estimativa — nunca falha)
  ├── sem credenciais (estado atual):
  │     estimar()   → tabela local, aproxima o preço de BALCÃO
  └── aplicarMargem() → FRETE_CORREIOS_MARGEM_PCT (default 0), teto em reais
```

### 2.1 A estimativa local (caminho ativo hoje)

Aritmética pura sobre a `TABELA_PAC` (`correiosTabelaPac.ts`) — **nenhum
dado sai do servidor**: sem API externa, sem agregador, sem scraping. É a
opção de privacidade tanto quanto a de custo.

**Passo 1 — faixa de distância** (`faixaDistancia`): aproximação do
zoneamento tarifário real (cujo mapa CEP→zona os Correios só distribuem a
clientes de contrato) por estado (`utils/cepUf.ts`: CEP → UF pelas faixas
oficiais + fronteiras entre estados). Desde 2026-10-26 — a regra antiga por
prefixo de CEP punha Guarujá → Londrina e São Paulo → Campinas como
"nacional" (R$ 43) e a mesma cidade como "regional":

| Comparação origem × destino | Faixa |
|---|---|
| 2 primeiros dígitos iguais (mesma cidade/região postal) | `local` |
| mesmo estado | `estadual` |
| estado vizinho (fronteira) | `regional` |
| resto | `nacional` |

Preço cresce nessa ordem: local < estadual < regional < nacional.

**Passo 2 — peso do pacote** (`freteService`): Σ (peso_gramas × quantidade)
dos itens enviáveis; dimensões = máximo por eixo (aproximação de caixa),
respeitando os mínimos de embalagem (16×11×2 cm, `DIM_MINIMA`).

**Passo 3 — lookup**: primeiro degrau de peso que o pacote cabe
(300 g / 500 g / 1 kg / 2 kg / 5 kg / 10 kg) × faixa. Acima de 10 kg:
último degrau + `adicionalPorKg` por kg (ou fração) excedente.

**Passo 4 — arredondamento**: `Math.ceil` em reais inteiros, **sempre para
cima**. Regra de ouro de todo o domínio: *errar para baixo tira dinheiro de
quem posta; errar para cima custa centavos ao comprador*. Toda
aproximação do sistema (degraus grossos, faixas grossas, semente
conservadora) erra na mesma direção.

### 2.2 A tabela e sua manutenção (`npm run calibrar:frete`)

A `TABELA_PAC` espelha a forma da tabela oficial de balcão. Os valores
atuais (2026-10-26) são uma **aproximação** do PAC balcão da vigência 2026
(reajuste IPCA 4,2643% em 12/04/2026): 300 g por R$ 13 na cidade, R$ 17 no
estado, R$ 21 no estado vizinho, R$ 26 no resto; 10 kg de R$ 47 a R$ 102.
Ainda não calibrados contra a calculadora oficial — a semente anterior
(R$ 43 para 300 g) estava irreal.

A calibração é **manual por decisão** (nada de scraping — a calculadora
pública é consultada por um humano, meia dúzia de vezes por ano):

```bash
# 1. Imprime o roteiro (quais pares de CEP e pesos cotar):
npm run calibrar:frete -- --roteiro --origem 86000-000
# 2. Você roda as consultas no navegador (correios.com.br → Preços e Prazos)
# 3. Digita os valores; Enter em branco mantém o atual:
npm run calibrar:frete -- --origem 86000-000 --vigencia 2026-04-12
# 4. npm run build && commit   (a tabela é código versionado)
```

Proteções da rotina: valores para cima em reais inteiros; monotonicidade
(degrau nunca mais barato que o anterior); adicional/kg derivado dos dois
últimos degraus; aviso se o CEP de destino cair em outra faixa;
`--faixa nacional` calibra uma faixa só. **Quando rodar:** a cada reajuste
anual (abril) ou quando um comprovante real de balcão discordar da
estimativa.

Importante: a tabela é **global** — `--origem` é só o ponto de amostragem,
não um escopo. Um vendedor em outra região usa os mesmos valores com as
faixas recalculadas do CEP dele. Enquanto os vendedores se concentram numa
região (o piloto), amostrar de lá É calibrar para quem posta. Se surgir um
segundo polo distante: amostrar de lá também e manter o maior valor por
célula (flag `--conservador`, ainda não construída — sob demanda).

### 2.3 A margem de segurança (`FRETE_CORREIOS_MARGEM_PCT`)

Env var, default 0 (comportamento inalterado). Ex.: `10` = +10% sobre a
cotação, teto em reais inteiros. Uso: quando um comprovante real mostrar a
estimativa curta (ajuste por config, sem deploy) e, na era do contrato,
para cobrir diferenças de repesagem. O valor cobrado = o valor cotado
mostrado no checkout — a margem entra ANTES de exibir, nunca depois
(cobrar acima do exibido seria dark pattern e problema de CDC).

## 3. Para onde vai o dinheiro do frete

O frete soma no total do Pix mas fica **fora da base de comissão**
(`compraService.dividirPagamento`):

- Venda **grupo-branded** → frete vai ao **grupo**; senão ao **produtor**
  (`freteDoGrupo = Boolean(grupoId)`).
- `local` → é o **repasse** de quem entrega (aparece em Entregas →
  Histórico como "a receber" por entregador).
- `correios` → é o **dinheiro da postagem**: quem posta paga o balcão com
  ele. Na venda pessoal não é repasse de ninguém — o histórico soma separado
  ("pagos nos Correios"). Na venda de **grupo** (2026-10-12) a baixa pergunta
  **quem pagou a postagem**: "do meu bolso" (`frete_custo_pago_por =
  'membro'`) vira pendência de **reembolso** em Repasses do grupo — papel
  `entrega`, valor = `frete_custo_real`, favorecido = quem deu a baixa —;
  "dinheiro do grupo" (`'grupo'`) não gera nada. O histórico mostra a
  resposta numa tag e filtra por ela.
- `retirada` → sem frete.

**Invariante central do domínio** (aparece três vezes nesta arquitetura):
*a cotação deve vir do mesmo canal que recebe o pagamento.*

| Quem paga os Correios | Cotação correta |
|---|---|
| Vendedor no balcão (hoje) | Tabela balcão (estimativa) |
| Plataforma via fatura (era do contrato) | API CWS (preço de contrato) |
| Etiqueta comprada num agregador | API do agregador |

Misturar colunas vaza dinheiro: cotar preço de contrato e mandar o
vendedor ao balcão = prejuízo sistemático de quem posta (por isso NÃO
usamos Melhor Envio para cotar — o preço deles só vale se a etiqueta for
comprada neles). Desde 2026-11-29 (§7) a terceira linha existe: com a
conta do Melhor Envio conectada, a cotação e a etiqueta saem do mesmo
lugar, então a regra continua respeitada.

## 4. O fluxo de postagem (hoje, sem contrato)

> **Histórico (D117, 2026-12-05).** Este caminho foi removido; ver o aviso no topo e a seção 7.

Workflow de todo pedido: `pendente → pago → separado → conferido →
entregue`, com auditoria append-only (`compra_status_evento`) e permissões
por método (`entrega_local/correios/retirada × entregar/gerenciar`).

Para `correios`, **"entregar" significa POSTADO**:

1. Comprador paga o Pix (produtos + frete estimado).
2. Vendedor separa e confere o pedido (aba Vendas feitas ou Entregas).
3. Vendedor **escreve o endereço à mão** no pacote + preenche a declaração
   de conteúdo na agência (obrigatória para envio como CPF). Não precisa
   de impressora, conta em serviço nenhum, nem cadastro extra.
4. Paga o PAC **no balcão, com o dinheiro do frete** que veio no Pix.
   A folga do arredondamento fica com ele; a falta (rara, por construção)
   também — por isso toda aproximação erra para cima.
5. Dá baixa na entrega. No método correios a baixa **só fecha com três
   coisas** (validadas ANTES da transição de status): o código de rastreio
   (`AA123456789BR`; A–Z/0–9, ≤30, uppercase — `frete_rastreio`), o **valor
   pago no balcão** (`frete_custo_real`, que alimenta o card de Frete do
   Gastos), numa venda de grupo **quem pagou** (`frete_custo_pago_por`,
   bolso do membro × caixa do grupo) e o **recibo da postagem** anexado ao pedido
   (`POST /auth/compras/:id/frete-comprovante/arquivo`, imagem privada,
   também anexável depois pelo Histórico de entregas). Se a nota fiscal for
   obrigatória para aquela venda (Correios sempre exige de quem emite; ver
   `NOTA_FISCAL.md`), ela também precisa estar anexada antes deste clique.
6. O código aparece para o comprador em Minhas compras ("📮 Rastreio") — a
   resposta de "cadê meu pedido?" sem perguntar ao vendedor — e no
   Histórico de entregas. Comprador consulta o rastreio direto no site dos
   Correios, se quiser (escolha dele; nenhum dado nosso vai junto).
7. A baixa estampa `liberacao_prevista` (CDC art. 49): pedido só de
   perecíveis libera o repasse imediato; qualquer item não perecível →
   entrega + 7 dias corridos (janela de arrependimento conta do
   recebimento).

Superfícies de UI (aba Entregas, `Mercado.vue`): fila de pendentes
(endereço oculto quando retirada), histórico com filtros
(período/método/entregador), contador com totais — "a repassar" (local) e
"em Correios" (postagem) em vermelho (dinheiro que sai).

## 5. A era do contrato (desenhada, NÃO construída)

> **Histórico (D117, 2026-12-05).** Este caminho foi removido; ver o aviso no topo e a seção 7.

Formalização com CNPJ está no gate pré-lançamento (imposto é o motivo
principal; o contrato dos Correios vem de carona — é só PJ). O código já
está preparado; a migração é pequena e tem gatilhos claros:

| Gatilho | Ação |
|---|---|
| Contrato assinado | 3 env vars (`CORREIOS_*`) → `cotarCws` vivo: cotação exata por pedido, preço de contrato, zona real |
| Idem | **Mudança obrigatória no split**: `correios` → plataforma (conta frete), não mais ao vendedor — o dinheiro segue a fatura. `local` → grupo continua |
| Idem | Pré-postagem no passo conferir (API): etiqueta + rastreio automáticos ANTES de sair de casa; fatura mensal paga da conta frete (fluxo pós-pago — o dinheiro chega antes da conta, sem carteira pré-paga) |
| Idem | Recalibração automatizada da tabela via a própria API (uso legítimo de cliente) — a rotina manual se aposenta; a tabela vira fallback de indisponibilidade |
| Primeira fatura | Superávit mensal = cobrado − faturado (afina a margem); divergências de peso atribuídas por vendedor via rastreio → escada notificar → cotar um degrau acima → revogar `envio_correios` (nunca bloquear a conta) |
| Volume real | Impressora na estação de embalagem; perguntar na agência se imprimem etiqueta do QR (pode dissolver a barreira da impressora) |

Até um gatilho disparar, **nada disso se constrói**. Se nenhum disparar, o
fluxo caneta-e-balcão era a versão final — e estava certa.

## 6. Decisões deliberadas (e porquês)

- **Sem scraping da calculadora** — consultas manuais de navegador são uso
  normal do site; automação em massa é exposição legal e fragilidade por
  nada (a tabela muda uma vez por ano).
- **Melhor Envio só para quem conecta a conta** (revisto em 2026-11-29,
  D111; antes era "sem agregadores"). Os motivos antigos continuam
  verdadeiros para quem não conecta: o preço do agregador só vale se a
  etiqueta for comprada nele (§3), e etiqueta pede impressora, carteira
  pré-paga e conta. Por isso a integração é opcional, por vendedor, e o
  fluxo de caneta e balcão não mudou.
- **Privacidade por arquitetura, com uma exceção declarada** — sem conta
  conectada, a cotação não manda nada para terceiros e o endereço do
  comprador só existe no pacote físico. Com a conta do Melhor Envio
  conectada (§7), os CEPs e o peso vão para lá na cotação, e nome, CPF,
  telefone e endereço de quem vende e de quem comprou vão na compra da
  etiqueta. Isso cria um compartilhamento de dados que a Política de
  Privacidade precisa declarar antes de a integração ser ligada num
  servidor de verdade. CEPs/endereços no nosso banco continuam no
  mapeamento como controlador.
- **Estimativa nunca some** — mesmo na era do contrato ela fica como
  fallback (`cotação nunca derruba o checkout`).
- **Rastreio, valor pago e recibo obrigatórios na baixa dos Correios**
  (decisão de 2026-08-17, revertendo o "rastreio opcional" original): sem os
  três o Histórico ficaria com uma postagem sem rastro nem prova do que saiu
  do caixa. O recibo pode ser (re)anexado depois pelo Histórico de entregas.
- **`frete_custo_real` construído** — o valor pago no balcão é registrado na
  baixa e aparece no card de Frete do Gastos (fora dos totais de produção);
  serve de insumo para a calibração da tabela.

## 7. Melhor Envio: cotação real e etiqueta pelo pedido (2026-11-29, D111)

Código: `API/src/services/marketplace/melhorEnvioService.ts` (cliente da
API deles), `compraService.ts` (etiqueta do pedido),
`melhorEnvio.controllers.ts`, e no site `MelhorEnvioConta.vue`,
`EtiquetaFrete.vue` e `MelhorEnvioRetorno.vue`. Migração:
`API/banco_de_dados/migracao_2026-11-29_melhor_envio.sql`.

### O que é

O Melhor Envio é um agregador: uma conta só dá acesso a várias
transportadoras (Correios, Jadlog, Loggi e outras). Quem vende conecta a
**própria** conta. A partir daí:

1. O frete do despacho é cotado na conta dela, com o preço que ela
   realmente paga. A compradora vê a transportadora e o prazo, e se o
   serviço busca o pacote no endereço de quem vende ("com coleta").
2. A compradora paga produto + frete no Pix para quem vende, como sempre.
3. Na fila de Entregas, quem despacha toca em **Gerar etiqueta**. O valor
   sai do saldo da carteira do Melhor Envio conectada.
4. Abre a etiqueta no Melhor Envio, imprime e cola no pacote. Se o
   serviço tem coleta, a transportadora busca; se não, leva a um ponto de
   postagem.
5. Dá a baixa. Com etiqueta, a baixa **não pede** rastreio, valor nem
   recibo: o rastreio e o valor vêm da etiqueta.

O dinheiro do frete nunca passa pela plataforma: sai da compradora para
quem vende (Pix) e de quem vende para o Melhor Envio (carteira dela).

### É o único caminho do despacho (D117, 2026-12-05)

- **No carrinho:** a opção de despacho só aparece quando quem vende ligou o
  despacho, a conta do Melhor Envio dele (ou do grupo) está conectada e o
  Melhor Envio devolveu um serviço para o trecho. Sem conta, sem serviço ou
  com a API deles fora do ar, a opção não aparece; os outros métodos seguem
  e o checkout não cai. Não há preço estimado.
- **Nas Configurações:** a chave "Despacho por transportadora" só liga com a
  conta conectada (`MelhorEnvioService.exigirConectada`). Desconectar a
  conta desliga a chave. Marcar um anúncio como enviável só liga a chave
  sozinho se a conta já estiver conectada.
- **Na vitrine e no catálogo federado:** o selo de despacho só aparece para
  quem tem a chave ligada E a conta conectada naquele momento
  (`fetchEntregaConfigs`).
- **Na baixa:** sem etiqueta gerada, o despacho não é registrado ("Gere a
  etiqueta pelo Melhor Envio…"). Exceção, para nenhum pedido ficar preso:
  `CompraService.postagemDeBalcaoPermitida`, verdadeiro para pedido sem
  serviço do Melhor Envio gravado (feito antes da D117) e para compra em
  nome de grupo, que a etiqueta ainda não suporta. O pedido leva isso em
  `frete.balcao`, e a tela só mostra o formulário de rastreio, valor e
  recibo nesses casos.
- **Servidor sem as cinco variáveis:** não existe despacho na feirinha.

### O método continua `correios`

Não existe um quarto método de entrega. `frete_metodo = 'correios'` passa
a significar "despacho por transportadora"; permissões, baixa, histórico
e a exigência do cadastro fiscal respondido para ligar o despacho são os
mesmos. O que
muda é de onde vem o preço e se existe etiqueta.

### Ligar num servidor

Cinco variáveis de ambiente (`API/exemplo.env.docker`, seção 13). Sem
elas a integração não existe: nenhuma tela a mostra e nenhuma chamada
sai. Passos:

1. Criar o aplicativo no painel do Melhor Envio (Integrações > Área
   Dev.). Sandbox e produção são aplicativos separados, em sites
   separados.
2. Cadastrar a URL de retorno `https://<domínio>/melhor-envio/retorno`.
3. Preencher `MELHOR_ENVIO_CLIENT_ID`, `_CLIENT_SECRET`, `_REDIRECT_URI`,
   `_USER_AGENT` e `_TOKEN_KEY` (`openssl rand -hex 32`); em teste,
   `MELHOR_ENVIO_SANDBOX=true`.
4. Recriar o container da API (restart não relê o env).

### Conexão da conta (OAuth)

Em Configurações (da pessoa ou do grupo), com "Despacho pelos correios"
ligado, aparece "Etiqueta pelo Melhor Envio". O botão leva ao site do
Melhor Envio, a pessoa autoriza, e volta para `/melhor-envio/retorno`.

- A conta de um **grupo** só é conectada por quem gerencia o grupo; a
  permissão é conferida na ida e de novo na volta.
- O `state` do OAuth é assinado, vale 15 minutos e só serve para quem
  começou a conexão.
- Os tokens ficam na tabela `melhor_envio_conta`, **cifrados**
  (AES-256-GCM) com `MELHOR_ENVIO_TOKEN_KEY`, que só existe no ambiente
  da API. Um dump do banco não dá acesso à conta de ninguém. Perder ou
  trocar a chave desconecta todas as contas (basta conectar de novo).
- O token de acesso é renovado sozinho. Se a pessoa ficar 45 dias sem
  nenhum uso, a autorização vence e ela conecta de novo.
- Os escopos pedidos são só os do fluxo: cotar, carrinho, pagar, gerar,
  imprimir, rastrear, cancelar e ler pedidos.

### Cotação

`FreteService` tenta o Melhor Envio primeiro quando a conta de quem vende
(ou do grupo, numa venda de grupo) está conectada; se a API deles falhar
ou não houver serviço para o trecho, cai na estimativa de sempre. A
cotação nunca derruba o checkout.

Entre os serviços devolvidos, o site oferece **o mais barato que tem
coleta**; não havendo nenhum com coleta, o mais barato de todos
(`MELHOR_ENVIO_PREFERIR_COLETA=false` oferece sempre o mais barato). O
valor é arredondado para cima em centavos. O id do serviço fica no pedido
(`frete_me_servico_id`) para a etiqueta ser comprada no mesmo serviço
que foi cobrado.

### Etiqueta

| Rota | O que faz |
|---|---|
| `POST /auth/compras/:id/frete-etiqueta` | Compra a etiqueta (carrinho, pagamento com o saldo, geração) |
| `GET /auth/compras/:id/frete-etiqueta` | Devolve o link de impressão e atualiza status e rastreio |
| `DELETE /auth/compras/:id/frete-etiqueta` | Cancela, enquanto o pedido não foi despachado |

- **Quem pode:** quem pode dar a baixa da entrega daquele pedido.
- **Quando:** pedido pago e ainda não despachado.
- **Uma etiqueta por pedido.** Uma trava no banco impede que dois toques
  (ou duas pessoas do grupo) comprem duas. A trava esquecida por uma
  queda do servidor vence em 5 minutos.
- **Dados conferidos antes de gastar:** nome, documento e endereço dos
  dois lados. O grupo precisa ter CNPJ; a pessoa, CPF. Sem a chave da
  nota fiscal anexada ao pedido a etiqueta é recusada antes de qualquer
  chamada ao Melhor Envio (D158, 2026-12-20); com a chave, vai como envio
  comercial. Não há mais envio com declaração de conteúdo.
- **Saldo insuficiente** volta como mensagem em português e o pedido
  fica como estava.
- **O link de impressão é privado:** só abre para quem está logado na
  conta do Melhor Envio dona da etiqueta. O PDF não passa pelo nosso
  servidor nem fica no bucket.
- **Valor:** vira `frete_custo_real` do pedido (card de Frete do Gastos).
  Numa venda de grupo, fica marcado como pago pelo grupo.
- **Cancelar** devolve o valor à carteira (segundo o Melhor Envio, em
  até 12 horas) e o pedido volta ao que era antes da etiqueta.
- Gerar e cancelar ficam no histórico do pedido (`gerar_etiqueta`,
  `cancelar_etiqueta`).

### O que NÃO existe

- **Pedir ou agendar a coleta pelo site.** A documentação pública do
  Melhor Envio (lida em 2026-11-29) não tem chamada para isso. A API só
  informa se o serviço tem coleta; o agendamento a pessoa acompanha no
  painel do Melhor Envio. O site escolhe o serviço com coleta e avisa.
- **Avisos automáticos (webhook).** O status e o rastreio são buscados
  quando alguém abre a etiqueta ou dá a baixa, não empurrados por eles.
- **Etiqueta para compra feita em nome de grupo.** Recusada com
  explicação; despacha-se pelo balcão.
- **Um pedido em vários volumes.** É sempre um pacote: peso somado e a
  maior medida de cada lado, como na cotação.
- **Seguro desde a D158 (2026-12-20):** todo despacho é cotado e etiquetado com seguro, porque toda etiqueta leva nota e o Melhor Envio exige valor segurado igual ao dela. A chave `despacho_com_seguro` ficou no banco, sem efeito, e a caixa aparece marcada e travada para todos. O parágrafo seguinte descreve a regra anterior.
- **Seguro (D122, 2026-12-07):** no valor dos produtos do pedido (sem o frete), com mínimo de R$ 1,00, igual na cotação do checkout e na etiqueta. Quem **emite nota** despacha sempre com seguro: no despacho a nota é obrigatória para esses perfis, e o Melhor Envio só gera a etiqueta de um pacote com nota se o valor segurado for o valor da nota. Quem vende **só com CPF** (declaração de conteúdo) escolhe nas Configurações, chave "Despachar com seguro", ligada por padrão (`despacho_com_seguro`, em `usuario` e `grupo`). O pedido grava se foi cotado com seguro (`compra.frete_seguro`) e a etiqueta sai igual. Exceção: pedido cotado sem seguro que ganha a chave de uma nota leva o seguro na etiqueta de qualquer jeito, custa mais que o frete cobrado, e a tela avisa quem vende (`seguroForaDaCotacao`). Tetos de valor segurado por serviço: `GET /api/v2/me/shipment/services` do Melhor Envio (o Mini Envios dos Correios é o único baixo, perto de R$ 112).
- **Aviso de recebimento e mão própria:** sempre desligados.

### Limites conhecidos

- **Nada disto foi exercitado contra o Melhor Envio de verdade.** Os
  testes automáticos usam respostas simuladas, montadas a partir da
  documentação. A primeira prova real é no sandbox, com um aplicativo
  cadastrado.
- **Queda de rede bem na hora do pagamento.** Se o Melhor Envio cobrar e
  a resposta não chegar, o site entende que falhou e libera nova
  tentativa: pode haver uma etiqueta paga que o pedido não conhece. Ela
  aparece no painel do Melhor Envio e pode ser cancelada lá.
- **Desconectar a conta** não cancela etiquetas já compradas; elas
  continuam valendo, mas deixam de ser impressas e canceladas pelo site.
- **Pedido cotado pela estimativa** (a conta foi conectada depois da
  compra): a etiqueta escolhe o serviço na hora, e o valor pode diferir
  do frete cobrado.

## 8. Delivery por km e motoboy pelo WhatsApp (2026-11-30, D114)

Código: `API/src/services/marketplace/rotaService.ts` (distância de rota),
`freteService.ts` (valor do Delivery), `motoboyService.ts` (assinatura do
link), `compraService.ts` (`chamarMotoboy`, `cancelarMotoboy`, `verCorrida`,
`aceitarCorrida`), `motoboy.controllers.ts`; no site, `DeliveryPorKm.vue`,
`ChamarMotoboy.vue`, `Corrida.vue` e `utils/motoboy.ts`. Migração:
`API/banco_de_dados/migracao_2026-11-30_motoboy.sql`.

### O que é, em uma volta completa

1. Em Configurações, com o Delivery ligado, quem vende define a **Taxa do
   Delivery** (como sempre) e, se quiser, um **Valor por km**.
2. No checkout, o site mede o caminho entre o endereço de quem vende e o de
   quem compra e cobra `taxa + km × valor por km`. A tela mostra o valor e
   os km. O comprador paga tudo no Pix, para quem vende.
3. **Antes da primeira corrida**, quem vende envia aos motoboys dela o
   **link de cadastro de entregador** (`/entregador`; o card do pedido tem
   o atalho que abre o WhatsApp). Cada um cria a conta e envia um documento
   de identidade, que a moderação confere (D125).
4. Com o pedido pago, na fila de Entregas, quem entrega toca em **Chamar
   motoboy**, confere o valor oferecido pela corrida e recebe a mensagem
   pronta. Toca em **Enviar no WhatsApp**, escolhe o grupo dos motoboys e
   envia.
5. Um entregador abre o link, vê bairros, distância e valor e toca em
   **Quero esta corrida**. Só consegue quem está logado numa conta com a
   identidade aprovada. O primeiro a pedir reserva a corrida, mas **ainda
   não vê endereço nenhum**.
6. Quem vende recebe o aviso "Entregador quer a corrida". O card do pedido
   mostra o nome da conta dele e o WhatsApp, com **Confirmar** e
   **Recusar**. Recusado, a corrida volta a ficar aberta no mesmo link.
7. Confirmado, o entregador é avisado e a página dele passa a mostrar os
   endereços completos, os contatos e os itens. Quem vende paga a corrida
   por fora (Pix ou dinheiro).
8. Feita a entrega, o entregador toca em **Avisar que entreguei**. Quem
   vende recebe o aviso, e o card mostra "avisou que entregou às …".
9. A baixa continua em **Registrar entrega**, com quem vende, como em
   qualquer Delivery. Só depois dela o pedido entra no Histórico de
   entregas, com a linha "levado pelo motoboy …".

O método continua `local`: cidades atendidas, permissões, baixa e
tentativas sem sucesso são as mesmas. Chamar motoboy é uma escolha por
pedido.

### A distância (`RotaService`)

| Variável | Provedor | Como mede |
|---|---|---|
| `GOOGLE_MAPS_API_KEY` | Google Routes API (`computeRoutes`, sucessora da Distance Matrix) | uma chamada, com os dois endereços em texto |
| `LOCATIONIQ_API_KEY` | LocationIQ (a mesma chave do ZARC; plano grátis, sem cartão) | endereço → coordenada (`/search`) dos dois lados, depois a rota (`/directions/driving`) |

- Com as duas chaves, o Google tem prioridade. Sem nenhuma, o campo "Valor
  por km" não aparece e o servidor recusa gravá-lo.
- **O que sai do servidor:** rua, bairro, cidade, UF e CEP dos dois
  endereços. Nome, telefone e complemento não saem.
- A rota medida fica em memória por um dia (até 2.000 trechos), e a
  coordenada de cada endereço também: o endereço de quem vende se repete a
  cada comprador.
- O plano grátis do LocationIQ recusa chamadas muito juntas (erro 429). O
  serviço espera 1,1 s e repete, até três tentativas. A primeira medição de
  um trecho leva cerca de 2 segundos; as seguintes são imediatas.
- Distância acima de 300 km é tratada como erro.
- `GET /recursos` devolve `delivery_por_km: true` quando há provedor.

### O valor

`valor = entrega_local_valor + entrega_local_km_valor × km`, arredondado ao
centavo (`valorDelivery`). Sem valor por km o mapa nem é consultado.

**Mapa fora do ar ou endereço não localizado:** o checkout cobra só a taxa
fixa (a opção volta com `estimado: true` e `distancia_km: null`). A
diferença fica com quem vende, como no despacho estimado. O checkout nunca
cai por causa do mapa.

Os km medidos ficam em `compra.frete_distancia_km`.

### O link da corrida

`/corrida/<id do pedido>.<assinatura>`. A assinatura é um HMAC-SHA256 de
`motoboy:<id>:<nonce>` com o `EMAIL_VERIFY_SECRET`. O `nonce` é sorteado ao
chamar e fica em `compra.frete_motoboy_nonce`.

- O banco não guarda o link. Quem lê o banco não consegue montá-lo sem o
  segredo do servidor.
- "Enviar de novo" devolve o mesmo link.
- Cancelar a chamada apaga o nonce: o link antigo deixa de existir.
- O link sozinho não dá acesso a endereço. O dono da corrida é a **conta**
  do entregador (`compra.frete_motoboy_usuario_id`), e os dados só abrem
  depois da confirmação de quem vende. A corrida abre em qualquer aparelho
  em que ele estiver logado. (Até 2026-12-11 havia uma "chave" guardada no
  aparelho de quem aceitava, sem conta; deixou de existir na D125.)

### Rotas

| Rota | Quem | O que faz |
|---|---|---|
| `POST /auth/compras/:id/motoboy` | quem pode dar a baixa | Chama (corpo `{ valor }`, opcional) ou devolve a chamada que já existe. Resposta: `ref`, `motoboy`, `resumo` |
| `DELETE /auth/compras/:id/motoboy` | quem pode dar a baixa | Cancela a chamada ou troca de motoboy. Mata o link e avisa o entregador |
| `POST /auth/compras/:id/motoboy/confirmar` | quem pode dar a baixa | Confirma o entregador que pediu. Os endereços abrem para ele |
| `POST /auth/compras/:id/motoboy/recusar` | quem pode dar a baixa | Recusa o entregador que pediu (só antes de confirmar). O link volta a ficar aberto |
| `POST /corrida/:ref/ver` | público, login opcional | Devolve a situação. Logado e com a corrida aberta, devolve também `voce` (nome, WhatsApp e estado do documento da própria conta) |
| `POST /corrida/:ref/pedir` | logado, com identidade aprovada | Corpo `{ whatsapp }`. O primeiro reserva; os outros recebem 409. Não devolve endereço |
| `POST /corrida/:ref/avisar-entrega` | o entregador confirmado | Grava a hora do aviso e notifica quem vende. Não muda o estado do pedido. Repetir não notifica de novo |
| `GET /auth/entregador` | logado | Nome, WhatsApp e estado do documento, para a página de cadastro |

Situações da página da corrida:

| Situação | Quando | O que mostra |
|---|---|---|
| `aberta` | ninguém pediu | loja, bairros, distância, valor, volumes; logado, o botão de pedir ou o passo que falta (conta, nome, documento) |
| `aguardando` | quem abre pediu e espera quem vende | o mesmo resumo, sem endereço |
| `reservada` | outro entregador pediu e espera | nada |
| `sua` | quem vende confirmou quem abre | o resumo, endereços completos, nome e WhatsApp dos dois lados, itens, e o botão de avisar a entrega |
| `aceita` | quem vende confirmou outro | nada |
| `encerrada` | pedido entregue ou cancelado | nada |

Link errado, adulterado, de outro pedido ou cancelado responde 404.

- **Quando dá para chamar:** pedido de Delivery, pago e ainda não
  entregue, com endereço e WhatsApp de quem vende cadastrados.
- **Valor oferecido:** por padrão, a taxa que o comprador pagou. Quem vende
  pode mudar enquanto ninguém pediu a corrida (`compra.frete_motoboy_valor`).
- **Pedido de taxa fixa:** ao chamar, o site tenta medir a rota para a
  mensagem dizer a distância. Se não conseguir, a linha da distância some.
- **Quem pode pedir:** conta com nome, CPF e identidade aprovada
  (`usuario_identidade.status = 'aprovada'`; `IDENTIDADE_EXIGIR=false`
  desliga a exigência em desenvolvimento). Quem comprou e quem vende o
  pedido não pedem a corrida dele.
- **Conta nova a partir do cadastro:** quem cria a conta vindo de
  `/entregador` ou de um link de corrida volta para lá depois de confirmar
  o e-mail, entrar e aceitar os termos. O cadastro envia `destino`; o
  servidor só aproveita esses dois caminhos (`destinoDoCadastro`) e os põe
  no link do e-mail como `redirect`. O nome se cadastra na própria tela do
  entregador, com botão Salvar, junto do envio do documento.
- **CPF do entregador:** cadastrado na tela do entregador, pelo mesmo
  caminho do perfil (`PUT /auth/profile/recebimento`; um CPF não entra em
  duas contas). Só a moderação o vê: o cartão da identidade, em
  `/moderacao`, mostra o CPF cadastrado para conferir com o documento.
- **"Dados enviados":** quando a pessoa completa nome, CPF e documento na
  mesma visita, a tela abre um modal que confirma o envio, convida a ligar
  as notificações do aparelho e, ao fechar, leva à tela inicial.
- **Resultado da conferência:** "Identidade aprovada" e "Documento não
  aceito" chegam pelo sino, pelo push e por **e-mail** (categoria de aviso
  `identidade`, com link de descadastro próprio). O toque no aviso abre
  `/entregador`.
- **Foto do documento:** antes de subir, a pessoa vê o arquivo e confirma
  (a mesma janela dos comprovantes).
- **Nome do entregador:** é o da conta, não um nome digitado na corrida. O WhatsApp
  vem da conta e ele pode corrigir.
- **Pedido e confirmação:** atualizações condicionais no banco; dois
  pedidos ao mesmo tempo não viram duas reservas.
- **Colunas:** `frete_motoboy_pedido_em` (pediu), `frete_motoboy_aceito_em`
  (quem vende confirmou), `frete_motoboy_avisou_em` (avisou a entrega),
  `frete_motoboy_usuario_id` (a conta). Três migrações de 2026-12-11.
- **Limites por IP:** 60 consultas por minuto; 10 pedidos ou avisos a cada
  10 minutos.
- **Avisos a quem vende:** "Entregador quer a corrida" e "Motoboy avisou
  que entregou". **Avisos ao entregador:** "Corrida confirmada", "Corrida
  não confirmada" e "Corrida cancelada".
- **Histórico do pedido:** `chamar_motoboy`, `motoboy_pediu`,
  `confirmar_motoboy`, `recusar_motoboy`, `motoboy_avisou`,
  `cancelar_motoboy`. (`motoboy_aceitou` aparece só em pedidos de antes da
  D125.)
- **Quem comprou** vê "Entrega por motoboy" com o nome do entregador
  confirmado.

### O que NÃO existe

- **Mensagem enviada pelo site.** O site não tem número de WhatsApp nem
  robô. Quem envia é a pessoa, pelo WhatsApp dela. O WhatsApp não deixa um
  link escolher o grupo: a pessoa escolhe na hora.
- **Corrida distribuída pela plataforma.** Não há lista de corridas nem de
  entregadores, nota, ranking ou bloqueio de entregador por desempenho. O
  entregador só vê a corrida que recebeu por link de quem vende, e quem
  vende escolhe a cada vez.
- **Pagamento do motoboy pelo site.** É por fora.
- **Baixa pelo motoboy.** "Registrar entrega" é de quem vende. O motoboy
  só avisa. A razão: a baixa começa o prazo de arrependimento e libera o
  repasse.
- **Motoboy para compra em nome de grupo.**

### Limites conhecidos

- **Nada disto foi exercitado contra o Melhor Envio de verdade.** Os
  testes automáticos usam respostas simuladas, montadas a partir da
  documentação. A primeira prova real é no sandbox, com um aplicativo
  cadastrado.
- **Queda de rede bem na hora do pagamento.** Se o Melhor Envio cobrar e
  a resposta não chegar, o site entende que falhou e libera nova
  tentativa: pode haver uma etiqueta paga que o pedido não conhece. Ela
  aparece no painel do Melhor Envio e pode ser cancelada lá.
- **Desconectar a conta** não cancela etiquetas já compradas; elas
  continuam valendo, mas deixam de ser impressas e canceladas pelo site.
- **Pedido cotado pela estimativa** (a conta foi conectada depois da
  compra): a etiqueta escolhe o serviço na hora, e o valor pode diferir
  do frete cobrado.

## 8. Delivery por km e motoboy pelo WhatsApp (2026-11-30, D114)

> **Chave (2026-12-12, D126):** o motoboy só existe com `MOTOBOY=true` no
> arquivo de ambiente do servidor. Sem a linha, as rotas do motoboy não são
> registradas (404) e o app esconde o botão e as páginas `/corrida` e
> `/entregador`. O `compose.yaml` de desenvolvimento liga. O Delivery por km
> não depende desta chave.

Código: `API/src/services/marketplace/rotaService.ts` (distância de rota),
`freteService.ts` (valor do Delivery), `motoboyService.ts` (assinatura do
link), `compraService.ts` (`chamarMotoboy`, `cancelarMotoboy`, `verCorrida`,
`aceitarCorrida`), `motoboy.controllers.ts`; no site, `DeliveryPorKm.vue`,
`ChamarMotoboy.vue`, `Corrida.vue` e `utils/motoboy.ts`. Migração:
`API/banco_de_dados/migracao_2026-11-30_motoboy.sql`.

### O que é, em uma volta completa

1. Em Configurações, com o Delivery ligado, quem vende define a **Taxa do
   Delivery** (como sempre) e, se quiser, um **Valor por km**.
2. No checkout, o site mede o caminho entre o endereço de quem vende e o de
   quem compra e cobra `taxa + km × valor por km`. A tela mostra o valor e
   os km. O comprador paga tudo no Pix, para quem vende.
3. **Antes da primeira corrida**, quem vende envia aos motoboys dela o
   **link de cadastro de entregador** (`/entregador`; o card do pedido tem
   o atalho que abre o WhatsApp). Cada um cria a conta e envia um documento
   de identidade, que a moderação confere (D125).
4. Com o pedido pago, na fila de Entregas, quem entrega toca em **Chamar
   motoboy**, confere o valor oferecido pela corrida e recebe a mensagem
   pronta. Toca em **Enviar no WhatsApp**, escolhe o grupo dos motoboys e
   envia.
5. Um entregador abre o link, vê bairros, distância e valor e toca em
   **Quero esta corrida**. Só consegue quem está logado numa conta com a
   identidade aprovada. O primeiro a pedir reserva a corrida, mas **ainda
   não vê endereço nenhum**.
6. Quem vende recebe o aviso "Entregador quer a corrida". O card do pedido
   mostra o nome da conta dele e o WhatsApp, com **Confirmar** e
   **Recusar**. Recusado, a corrida volta a ficar aberta no mesmo link.
7. Confirmado, o entregador é avisado e a página dele passa a mostrar os
   endereços completos, os contatos e os itens. Quem vende paga a corrida
   por fora (Pix ou dinheiro).
8. Feita a entrega, o entregador toca em **Avisar que entreguei**. Quem
   vende recebe o aviso, e o card mostra "avisou que entregou às …".
9. A baixa continua em **Registrar entrega**, com quem vende, como em
   qualquer Delivery. Só depois dela o pedido entra no Histórico de
   entregas, com a linha "levado pelo motoboy …".

O método continua `local`: cidades atendidas, permissões, baixa e
tentativas sem sucesso são as mesmas. Chamar motoboy é uma escolha por
pedido.

### A distância (`RotaService`)

| Variável | Provedor | Como mede |
|---|---|---|
| `GOOGLE_MAPS_API_KEY` | Google Routes API (`computeRoutes`, sucessora da Distance Matrix) | uma chamada, com os dois endereços em texto |
| `LOCATIONIQ_API_KEY` | LocationIQ (a mesma chave do ZARC; plano grátis, sem cartão) | endereço → coordenada (`/search`) dos dois lados, depois a rota (`/directions/driving`) |

- Com as duas chaves, o Google tem prioridade. Sem nenhuma, o campo "Valor
  por km" não aparece e o servidor recusa gravá-lo.
- **O que sai do servidor:** rua, bairro, cidade, UF e CEP dos dois
  endereços. Nome, telefone e complemento não saem.
- A rota medida fica em memória por um dia (até 2.000 trechos), e a
  coordenada de cada endereço também: o endereço de quem vende se repete a
  cada comprador.
- O plano grátis do LocationIQ recusa chamadas muito juntas (erro 429). O
  serviço espera 1,1 s e repete, até três tentativas. A primeira medição de
  um trecho leva cerca de 2 segundos; as seguintes são imediatas.
- Distância acima de 300 km é tratada como erro.
- `GET /recursos` devolve `delivery_por_km: true` quando há provedor.

### O valor

`valor = entrega_local_valor + entrega_local_km_valor × km`, arredondado ao
centavo (`valorDelivery`). Sem valor por km o mapa nem é consultado.

**Mapa fora do ar ou endereço não localizado:** o checkout cobra só a taxa
fixa (a opção volta com `estimado: true` e `distancia_km: null`). A
diferença fica com quem vende, como no despacho estimado. O checkout nunca
cai por causa do mapa.

Os km medidos ficam em `compra.frete_distancia_km`.

### O link da corrida

`/corrida/<id do pedido>.<assinatura>`. A assinatura é um HMAC-SHA256 de
`motoboy:<id>:<nonce>` com o `EMAIL_VERIFY_SECRET`. O `nonce` é sorteado ao
chamar e fica em `compra.frete_motoboy_nonce`.

- O banco não guarda o link. Quem lê o banco não consegue montá-lo sem o
  segredo do servidor.
- "Enviar de novo" devolve o mesmo link.
- Cancelar a chamada apaga o nonce: o link antigo deixa de existir.
- Quem aceita recebe uma segunda assinatura, a **chave**, guardada no
  navegador dele (`localStorage`). É ela que reabre os endereços. Depende
  do instante do aceite, então não serve para outro aceite.

### Rotas

| Rota | Quem | O que faz |
|---|---|---|
| `POST /auth/compras/:id/motoboy` | quem pode dar a baixa | Chama (corpo `{ valor }`, opcional) ou devolve a chamada que já existe. Resposta: `ref`, `motoboy`, `resumo` |
| `DELETE /auth/compras/:id/motoboy` | quem pode dar a baixa | Cancela a chamada ou troca de motoboy |
| `POST /corrida/:ref/ver` | público, login opcional | Corpo `{ chave }` opcional. Devolve a situação. Logado e com a corrida aberta, devolve também `voce` (nome e WhatsApp da própria conta) |
| `POST /corrida/:ref/aceitar` | público, login opcional | Corpo `{ nome, whatsapp }`. O primeiro leva; os outros recebem 409. Logado, grava a conta em `compra.frete_motoboy_usuario_id` |
| `POST /corrida/:ref/avisar-entrega` | público, só quem aceitou (chave do aceite, ou a conta que aceitou) | Corpo `{ chave }` opcional. Grava a hora do aviso e notifica quem vende. Não muda o estado do pedido. Repetir não notifica de novo. Sem aceite ou com chave errada: 404. Pedido já entregue ou cancelado: 409 |

Situações da página pública:

| Situação | Quando | O que mostra |
|---|---|---|
| `aberta` | ninguém aceitou | loja, bairros, distância, valor, volumes |
| `sua` | quem abre tem a chave do aceite, ou está logado na conta que aceitou | o resumo, endereços completos, nome e WhatsApp dos dois lados, itens |
| `aceita` | outro aceitou | nada |
| `encerrada` | pedido entregue ou cancelado | nada |

Link errado, adulterado, de outro pedido ou cancelado responde 404.

- **Quando dá para chamar:** pedido de Delivery, pago e ainda não
  entregue, com endereço e WhatsApp de quem vende cadastrados.
- **Valor oferecido:** por padrão, a taxa que o comprador pagou. Quem vende
  pode mudar antes de alguém aceitar (`compra.frete_motoboy_valor`).
- **Pedido de taxa fixa:** ao chamar, o site tenta medir a rota para a
  mensagem dizer a distância. Se não conseguir, a linha da distância some.
- **Aceite:** uma atualização condicional no banco decide quem levou; dois
  toques ao mesmo tempo não viram dois aceites.
- **Limites por IP:** 60 consultas por minuto; 10 aceites a cada 10
  minutos; os avisos de entrega contam no mesmo limite dos aceites.
- **Avisos:** quem vende recebe as notificações "Motoboy aceitou a
  corrida" e "Motoboy avisou que entregou".
- **Aviso de entrega:** fica em `compra.frete_motoboy_avisou_em`
  (`migracao_2026-12-11_motoboy_avisou_entrega.sql`). Cancelar a chamada
  ou trocar de motoboy apaga o aviso.
- **Histórico do pedido:** `chamar_motoboy`, `motoboy_aceitou`,
  `motoboy_avisou`, `cancelar_motoboy`.
- **Quem comprou** vê "Entrega por motoboy" com o nome de quem aceitou.

### O que NÃO existe

- **Mensagem enviada pelo site.** O site não tem número de WhatsApp nem
  robô. Quem envia é a pessoa, pelo WhatsApp dela. O WhatsApp não deixa um
  link escolher o grupo: a pessoa escolhe na hora.
- **Cadastro de motoboys.** Qualquer pessoa com o link pode aceitar, com
  ou sem conta. Quem vende vê o nome e o WhatsApp informados (e se o
  aceite veio de uma conta) e pode trocar de motoboy. Não há lista de
  "minhas corridas" para o motoboy, nem aviso a ele quando a chamada é
  cancelada.
- **Pagamento do motoboy pelo site.** É por fora.
- **Baixa pelo motoboy.** "Registrar entrega" é de quem vende. O motoboy
  só avisa. A razão: a página dele é pública e o nome de quem aceitou não
  é conferido, e a baixa começa o prazo de arrependimento e libera o
  repasse.
- **Motoboy para compra em nome de grupo.**
- **Aviso automático de que alguém aceitou enquanto a tela está aberta.**
  O card tem o botão "Atualizar"; o aviso chega pelo sino.

### Limites conhecidos

- **A conferência do documento é feita por uma pessoa.** A moderação olha
  a foto do documento; não há validação automática nem consulta a base
  oficial. A identidade aprovada diz que alguém enviou um documento que
  pareceu verdadeiro, e deixa rastro de quem é a conta.
- **A última palavra é de quem vende.** Ela vê o nome da conta e o
  WhatsApp antes de confirmar, e pode conversar com o entregador antes.
  Depois de confirmado, "Trocar de motoboy" tira o acesso na hora.
- **Revisão jurídica pendente.** O texto do item 7.3-B dos Termos diz que
  a conferência de identidade não é seleção nem contratação de
  entregadores; falta um advogado confirmar que isso basta.
- **Google Routes não foi exercitado.** O servidor de desenvolvimento só
  tem a chave do LocationIQ, que foi testada com dois endereços públicos de
  São Paulo (Sé → Av. Paulista: 3,01 km).
- **Endereço sem número.** O cadastro não tem campo de número (fica no
  complemento, que não é enviado ao mapa). A rota é medida até a rua, não
  até a porta. Em rua comprida a diferença pode passar de 1 km.
- **Rua que o mapa não conhece:** o LocationIQ cai para bairro + cidade +
  CEP. A distância fica aproximada.
- **Venda de grupo:** o pedido levado por motoboy continua gerando o
  repasse de entrega para quem deu a baixa, como qualquer Delivery. Se foi
  o caixa do grupo que pagou o motoboy, o repasse precisa ser acertado à
  mão.
- **A chave do aceite mora no navegador do motoboy.** Se ele limpar os
  dados ou trocar de aparelho, perde o acesso; quem vende troca de motoboy
  e chama de novo.
- **Memória por processo.** As rotas guardadas somem quando a API reinicia.

