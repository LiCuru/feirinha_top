import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Debug: Show what environment variables are available during build
  console.log('🔍 [Vite Config] Mode:', mode);
  console.log('🔍 [Vite Config] VITE_TURNSTILE_SITE_KEY:', process.env.VITE_TURNSTILE_SITE_KEY?.substring(0, 20) + '...' || 'NOT SET');
  console.log('🔍 [Vite Config] VITE_API_URL:', process.env.VITE_API_URL || 'NOT SET');
  
  return {
  plugins: [vue(), tailwindcss()],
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
