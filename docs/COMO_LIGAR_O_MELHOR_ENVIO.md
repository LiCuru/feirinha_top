# Como ligar o Melhor Envio

> Escrito em 2026-11-29 (D111, D112). As regras da integração estão em
> `FRETE_E_POSTAGEM.md` §7; este arquivo é só o passo a passo.

São três etapas: cadastrar o site no Melhor Envio, ligar a integração no
servidor e conectar a conta de quem vende. Faça tudo primeiro no ambiente
de teste deles (sandbox): a integração ainda **não foi exercitada contra o
Melhor Envio de verdade**, só com respostas simuladas nos testes
automáticos.

## 1. Cadastrar o site no Melhor Envio (uma vez)

1. Crie uma conta em `sandbox.melhorenvio.com.br`. É separada da conta do
   site normal.
2. No painel, vá em **Integrações > Área Dev.** e crie um aplicativo.
3. Na URL de retorno, coloque o endereço pelo qual você abre o site,
   terminado em `/melhor-envio/retorno`. Exemplo:
   `https://seu-endereço/melhor-envio/retorno`.
4. Guarde o **Client ID** e o **Secret** que o painel mostrar.

Atenção:

- Com o túnel da Cloudflare de endereço que muda, a URL de retorno precisa
  ser atualizada lá e no servidor toda vez que o endereço mudar.
- Não foi verificado se o Melhor Envio aceita `http://localhost` como
  retorno. Se recusar, use o endereço do túnel.

## 2. Ligar a integração no servidor (uma vez)

1. No terminal, gere a chave que cifra as autorizações:
   ```bash
   openssl rand -hex 32
   ```
2. Abra `API/.env.docker` e acrescente:
   ```bash
   MELHOR_ENVIO_CLIENT_ID=<o Client ID>
   MELHOR_ENVIO_CLIENT_SECRET=<o Secret>
   MELHOR_ENVIO_REDIRECT_URI=<a mesma URL de retorno, idêntica>
   MELHOR_ENVIO_USER_AGENT="Nome do site (e-mail de contato)"
   MELHOR_ENVIO_TOKEN_KEY=<a chave gerada>
   MELHOR_ENVIO_SANDBOX=true
   ```
3. Recrie o container da API (reiniciar não basta, ele não relê o
   arquivo). Na pasta do projeto:
   ```bash
   docker compose up -d server
   ```

Guarde a chave do passo 1 num lugar seguro. Se ela for trocada ou perdida,
todas as contas conectadas caem e cada vendedora precisa conectar de novo.

Sem essas variáveis, nenhuma tela do Melhor Envio aparece e o frete segue
na estimativa e no balcão.

## 3. Conectar a conta de quem vende

Feito por cada vendedora, na conta dela:

1. Responder o **Cadastro fiscal** em Configurações.
2. Em **Configurações > Entrega**, marcar "Despacho pelos Correios".
3. Logo abaixo aparece "Etiqueta pelo Melhor Envio". Tocar em **Conectar
   conta do Melhor Envio**, autorizar no site deles e voltar.
4. Ter endereço completo e CPF no cadastro (a etiqueta exige).
5. No anúncio, marcar que o produto pode ser despachado e preencher peso e
   medidas. Produto perecível não entra.
6. Colocar saldo na carteira do Melhor Envio. A etiqueta é paga com ele.

Num **grupo**, quem conecta é quem gerencia o grupo, em Configurações do
grupo. A etiqueta de uma venda de grupo exige o CNPJ do grupo; grupo sem
CNPJ despacha só pelo balcão.

## 4. Testar uma venda

1. Com outra conta, compre um produto dessa vendedora escolhendo o
   despacho. O frete deve aparecer com o nome da transportadora e o prazo
   (e "com coleta", quando o serviço busca no endereço dela).
2. Pague e confirme o comprovante como vendedora.
3. Em **Mercado > Entregas**, toque em **Gerar etiqueta** no card do
   pedido e confirme.
4. Abra a etiqueta, confira os dados e dê a baixa. Ela não deve pedir
   rastreio, valor nem recibo.
5. Num outro pedido, teste também **Cancelar etiqueta**.

Se algo der errado, anote a mensagem que aparecer na tela: é nesse teste
que os ajustes contra o serviço real vão surgir.

O que conferir de propósito, porque não foi verificado:

- se a etiqueta sai com a chave de uma nota fiscal de verdade. Desde a
  D158 (2026-12-20) o site só gera etiqueta com a chave da nota anexada
  ao pedido, então a declaração de conteúdo (e a DC-e) não entra mais;
- como a coleta é agendada. O site não pede a coleta; ele escolhe o
  serviço que tem coleta e avisa. O agendamento se acompanha no painel do
  Melhor Envio.

## 5. Para usar de verdade, depois

1. Repita a etapa 1 no site normal (`melhorenvio.com.br`), que tem
   aplicativo próprio.
2. Troque o Client ID e o Secret no `.env.docker`, tire a linha
   `MELHOR_ENVIO_SANDBOX=true` e recrie o container.
3. Publique os Termos e a Política de Privacidade de 29/11/2026 em
   `/admin/termos` **antes** de qualquer etiqueta real: é a Política que
   avisa que nome, CPF, telefone e endereço vão ao Melhor Envio.
4. Cada vendedora conecta de novo, agora com a conta real dela.
