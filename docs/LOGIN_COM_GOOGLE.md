# Entrar com Google — como ligar (2026-09-04)

O código está pronto: botão oficial do Google na tela de login
(`frontend/src/components/GoogleLoginButton.vue`), `POST /auth/google` na API
(`GoogleAuthService` + `UserService.loginComProvedor`) e as páginas públicas
`/privacidade` e `/termos-de-uso` (`frontend/src/views/Privacidade.vue`).
O botão só aparece quando `VITE_GOOGLE_CLIENT_ID` está preenchido; a API só
aceita quando `GOOGLE_CLIENT_ID` está preenchido — os dois com o MESMO valor.

## Regras (o que o código faz)

- E-mail do Google **verificado** é obrigatório; senão recusa.
- Conta existente com o mesmo e-mail → entra nela. Cadastro por senha que
  nunca confirmou o e-mail → o Google prova a posse: marca como validado e entra.
- Conta inexistente → cria, já validada, sem senha (a pessoa cria senha
  depois em Segurança, se quiser). O nome do Google vira o nome de exibição.
- Sessão, vínculo com o aparelho, limitador de login, bloqueio por
  tentativas, 2FA (código por app ou e-mail) e o aceite dos termos são os
  mesmos do login por senha. A lente do grupo continua exigindo identidade
  aprovada — nada muda.
- Conta apagada ou bloqueada não entra.

## Passo a passo no Google Cloud

1. https://console.cloud.google.com → criar projeto (ex.: "Feirinha").
2. **APIs e serviços → Tela de permissão OAuth**: tipo *Externo*; nome do app,
   e-mail de suporte, e-mail do desenvolvedor. Escopos: só os básicos
   (`email`, `profile`, `openid`) — não há revisão do Google para esses.
3. **Domínios autorizados**: o domínio do app. Precisa estar verificado no
   Google Search Console (a mesma conta). Página inicial e link da política
   de privacidade nesse domínio: `https://SEU-DOMINIO/privacidade`.
4. **Credenciais → Criar credencial → ID do cliente OAuth**, tipo *Aplicativo
   da Web*. Em "Origens JavaScript autorizadas" coloque cada origem do front
   (ex.: `https://SEU-DOMINIO`, `http://localhost:5173`). Não precisa de URI
   de redirecionamento (o botão usa popup).
5. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`) para
   os dois lados, no arquivo que o seu jeito de rodar usa:
   - **Docker** (`docker compose up`, o caso da dev): `frontend/.env.docker`
     (`VITE_GOOGLE_CLIENT_ID=`) e `API/.env.docker` (`GOOGLE_CLIENT_ID=`).
     Depois `docker compose up -d --force-recreate server frontend` — um
     `restart` não relê o `env_file`.
   - **Sem Docker** (`pnpm dev` na máquina): `frontend/.env.development`, e a
     variável exportada no terminal que sobe a API (a API não carrega arquivo
     `.env` sozinha). Reinicie os dois processos.
   Em "Origens JavaScript autorizadas" vai só o endereço do FRONTEND
   (`http://localhost:5173` e, se for testar pelo túnel, o túnel do app, que
   muda a cada execução do trycloudflare); "URIs de redirecionamento" fica
   vazio, o botão usa popup.
6. Enquanto a tela de consentimento estiver em **modo de teste**, só os
   e-mails cadastrados em "Usuários de teste" (até 100) conseguem entrar —
   serve para a amiga e para o grupo. **Publicar** (botão "Publicar app")
   libera para qualquer pessoa; com só escopos básicos não há fila de revisão.

## A política de privacidade precisa estar publicada

`/privacidade` mostra a versão publicada em **/admin/termos** (grant
`compliance / gerenciar`). O rascunho está em `docs/TERMOS_E_PRIVACIDADE.md`:
preencha os campos entre colchetes (nome, e-mail de contato, cidade/estado) e
publique a política e os termos por lá. Sem versão publicada a página mostra
"ainda não foi publicada" — e o Google não aceita um link vazio.

## Testes

- API: `tests/services/googleAuth.test.ts` (verificador mockado; achar/criar/
  validar conta, recusas, login sem senha).
- Front: `GoogleLoginButton.test.ts`, `Privacidade.test.ts`.
