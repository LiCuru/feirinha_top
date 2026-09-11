# Comprovantes Pix privados

> Revisado em 2026-09-11: o bucket privado hoje guarda mais famílias além do comprovante Pix e dos QRs (recibo dos Correios, comprovante de reembolso, nota fiscal do pedido, comprovante da assinatura, comprovante de repasse do grupo, documentos do vendedor e da identidade) — todos servidos só por proxy autenticado; o parágrafo sobre "staging" não se aplica (não existe ambiente remoto hoje).

Como o comprovante deixou de ser um objeto público no bucket e passou a ser
servido só por um proxy autenticado da API — e o passo manual que falta no
painel da Cloudflare para fechar o círculo.

## ⚠️ O passo manual pendente

O token de API do R2 não tem permissão de criar bucket, então isso é feito
uma vez, à mão, no painel:

1. **Painel da Cloudflare → R2 → Create bucket** — nome:
   `feirinha-bucket-privado`. **NÃO ative** nenhuma forma de acesso público
   (nem r2.dev, nem domínio customizado). Um bucket R2 recém-criado já nasce
   privado — é só não ligar nada.
2. **R2 → Manage API Tokens** — no token que a API usa (o mesmo das
   `SPACES_ACCESS_KEY`/`SPACES_SECRET_KEY`), inclua o bucket novo com
   permissão de **leitura e escrita** (Object Read & Write). Se o token foi
   criado escopado só ao `feirinha-bucket`, é aqui que ele ganha o segundo
   bucket.
3. **`API/.env.docker`** — descomente a linha:
   ```bash
   SPACES_PRIVATE_BUCKET=feirinha-bucket-privado
   ```
4. **Recrie o container** (restart não relê o env):
   ```bash
   docker compose up -d server
   ```
5. **Confira o boot**: `docker logs api | grep -i privado` — o warning
   "R2 sem SPACES_PRIVATE_BUCKET" tem que ter **sumido**.
6. **Faxina do legado**: comprovantes enviados ANTES desta mudança são
   objetos públicos na pasta `comprovantes/` do bucket principal. No painel
   do R2, apague-os (dev só tem dados de teste). O proxy sabe ler os
   antigos, então nada quebra enquanto existirem — mas continuam alcançáveis
   por quem tiver a URL.

**Enquanto o passo não é feito**: uploads privados caem no bucket principal
(que É público via r2.dev) e a API loga um warning a cada boot. A key não
aparece em URL nenhuma — o vazamento exigiria adivinhar o nome do arquivo —
mas isso é obscuridade, não privacidade. O bucket privado é o conserto real.

**Ambiente remoto**: não existe staging/produção hoje; quando o primeiro
ambiente remoto nascer (deploy/vps/), o env dele precisa do
`SPACES_PRIVATE_BUCKET` apontando para o bucket privado de lá (a referência
antiga em `feirinha-secrets` do k8s era `spaces-private-bucket`, opcional).

---

## Por que isso existe

Um comprovante Pix não é uma foto de tomate: carrega **nome do pagador, CPF
parcial, banco, fragmento de conta e valor**. No modelo antigo ele subia como
objeto público — qualquer pessoa com a URL lia, sem login. A única proteção
era o nome do arquivo ser impossível de adivinhar, o que protege contra
chute, não contra a URL vazar (print, log de proxy, histórico de navegador,
link encaminhado). Pela LGPD, dado pessoal alcançável publicamente sem
controle de acesso é incidente esperando data.

A regra nova: **comprovante não tem URL pública. Nunca.** Quem quer ver um
comprovante pede à API, a API decide se pode, e só então entrega os bytes.

## Como funciona, camada por camada

### 1. Dois buckets: vitrine e cofre

O bucket principal (`feirinha-bucket`) é vitrine: fotos de produto, avatar,
logo — coisas FEITAS para serem vistas por qualquer um, servidas direto pelo
CDN sem passar pela API (rápido e barato).

O bucket privado (`feirinha-bucket-privado`) é cofre: nenhum domínio público
apontando para ele. A única forma de ler um objeto lá é assinando a
requisição com as credenciais S3 — que só a API tem.

Por que dois buckets, e não "marcar o arquivo como privado"? No DigitalOcean
Spaces daria: lá existe ACL por objeto (`private`/`public-read`) e o código
usa isso quando roda em Spaces. **No R2 não existe ACL por objeto** — público
é decisão do bucket inteiro. Então no R2 a separação público/privado só pode
ser física: buckets diferentes.

