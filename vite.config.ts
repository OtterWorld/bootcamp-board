// Build config. The Supabase URL and publishable key come from exactly two variables,
// SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (a local .env file, or GitHub secrets in the
// deploy). They are compiled into the page; nothing else from the environment is.
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const URL_RE = /^https:\/\/[a-z0-9-]+\.supabase\.co$/;
const LOCAL_RE = /^http:\/\/127\.0\.0\.1:\d{2,5}$/; // only for the e2e test build
const KEY_RE = /^sb_publishable_[A-Za-z0-9_-]+$/;

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, '.', '');
  const e2e = mode === 'e2e';
  let url = String(env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  let key = String(env.SUPABASE_PUBLISHABLE_KEY ?? '').trim();

  if (/^sb_secret_/.test(key) || /service_role/.test(key)) {
    throw new Error('SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key (sb_publishable_...).');
  }
  const ok = (URL_RE.test(url) || (e2e && LOCAL_RE.test(url))) && KEY_RE.test(key);
  if (!ok && env.REQUIRE_SUPABASE === '1') {
    throw new Error('SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY are missing or malformed, refusing to build a disconnected site.');
  }
  if (!ok) { url = ''; key = ''; } // demo mode: saves in the browser only

  // The page may only talk to this exact Supabase project (Content-Security-Policy).
  // The dev server needs inline scripts and a websocket, so the policy applies to builds only.
  const csp: Plugin = {
    name: 'board-csp',
    transformIndexHtml(html) {
      if (command === 'serve') return html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '');
      return html.replace('__SUPABASE_URL__', url || "'none'");
    },
  };

  return {
    base: './',
    plugins: [react(), csp],
    define: {
      __BOARD_URL__: JSON.stringify(url),
      __BOARD_KEY__: JSON.stringify(key),
      __BOARD_LOCAL_OK__: JSON.stringify(e2e),
    },
    build: { outDir: 'dist', sourcemap: false, modulePreload: { polyfill: false }, assetsInlineLimit: 0 },
    server: { host: '127.0.0.1', port: 8080, strictPort: true },
    preview: { host: '127.0.0.1', port: 8080, strictPort: true },
  };
});
