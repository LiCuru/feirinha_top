# Hash, salt e pepper na Feirinha — como o sistema guarda segredos

> Atualizado em 2026-09-10. Vale para senhas, tokens de sessão, tokens de
> redefinição de senha, tokens de confirmação de e-mail e códigos de 2FA.
> Todos os caminhos de arquivo são relativos a `API/`.

## 1. Os três conceitos em uma página

**Hash.** Uma função que transforma qualquer texto num "resumo" de tamanho fixo,
sem caminho de volta. `Senha-123` vira algo como `$argon2id$v=19$m=65536...`.
Guardar o hash em vez da senha significa que quem rouba o banco não ganha a
senha, só o resumo. Para descobrir a senha ele precisa **adivinhar**: testar
milhões de candidatas e comparar o resumo de cada uma. Todo o jogo de defesa
é tornar cada tentativa dessas cara.

**Salt.** Um valor aleatório, único por senha, misturado antes de calcular o
hash e guardado **junto com o hash**, em claro. Ele não é secreto. Sua função
é impedir dois atalhos do atacante:

- *Tabelas pré-calculadas (rainbow tables)*: sem salt, o hash de `123456` é o
  mesmo em qualquer sistema do mundo, então basta ter uma tabela pronta. Com
  salt, o hash de `123456` na Feirinha é diferente do hash de `123456` em
  qualquer outro lugar, e é diferente para cada usuária da Feirinha.
- *Ataque em lote*: sem salt, duas pessoas com a mesma senha têm o mesmo hash,
  e uma tentativa do atacante testa as duas de uma vez. Com salt, cada linha
  do banco exige o seu próprio esforço.

**Pepper.** Um segredo **global**, um só para o sistema inteiro, que **não fica
no banco**: mora numa variável de ambiente do servidor. Antes de calcular o
hash, a senha é combinada com o pepper. A consequência prática é a que
importa para nós: **um dump do banco, sozinho, não serve para nada**. Sem o
pepper, o atacante não consegue nem começar a adivinhar, porque não sabe o que
foi misturado à senha. Ele precisaria roubar o banco *e* o ambiente do
servidor, que são dois lugares diferentes, com defesas diferentes.

A analogia que funciona: o salt é o **número de série** gravado em cada
cadeado, visível, que obriga o ladrão a fabricar uma chave por cadeado. O
pepper é a **chave-mestra** que fica com o síndico, fora do prédio. Roubar
o prédio inteiro não abre cadeado nenhum sem ela.

## 2. Senhas de usuário

### 2.1 Onde

- Código: `src/services/auth/passwordService.ts`
- Tabela: `usuario_password` (coluna `senha_hash`, `VARCHAR(128)`), append-only:
  cada troca de senha é uma linha nova; a senha atual é a linha mais recente.
- Variável de ambiente: `PASSWORD_PEPPER`

### 2.2 O que é gravado

A coluna `senha_hash` aceita três formatos, e um **prefixo** diz qual é:

| Prefixo | O que é | Quando aparece |
|---|---|---|
| `a2p$` | Argon2id sobre `HMAC-SHA256(PASSWORD_PEPPER, senha)` | formato atual, ambiente com pepper |
| `a2$` | Argon2id direto sobre a senha | ambiente sem `PASSWORD_PEPPER` (ex.: banco de testes) |
| `$2a$` / `$2b$` | bcrypt, custo 10, sem pepper | linhas antigas, anteriores a 2026-09-10 |

O prefixo é necessário porque um hash Argon2 não carrega a informação "fui
feito com pepper ou sem". Sem ele, o sistema não saberia como verificar.

### 2.3 Como o hash é feito (`hashPassword`)

```
senha em claro
   │
   ├─ existe PASSWORD_PEPPER?  ── sim ──▶ HMAC-SHA256(pepper, senha) → 64 caracteres hex
   │                                           │
   └─ não ────────────────────────────────────▶│
                                               ▼
                                   Argon2id (64 MiB, 3 iterações, 4 threads)
                                   gera salt aleatório de 16 bytes, embute no resultado
                                               │
                                               ▼
                       "a2p$" + "$argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>"
```

Três detalhes de projeto:

