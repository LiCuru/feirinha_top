# Atualizar o link do Cloudflare Tunnel quando ele cair

> Os túneis `trycloudflare.com` (os gratuitos, sem nome fixo) mudam de endereço toda vez
> que sobem. Quando um link cai e você gera outro, é só trocar em UM lugar por túnel e
> recriar o container. Este arquivo é o passo a passo. (Para parar de depender disso: um
> túnel nomeado com `cloudflared tunnel create` tem domínio fixo e não muda.)
>
> São DOIS túneis independentes: o do **backend** (a API) e o do **app** (o frontend). Veja
> qual caiu e siga só a seção dele.

---

## 1. Caiu o túnel do BACKEND (a API)

É o endereço que o navegador usa para falar com a API.

**Onde trocar:** `frontend/.env.docker`, linha do `VITE_API_URL`.

```
VITE_API_URL=https://SEU-NOVO-TUNEL-DO-BACKEND.trycloudflare.com
```

**Recriar o container** (o `env_file` só é lido na criação, não no `restart`):

```bash
docker compose up -d frontend
```

**Conferir:** abrir o app no celular/navegador e fazer uma ação que chama a API (login, abrir
a feirinha). Se responder, pegou o link novo.

---

## 2. Caiu o túnel do APP (o frontend)

É o endereço que você abre no celular. Ele aparece no link de verificação de e-mail que a
API manda, então a API precisa conhecê-lo.

**Onde trocar:** `API/.env.docker`, linha do `FRONTEND_BASE_URL`.

```
FRONTEND_BASE_URL=https://SEU-NOVO-TUNEL-DO-APP.trycloudflare.com/
```

**Recriar o container da API** (o serviço no compose chama-se `server`, o container `api`):

```bash
docker compose up -d server
```

**Conferir:** pedir um e-mail de verificação e ver se o link dentro dele aponta para o
endereço novo do app.

---

## 3. O que NÃO precisa mudar (para não perder tempo procurando)

- **CORS.** Está em `PERMISSIVE_DEV_CORS=true` no `API/.env.docker`, então a API aceita
  qualquer origem na dev. Link de túnel mudar não mexe em CORS — ele olha a origem de QUEM
  chama (o app), não o endereço da própria API. (Se um dia desligar o modo permissivo, aí
  sim o link do app entra em `DEV_CORS_ALLOW_ORIGINS`.)
- **`ENDERECO_DE_REDE_DA_API=http://192.168.2.11:3000`** (`API/.env.docker`): é endereço de
  LAN para gerar URL de imagem, NÃO é o túnel. Deixa como está.
- **`frontend/.env`** tem um `VITE_API_URL` apontando para um IP de LAN (`192.168.2.x:3000`):
  é o modo LAN, usado quando se testa na rede local sem túnel. O setup de túnel usa o
  `.env.docker`, então o link do túnel vai no `.env.docker`, não aqui.

---

## 4. Resumo de uma linha

- Backend caiu → `VITE_API_URL` em `frontend/.env.docker` → `docker compose up -d frontend`.
- App caiu → `FRONTEND_BASE_URL` em `API/.env.docker` → `docker compose up -d server`.
- CORS e os endereços de LAN não se mexem.
