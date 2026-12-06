import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import type { Plugin } from "vite";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// O cliente de HMR do Vite, quando o websocket cai, espera o servidor
// responder ao ping e faz `location.reload()`. No celular (Samsung/Android
// pelo túnel) o websocket cai toda vez que a aba vai para segundo plano —
// abrir a câmera/galeria para escolher uma foto — e, ao voltar, a página
// recarregava e o arquivo escolhido se perdia ("faz reload e não sobe a
// foto"). Este plugin reescreve esse trecho do cliente: se a queda veio de
// a aba ter estado oculta nos últimos 60 s, só
// reconecta silenciosamente; o reload continua para o caso real (servidor
// reiniciou com a página visível, no desktop). Só afeta o dev server — o
// build de produção não injeta cliente de HMR.
function semReloadAoVoltarDoSegundoPlano(): Plugin {
  const alvo = 'await waitForSuccessfulPing(url.href);\n          location.reload();'
  const troca = [
    'const __ocultaAoCair = document.visibilityState === "hidden" || Date.now() - __ultimaOculta < 60000;',
    'await waitForSuccessfulPing(url.href);',
    'if (__ocultaAoCair) { console.debug("[vite] reconectado ao voltar do segundo plano — sem reload."); transport.connect(createHMRHandler(handleMessage)); }',
    'else location.reload();',
  ].join('\n          ')
  // __ultimaOculta: quando a aba esteve oculta pela última vez (marcada ao
  // esconder E ao voltar). Janela de 60 s, não 5: no Android o socket pode cair
  // em silêncio no segundo plano e o cliente só perceber bem depois de voltar.
  const prologo = 'let __ultimaOculta = 0;\ndocument.addEventListener("visibilitychange", () => { __ultimaOculta = Date.now(); });\n'
  return {
    name: 'feirinha:sem-reload-ao-voltar-do-segundo-plano',
    apply: 'serve',
    enforce: 'post',
    transform(code, id) {
      if (!id.includes('vite/dist/client/client.mjs')) return null
      if (!code.includes(alvo)) {
        this.warn('trecho do cliente de HMR não encontrado — versão do Vite mudou? o reload ao voltar do segundo plano segue ativo.')
        return null
      }
      return { code: prologo + code.replace(alvo, troca), map: null }
    },
  }
}

// Prévia de link para robôs (WhatsApp, Telegram, Facebook, Google…) na dev.
// O app é uma SPA: o robô não executa JavaScript e veria só "Feirinha Top".
// Quando o User-Agent é de robô e o caminho é /produto/:id, /u/:slug ou
// /g/:slug, este middleware pede o HTML com as tags Open Graph à API
// (/previa/…) e devolve no lugar do index.html. Pessoas seguem para a SPA.
// No VPS quem faz isso é o Caddy (deploy/vps/Caddyfile, matcher @robos) —
// a lista de robôs aqui e lá precisa ser a mesma. Só no dev server: o build
// de produção não tem middleware.
const ROBOS_DE_PREVIA = /facebookexternalhit|facebookcatalog|WhatsApp|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|Pinterest|Googlebot|bingbot|DuckDuckBot|Applebot|SkypeUriPreview|Embedly|iframely|vkShare|Mastodon|Bluesky|Signal|redditbot/i
const CAMINHOS_DE_PREVIA = /^\/(produto|u|g)\/([^/?#]+)\/?(?:[?#].*)?$/
function previaDeLinkParaRobos(): Plugin {
  return {
    name: 'feirinha:previa-de-link-para-robos',
    apply: 'serve',
    configureServer(server) {
      // Endereço da API visto DE DENTRO do container do front (rede do
      // compose), não o do túnel — PREVIA_API_INTERNA em frontend/.env.docker.
      const apiInterna = (process.env.PREVIA_API_INTERNA || 'http://server:3000').replace(/\/+$/, '')
      server.middlewares.use(async (req, res, next) => {
        const ua = String(req.headers['user-agent'] ?? '')
        const url = req.url ?? ''
        // A foto carimbada da prévia (og:image) é pedida por qualquer
        // cliente — o WhatsApp baixando a imagem — então vai para a API
        // sem olhar o User-Agent.
        if (url.startsWith('/previa/imagem/')) {
          try {
            const r = await fetch(`${apiInterna}${url}`, { headers: { 'user-agent': ua }, redirect: 'manual' })
            if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
              res.statusCode = r.status
              res.setHeader('Location', r.headers.get('location') as string)
              res.end()
              return
            }
            const corpo = Buffer.from(await r.arrayBuffer())
            console.info(`[previa] imagem ${url} → ${r.status} ${corpo.length} bytes · UA: ${ua.slice(0, 40)}`)
            res.statusCode = r.status
            res.setHeader('Content-Type', r.headers.get('content-type') ?? 'application/octet-stream')
            res.setHeader('Cache-Control', r.headers.get('cache-control') ?? 'no-store')
            res.end(corpo)
          } catch (err) {
            console.warn('[previa] API indisponível para a imagem da prévia:', (err as Error)?.message)
            res.statusCode = 502
            res.end()
          }
          return
        }
        if (!ROBOS_DE_PREVIA.test(ua)) return next()
        const m = CAMINHOS_DE_PREVIA.exec(url)
        if (!m) return next()
        try {
          const r = await fetch(`${apiInterna}/previa/${m[1]}/${m[2]}`, { headers: { 'user-agent': ua } })
          const html = await r.text()
          console.info(`[previa] robô ${url} → ${r.status} · UA: ${ua.slice(0, 40)}`)
          res.statusCode = r.status
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('Cache-Control', r.headers.get('cache-control') ?? 'no-store')
          res.end(html)
        } catch (err) {
          console.warn('[previa] API indisponível para a prévia do link — robô recebe a SPA:', (err as Error)?.message)
          next()
        }
      })
    },
  }
}

// Versão do código (2026-11-28). Par de src/utils/paginaVelha.ts.
// O celular perde avisos do servidor de desenvolvimento quando a tela apaga
// (o websocket cai) — e o plugin acima, de propósito, não recarrega a página
// na volta. Resultado: a página segue com o código antigo e, ao abrir uma aba
// ainda não baixada, recebe o pedaço NOVO; as duas metades não se entendem e a
// tela abre vazia. Aqui o servidor conta cada mudança que manda às páginas
// (atualização a quente ou recarga, inclusive a de dependências refeitas) e
// publica o número em /__feirinha/versao; a página compara com o que aplicou
// e, se ficou para trás, recarrega na próxima troca de tela.
function versaoDoCodigo(): Plugin {
  return {
    name: 'feirinha:versao-do-codigo',
    apply: 'serve',
    configureServer(server) {
      const inicio = Date.now().toString(36) // muda a cada reinício do servidor
      let contador = 0
      const hot = server.environments.client.hot as unknown as { send: (...args: unknown[]) => void }
      const enviar = hot.send.bind(hot)
      hot.send = (...args: unknown[]) => {
        const tipo = (args[0] as { type?: string } | undefined)?.type
        if (tipo === 'update' || tipo === 'full-reload') contador++
        return enviar(...args)
      }
      server.middlewares.use('/__feirinha/versao', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify({ v: `${inicio}:${contador}` }))
      })
    },
  }
}

