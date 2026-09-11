# Setting Up Local Development Environment

> Revisado em 2026-09-11: comandos trocados de `npm` para `pnpm` (workspace), acrescentada a variável `VITE_GOOGLE_CLIENT_ID` e o `.env.docker` usado pelo compose.

## Quick Start

1. Copy the development environment template:
```bash
cd frontend
cp .env.development.template .env.development
```

2. The `.env.development` file contains the Cloudflare test key (`1x00000000000000000000AA`) which will show "For testing only" - this is normal for local development.

3. Run the development server (from the repo root, after `pnpm run setup` — see `ONBOARDING.md`):
```bash
pnpm --filter ./frontend run dev
```

Optional: `VITE_GOOGLE_CLIENT_ID` (Google OAuth web client id) enables the "Entrar com Google" button; leave it empty to hide it. When running through `docker compose`, the frontend container reads `frontend/.env.docker` instead (template: `frontend/exemplo.env.docker`, with `VITE_API_URL` and optional `VITE_POSTHOG_KEY`).

## Using Real Cloudflare Keys Locally (Optional)

If you want to test without the "For testing only" message:

1. Create `.env.development` with your real Cloudflare Turnstile keys:
```
VITE_API_URL=http://localhost:3000
VITE_TURNSTILE_SITE_KEY=0x4AAAA... # Your real site key
```

2. Add `localhost` to your Cloudflare Turnstile site's allowed domains at:
   https://dash.cloudflare.com/?to=/:account/turnstile

3. Run `pnpm --filter ./frontend run dev`

## Important Notes

- `.env.development` is in `.gitignore` - your local keys won't be committed
- Production/staging keys are set via GitHub Secrets during Docker build
- Never commit real Cloudflare keys to the repository