### 2. O banco guarda a KEY, não a URL

Antes, a linha de `imagem` guardava a URL completa
(`https://pub-…r2.dev/comprovantes/img_123.png`) — o que já era o vazamento:
qualquer tela que recebesse essa linha recebia junto o endereço público.

Agora guarda só a **key** — o "caminho da prateleira" dentro do bucket:

```
comprovantes/img_1785896485363_63876_jhw253.png
```

Uma key não é um link. Não abre no navegador, não vaza por copy-paste, não
serve de nada sem as credenciais do bucket. A URL pública deixou de existir
como informação: não está no banco, não está no payload, não está no HTML.

### 3. O proxy autenticado — a única porta

```
GET /auth/compras/:compraId/comprovantes/:imagemId/arquivo
```

O fluxo de uma leitura, na ordem em que as portas se fecham:

1. **Sessão** — o middleware de auth (`/auth/...`) exige login + fingerprint
   do dispositivo, como qualquer rota autenticada.
2. **Autorização** — o service (`getComprovanteArquivo`) carrega a compra e
   só deixa passar **o comprador** ou **o seller party** (o vendedor; numa
   venda de grupo, produtores de itens do pedido ou quem tem
   `produtos / gerenciar`). Todo o resto: 403.
   - Detalhe deliberado: entregador com grant `entrega_* / entregar` VÊ o
     pedido (precisa, para entregar), mas NÃO vê o comprovante — documento
     bancário do pagador não é insumo de entrega. A porta do arquivo é mais
     estreita que a porta do pedido.
3. **Vínculo** — o `imagemId` pedido tem que constar no histórico DESTA
   compra. Sem essa checagem a rota seria um leitor genérico de imagens
   alheias por id — o mesmo bug de autorização (IDOR) que ela existe para
   matar, só que uma porta ao lado.
4. **Entrega** — a API baixa o objeto do bucket com as credenciais dela e
   repassa os bytes (streaming), com o content-type certo e
   `Cache-Control: private` (o navegador pode guardar; CDN e proxies, não).
5. **Trilha** — cada leitura loga quem olhou qual comprovante. Numa disputa
   ("o vendedor viu o comprovante antes de dar baixa?") ou numa revisão
   LGPD ("quem acessou este documento?"), essa é a resposta.

O service ainda entende as três gerações de dado: key nua (o formato novo,
bucket privado), URL completa (legado — objetos antigos no bucket principal)
e data-URI (o seed, que embute a imagem no próprio banco).

### 4. O front busca com credencial e mostra sem URL

Um `<img src="...">` comum não envia o header `Authorization` — se o
componente apontasse a tag direto para o proxy, tomaria 401. Então o
`ComprovantesPix.vue` faz o caminho completo:

1. O servidor manda, no payload do pedido, o **caminho do proxy** (não uma
   URL de imagem).
2. O componente busca esse caminho com o cliente de API do app — que anexa
   sessão, fingerprint e lente de grupo, como em qualquer chamada.
3. A resposta vira um `Blob` (o arquivo em memória) e
   `URL.createObjectURL()` gera um endereço local tipo `blob:...` que só
   existe dentro DAQUELA aba.
4. O `<img>` (ou o botão de baixar PDF) aponta para o `blob:` — e quando o
   componente sai de cena, `revokeObjectURL()` libera a memória.

Se alguém copiar o endereço `blob:` e mandar para outra pessoa, não abre:
ele não é uma URL de verdade, é um apelido local para bytes que já foram
autorizados. O documento nunca ganha um endereço compartilhável.

### 5. De quebra: o gerador de URL assinada foi consertado

O `generateSignedUrl()` do `spacesService` (nunca usado até hoje) assinava
um `PutObjectCommand` — ou seja, a "URL temporária de leitura" que ele
prometia era na verdade uma URL de **escrita**: quem a recebesse poderia
sobrescrever o objeto. Se um dia alguém o tivesse usado para exibir
comprovantes, teria distribuído tokens de upload que nem funcionam para
ler. Agora assina `GetObjectCommand`, que é o que a documentação dele sempre
disse.

## Vizinho de cofre: os QR Codes Pix arquivados (2026-08-19)

