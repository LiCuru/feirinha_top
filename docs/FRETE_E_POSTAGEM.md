# Frete e postagem — como o cálculo e o fluxo de envio funcionam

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

## 1. Os três métodos de entrega

Cada pedido tem no máximo um `frete_metodo`:

| Método | O que é | Frete | Quem configura |
|---|---|---|---|
| `local` | Entrega feita pelo vendedor/grupo (na UI: "Entrega" / "Entrega na cidade") | Taxa fixa (`entrega_local_valor`; 0 = grátis, NULL = não oferece) | Vendedor ou grupo + lista de cidades atendidas (`entrega_local_cidade`) |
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
  continua existindo (ver `NOTA_FISCAL.md`).

## 2. Cotação Correios — a arquitetura em camadas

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
  dois lados. O grupo precisa ter CNPJ; a pessoa, CPF. Sem nota fiscal
  anexada ao pedido, o envio vai com declaração de conteúdo; com a chave
  da NF-e, vai como envio comercial.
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
- **Seguro, aviso de recebimento e mão própria:** sempre desligados.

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