1. **O salt é do Argon2.** A biblioteca gera 16 bytes aleatórios por chamada
   e os grava dentro da própria string, entre os `$`. Não existe coluna de
   salt no banco, e não deve existir: o formato padrão já resolve isso, e
   uma coluna separada só criaria chance de esquecer de usá-la.
2. **O pepper entra por HMAC, não por concatenação.** `HMAC-SHA256(pepper, senha)`
   é a forma padrão de "misturar um segredo a uma mensagem" sem as
   fraquezas de simplesmente colar um no outro. O resultado tem sempre 64
   caracteres, o que traz um bônus: o bcrypt antigo ignorava tudo depois do
   byte 72 da senha, sem avisar. Com o HMAC na frente, uma senha de 200
   caracteres é respeitada inteira.
3. **Argon2id em vez de bcrypt.** O Argon2id é *memory-hard*: cada tentativa
   exige 64 MiB de memória, o que anula a vantagem de placas de vídeo e ASICs,
   que têm milhares de núcleos mas pouca memória por núcleo. O bcrypt é só
   *CPU-hard* e sofre mais com hardware dedicado. Os parâmetros (64 MiB,
   t=3, p=4) são os mesmos usados nos tokens de sessão, para o custo de um
   login ser previsível na máquina do piloto.

### 2.4 Como a verificação funciona (`verifyPassword`)

Lê o prefixo e escolhe o caminho:

- `a2p$`: aplica o pepper do ambiente à senha digitada e chama
  `argon2.verify`. Se **não houver** `PASSWORD_PEPPER` no ambiente, a
  verificação retorna `false` e grava um erro claro no log. Isso é
  intencional: a alternativa, "tenta sem pepper", abriria a porta para um
  ambiente mal configurado aceitar senhas com um cálculo mais fraco.
- `a2$`: `argon2.verify` direto.
- bcrypt: `bcrypt.compare`, exatamente como antes.

A função nunca lança exceção: hash corrompido ou formato desconhecido vira
`false`. Comparações internas do Argon2 e do bcrypt são em tempo constante,
o que impede o atacante de medir o tempo da resposta para inferir quantos
bytes do hash "bateram".

### 2.5 Migração transparente (`atualizarFormatoSeNecessario`)

Hashes bcrypt antigos continuam valendo. O único momento em que o sistema
tem a senha em claro é o **login válido** (`verifyCredentials`). Ali, se a
linha atual está em formato antigo (bcrypt, ou `a2$` num ambiente que agora
tem pepper), o hash é recalculado no formato atual e a **mesma linha** é
atualizada. Não nasce linha nova de histórico: a regra "não repetir as
últimas 5 senhas" (`isPasswordReused`) não é consumida por uma simples troca
de formato. É best-effort: se a atualização falhar, o login segue normal e
o log registra.

### 2.6 O que isso muda contra cada ataque

| Ataque | Sem nada | Só salt | Salt + Argon2id | Salt + Argon2id + pepper |
|---|---|---|---|---|
| Rainbow table | funciona | inútil | inútil | inútil |
| Quebrar todas as senhas iguais de uma vez | funciona | uma por vez | uma por vez | uma por vez |
| Força bruta com GPU sobre um dump do banco | rápida | rápida | lenta (memória) | **impossível sem o pepper** |
| Dump do banco + ambiente do servidor roubados | — | — | lenta | lenta (volta ao caso anterior) |

A última linha é o limite honesto: o pepper protege contra o vazamento **do
banco**, que é o vazamento mais comum (backup mal guardado, SQL injection,
pendrive perdido). Se o atacante tem também o servidor, resta a lentidão do
Argon2id, que ainda é a melhor disponível.

## 3. Tokens de sessão

### 3.1 Onde

- Código: `src/services/auth/sessionServiceSecure.ts`
- Tabela: `sessao` (colunas `token` e `token_lookup`)
- Variável: `SESSION_TOKEN_PEPPER` (com `ARGON2_PEPPER` como reserva, se a
  primeira não existir)

### 3.2 O que é um token de sessão

Depois do login, o servidor gera **32 bytes aleatórios** (`crypto.randomBytes`)
e os entrega ao navegador em base64url. Esse valor é o que autentica cada
requisição seguinte (cabeçalho `Authorization: Bearer ...`). Quem tiver o
token "é" a pessoa, então ele recebe o mesmo cuidado de uma senha: **o banco
nunca guarda o token em claro**.