// Nome da instalação (2026-12-05). Par de src/utils/nomeDaFeirinha.ts, que
// cuida dos textos das telas. Aqui ficam os dois lugares que o navegador lê
// ANTES de o app rodar: o index.html (título e nome na tela inicial do iPhone)
// e o manifesto (nome do aplicativo instalado). Sem VITE_NOME_DA_FEIRINHA,
// nada muda: "Feirinha Top".
function nomeDaFeirinhaNosArquivosFixos(): Plugin {
  const PADRAO = 'Feirinha Top'
  const nome = (process.env.VITE_NOME_DA_FEIRINHA ?? '').trim().slice(0, 40) || PADRAO
  const emHtml = nome.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const manifesto = (bruto: string) => {
    const m = JSON.parse(bruto)
    m.name = nome
    m.short_name = nome
    return JSON.stringify(m, null, 2)
  }
  return {
    name: 'feirinha:nome-da-feirinha',
    transformIndexHtml(html) {
      return nome === PADRAO ? html : html.split(PADRAO).join(emHtml)
    },
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res, next) => {
        if (nome === PADRAO) return next()
        try {
          const corpo = manifesto(readFileSync(resolve(server.config.publicDir, 'manifest.webmanifest'), 'utf8'))
          res.setHeader('Content-Type', 'application/manifest+json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(corpo)
        } catch { next() }
      })
    },
    writeBundle(opcoes) {
      if (nome === PADRAO || !opcoes.dir) return
      const arquivo = resolve(opcoes.dir, 'manifest.webmanifest')
      if (existsSync(arquivo)) writeFileSync(arquivo, manifesto(readFileSync(arquivo, 'utf8')))
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Debug: Show what environment variables are available during build
  console.log('🔍 [Vite Config] Mode:', mode);
  console.log('🔍 [Vite Config] VITE_TURNSTILE_SITE_KEY:', process.env.VITE_TURNSTILE_SITE_KEY?.substring(0, 20) + '...' || 'NOT SET');
  console.log('🔍 [Vite Config] VITE_API_URL:', process.env.VITE_API_URL || 'NOT SET');
  
  return {
  plugins: [vue(), tailwindcss(), semReloadAoVoltarDoSegundoPlano(), versaoDoCodigo(), previaDeLinkParaRobos(), nomeDaFeirinhaNosArquivosFixos()],
  build: {
    // esbuild 0.28.0 trips on lowering native destructuring in the lazily-split
    // Mercado chunk under Vite's default 'modules' target; es2022 has native
    // destructuring so no lowering is attempted. (Revisit once esbuild >=0.28.1
    // is adopted — that override is scheduled to return on 2026-06-18.)
    target: 'es2022',
  },
  // Vite automatically loads VITE_ prefixed variables from process.env
  // Since we've removed .env files from git, it will ONLY use Docker ENV vars in production
  server: {
    host: '0.0.0.0',       // Allow external connections (Docker/devices)
    port: 5173,            // Default Vite port
    strictPort: true,      // Fail if port is occupied
    // Allow dev access from localhost and LAN IP where browser connects
    // Add any additional hosts you use to access the dev server
    allowedHosts: [
      'localhost',
      '127.0.0.1',
      '192.168.2.25',
      'www.esquerdacompra.com',
      'esquerdacompra.com',
      '.trycloudflare.com'
    ],
    // HMR: no pinned host/protocol — Vite's client infers both from how the
    // browser reached the page (ws:// on the LAN IP, wss:// through an https
    // tunnel). The old pin (ws://192.168.2.25) forced a PLAIN-ws websocket
    // from https tunnel pages — mixed content that demoted the page's
    // security state and silently killed PWA installability ("Instalar app"
    // never offered; Chrome's security panel showed "resources which are not
    // secure"). Bonus: hot-reload now works through the tunnel too, since
    // cloudflared forwards websockets.
    hmr: {}
  }
  }
});