O mesmo bucket privado guarda uma segunda família de objetos, na pasta
`qrcodes/` — o **PNG do QR Pix exatamente como foi gerado** em cada momento
em que dinheiro pediu para andar:

| Momento | Pasta / nome | Pointer no banco |
|---|---|---|
| Checkout (compra direta e carrinho; modo manual e Efí) | `qrcodes/pagamentos/compra-<compra_id>.png` | `pagamento_pix.qr_code_image_url` (é a **key**, apesar do nome) |
| Lote de repasse grupo→produtor/entregador | `qrcodes/repasses/lote-<lote_id>.png` | `grupo_repasse_lote.qr_code_key` (+ `qr_code_text`, o copia-e-cola do lote, que antes não era persistido) |

Por quê, se o copia-e-cola em texto já estava no banco e o QR é só a
renderização dele? Porque auditoria é "o que a pessoa viu", não "o que dá
para reconstruir": biblioteca de QR, chave do favorecido e código mudam; o
arquivo congelado não. O texto continua sendo o artefato canônico — a imagem
é a prova visual, e é **best-effort por desenho**: bucket fora do ar ou não
configurado vira `null` no pointer e um log `[PixQrArquivo] FALHA ...` —
nunca derruba o checkout nem o registro do repasse. Cada arquivamento bem
sucedido loga `[PixQrArquivo] QR arquivado para auditoria: ... key=...`.

Os mesmos princípios acima valem: key, não URL; leitura só pelo proxy
autenticado, com a mesma lista de convidados do comprovante correspondente;
cada leitura logada.

```
GET /auth/compras/:compraId/qrcode/arquivo          # comprador ou seller party
GET /auth/repasses-lote/:loteId/qrcode/arquivo      # produtor favorecido ou financeiro/visualizar
```

Os payloads só sinalizam a existência (`pix.qr_code_arquivado`,
`lote.qr_code_arquivado`); 404 quando não há arquivo. O que NÃO se arquiva:
o QR da tela de **pendências** do grupo (é um preview regenerado a cada
visita, com os mesmos insumos que o lote congela na hora do pagamento) e os
repasses da **plataforma** (`/financeiro`), que não geram QR nenhum — o admin
paga por Envio Pix da Efí ou registra o pagamento feito por fora.

Serviço: `API/src/services/marketplace/pixQrArquivoService.ts`. Migração:
`API/banco_de_dados/migracao_qrcode_auditoria.sql` (duas colunas novas no
lote; em `pagamento_pix` a coluna já existia, só ganha uso).

## Outras famílias no mesmo cofre

O mesmo padrão (key no banco, proxy autenticado com lista de convidados
própria, leitura logada) passou a valer para tudo que é documento e não
vitrine: recibo da postagem nos Correios (`frete_comprovante_imagem_id`,
`/auth/compras/:id/frete-comprovante/arquivo`), comprovante do reembolso
(`/reembolso-comprovante/arquivo`), nota fiscal do pedido
(`/nota-fiscal/arquivo`), comprovante da mensalidade
(`/auth/assinatura/comprovantes/:id/arquivo`), comprovante do repasse do
grupo (`/auth/repasses-lote/:loteId/comprovantes/:imagemId/arquivo`),
documentos da autorização de vendedor e da identidade (só moderação).

## O modelo mental para levar

> Arquivo público é **endereço**: quem tem o endereço, entra.
> Arquivo privado é **pedido**: quem quer ver, pede; alguém com a lista de
> convidados decide; e fica anotado quem entrou.

Tudo nesta mudança é consequência disso: a key em vez da URL (endereço
deixa de existir), o proxy (o pedido), comprador-ou-vendedor (a lista), o
log (a anotação) e o blob no front (a resposta não vira endereço de novo).

## Verificação feita (2026-08-04)

Testado ponta a ponta no dev, como Pedro (comprador):

- Upload de comprovante → linha de `imagem` com **key nua**, sem URL;
- Payload do pedido → `imagem_url` é o caminho do proxy (`/auth/...`);
- GET no proxy como comprador → 200, `image/png`, 695 bytes;
- GET no MESMO caminho logado como usuário de fora do pedido → **403**;
- UI ("Compras feitas" → 📎 Comprovante) → imagem renderizada de `blob:`;
- `tsc` da API e do front limpos; 96 testes do marketplace verdes.
