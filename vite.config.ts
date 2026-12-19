import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Política de docs/refinamento/CSP-PROPOSTA.md. Sem `frame-ancestors`, que o navegador
 * ignora (e reclama) quando a política vem por <meta>; essa diretiva só vale como cabeçalho HTTP.
 */
const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://generativelanguage.googleapis.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/**
 * Com VITE_CSP=1 injeta a política como <meta http-equiv> no index.html do build.
 * Só vale no `vite build`: o servidor de desenvolvimento injeta script inline (React Refresh)
 * e quebraria com `script-src 'self'`. Sem a variável, o HTML sai igual ao de sempre.
 */
function cspMeta(enabled: boolean): Plugin {
  return {
    name: 'humanity-csp-meta',
    apply: 'build',
    transformIndexHtml() {
      if (!enabled) return undefined;
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP_POLICY },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    cspMeta(loadEnv(mode, process.cwd(), 'VITE_').VITE_CSP === '1' || process.env.VITE_CSP === '1'),
  ],
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@google/genai')) {
            return 'vendor-genai';
          }
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) {
            return 'vendor-recharts';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
}));
