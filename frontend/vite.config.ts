import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Load env variables explicitly
  const env = loadEnv(mode, process.cwd(), '');
  
  return {
  plugins: [vue(), tailwindcss()],
  define: {
    // Explicitly define environment variables for build
    'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(
      process.env.VITE_TURNSTILE_SITE_KEY || env.VITE_TURNSTILE_SITE_KEY || '1x00000000000000000000AA'
    ),
  },
  server: {
    host: '0.0.0.0',       // Allow external connections (Docker/devices)
    port: 5173,            // Default Vite port
    strictPort: true,      // Fail if port is occupied
    // Allow dev access from localhost and LAN IP where browser connects
    // Add any additional hosts you use to access the dev server
    allowedHosts: [
      'localhost',
      '127.0.0.1',
      '192.168.2.3',
      'www.esquerdacompra.com',
      'esquerdacompra.com'
    ],
    // Make HMR WebSocket stable when running inside Docker
    hmr: {
      host: '192.168.2.3',   // Public host your browser uses to reach Vite
      clientPort: 5173,
      protocol: 'ws'
    }
  }
  }
});
