import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import type { Plugin } from "vite";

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

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Debug: Show what environment variables are available during build
  console.log('🔍 [Vite Config] Mode:', mode);
  console.log('🔍 [Vite Config] VITE_TURNSTILE_SITE_KEY:', process.env.VITE_TURNSTILE_SITE_KEY?.substring(0, 20) + '...' || 'NOT SET');
  console.log('🔍 [Vite Config] VITE_API_URL:', process.env.VITE_API_URL || 'NOT SET');
  
  return {
  plugins: [vue(), tailwindcss(), semReloadAoVoltarDoSegundoPlano()],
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