### 3.3 O que é gravado

Duas colunas, com papéis diferentes:

- `token`: `hmac256$` + `HMAC-SHA256("sessao-token-v1:" + SESSION_TOKEN_PEPPER, token)` em hex.
  É o segredo conferido a cada requisição, em tempo constante.
- `token_lookup`: `SHA-256(HMAC-SHA256(pepper, token))` em hex. É a chave de
  busca: o servidor calcula o valor do token recebido, acha a linha por um
  índice e só então confere o `token` daquela linha.

Nenhum dos dois usa Argon2, e isso é de propósito. Argon2 é lento para
atrapalhar quem tenta adivinhar um segredo fraco (senha). O token são 256
bits aleatórios: não há dicionário possível, então a conta rápida não é
fraqueza. Até 2026-11-22 o `token` era Argon2id (32 MiB, ~22 ms) refeito a
cada requisição autenticada; era o teto de pessoas simultâneas do servidor e
não protegia nada a mais, porque o `token_lookup` ao lado já era um hash
rápido do mesmo token.

Sessões abertas antes da troca ainda têm Argon2 em `token`. Elas são aceitas
uma vez pelo caminho antigo e regravadas em HMAC na hora, então ninguém
precisou entrar de novo. Como a sessão vive no máximo 30 dias, esse caminho
antigo pode ser apagado do código depois de 2026-12-22.

### 3.4 Por que o pepper importa mais ainda aqui

Um dump da tabela `sessao` com o pepper conhecido permite montar, no máximo,
uma lista de resumos de segredos aleatórios de 256 bits, que já é inútil.
Sem o pepper, nem isso. E há um efeito prático a lembrar: **trocar ou ligar o
`SESSION_TOKEN_PEPPER` invalida todas as sessões abertas**, porque o HMAC de
todos os tokens muda. Foi o que aconteceu em 2026-09-10 na dev. É coisa para
janela combinada.

## 4. Tokens de redefinição de senha

- Código: `src/services/auth/passwordResetService.ts`
- Tabela: `password_reset_token` (`token`, `expires_at`, `used_at`)
- Variável: `ARGON2_PEPPER`

Mesmo desenho das sessões: 32 bytes aleatórios vão para o e-mail da pessoa;
o banco guarda `argon2id(HMAC-SHA256(ARGON2_PEPPER, token))`, com salt
embutido. Diferenças: o token tem prazo (`expires_at`) e uso único
(`used_at`). O risco típico aqui é alguém com acesso ao banco **fabricar** um
pedido de redefinição para uma conta alheia; como o banco só tem o hash e o
pepper está fora, não dá para produzir o link válido a partir do banco.

## 5. Confirmação de e-mail

- Código: `src/services/auth/emailVerificationService.ts`
- Variável: `EMAIL_VERIFY_SECRET` (obrigatória: o serviço lança erro se faltar)

Aqui não há hash nem tabela. O link de confirmação carrega
`userId.expiração.assinatura`, e a assinatura é `HMAC-SHA256(EMAIL_VERIFY_SECRET, "userId.exp")`.
Quem não tem o segredo não consegue forjar um link válido, e um link
expirado é rejeitado pela data que ele mesmo carrega. É a mesma primitiva
HMAC do pepper, usada como **assinatura** em vez de como mistura.

## 6. Códigos de 2FA

- Código: `src/services/auth/twoFactorService.ts`

O segredo TOTP (o que gera os seis dígitos no aplicativo autenticador) não é
uma senha: precisa ser lido em claro para calcular o código, então não pode
ser hasheado. Os **códigos de backup**, esses sim, são guardados com bcrypt
(custo 10), um hash por código, porque só precisam ser comparados. Não levam
pepper hoje; é um ponto para revisar junto com a próxima rodada de segurança,
com a mesma técnica das senhas.

## 7. O que NÃO é segredo e usa hash simples

A **impressão digital do dispositivo** (`resolveDeviceDetailId`, em
`passwordService.ts`, e `deviceDetailService.ts`) é `SHA-256` de user agent,
tipo de aparelho, resolução e densidade de tela. Serve para reconhecer "o
mesmo celular de sempre" e alimentar a detecção de ameaças. Não há o que
adivinhar ali, então hash rápido é o correto; Argon2 seria custo sem ganho.

## 8. As variáveis de ambiente, uma a uma

| Variável | Lida em | Usada para | Se faltar |
|---|---|---|---|
| `PASSWORD_PEPPER` | `passwordService.ts` (`pepperDeSenha`) | HMAC da senha antes do Argon2id | senhas novas ficam `a2$` (sem pepper); senhas `a2p$` **param de verificar** |
| `SESSION_TOKEN_PEPPER` | `sessionServiceSecure.ts` (`getPepper`) | chave do HMAC do token de sessão (`token`) e do SHA-256 de busca (`token_lookup`) | cai para `ARGON2_PEPPER`; se nenhum, token sem pepper |
| `ARGON2_PEPPER` | `passwordResetService.ts` (`getPepper`); reserva das sessões | HMAC do token de redefinição | token sem pepper |
| `EMAIL_VERIFY_SECRET` | `emailVerificationService.ts` (`getSecret`) | assinatura HMAC do link de confirmação | **erro**: o serviço se recusa a gerar ou validar links |

Onde elas vivem:

- Dev nesta máquina: `API/.env.docker`, lido pelo `compose.yaml` (`env_file`).
  **Mudar o arquivo exige `docker compose up -d server`**; um `docker restart`
  não relê o `env_file`.
- Kubernetes (staging): `k8s/staging/api-deployment.yaml` puxa do secret
  `api-secrets` (chaves `password-pepper`, `session-token-pepper`, `argon2-pepper`).
- VPS: listadas em `docs/DEPLOY_VPS.md`, geradas com `openssl rand -base64 48`.
- Testes (`API/.env.test`): sem peppers, de propósito. A suíte
  `tests/services/passwordHash.test.ts` liga e desliga o pepper por dentro,
  para cobrir os dois caminhos.

Regras de guarda:

1. **Nunca no banco, nunca no repositório.** O valor do pepper só existe no
   ambiente do servidor e na cópia de emergência.
2. **Cópia fora da máquina.** Perder o `PASSWORD_PEPPER` significa que
   nenhuma senha `a2p$` verifica mais e ninguém entra. Não há recuperação:
   seria preciso forçar redefinição de senha para todo mundo. Guardar junto
   com a passphrase do backup do banco (`docs/BACKUP_DEV.md`), fora do PC.
3. **Rotação é evento.** Trocar `SESSION_TOKEN_PEPPER` desloga todos. Trocar
   `PASSWORD_PEPPER` exigiria manter o antigo para verificar e re-hashear no
   login, o que o código ainda não faz (só um pepper por vez). Se um dia for
   preciso, é uma sprint pequena: guardar a versão do pepper no prefixo
   (`a2p1$`, `a2p2$`) e aceitar os dois durante a transição.

## 9. Resumo em uma tabela

| Segredo | Aleatoriedade | Salt | Pepper | Algoritmo lento | Busca |
|---|---|---|---|---|---|
| Senha | escolhida pela pessoa | 16 B, embutido | `PASSWORD_PEPPER` via HMAC | Argon2id 64 MiB/t3/p4 | por usuário (linha mais recente) |
| Token de sessão | 32 B aleatórios | não há (o token já é aleatório) | `SESSION_TOKEN_PEPPER` via HMAC | HMAC-SHA256 | `token_lookup` = SHA-256 do apimentado |
| Token de redefinição | 32 B aleatórios | 16 B, embutido | `ARGON2_PEPPER` via HMAC | Argon2id | por usuário, com prazo e uso único |
| Link de e-mail | — | — | `EMAIL_VERIFY_SECRET` como assinatura | HMAC-SHA256 | dados no próprio link |
| Código de backup 2FA | 1 por código | embutido | nenhum (pendência) | bcrypt custo 10 | lista JSON por usuário |
| Impressão do dispositivo | — | — | — | SHA-256 (não é segredo) | por hash |

Se ficar uma única ideia: **o salt protege cada linha do banco de ser
atacada junto com as outras; o pepper protege o banco inteiro de ser atacado
sem o servidor; o Argon2id faz cada tentativa custar memória e tempo.** Os
três juntos são o que transforma "vazou o banco" de catástrofe em incidente.
