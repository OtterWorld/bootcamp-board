// Connection settings, fixed at build time by vite.config.ts from SUPABASE_URL and
// SUPABASE_PUBLISHABLE_KEY (GitHub secrets online, .env locally). Empty = demo mode.

const URL_RE = /^https:\/\/[a-z0-9-]+\.supabase\.co$/;
const LOCAL_RE = /^http:\/\/127\.0\.0\.1:\d{2,5}$/; // only in the e2e test build
const KEY_RE = /^sb_publishable_[A-Za-z0-9_-]+$/;

export const BASE = String(__BOARD_URL__ || '').trim().replace(/\/+$/, '');
export const KEY = String(__BOARD_KEY__ || '').trim();

const SECRET = /^sb_secret_/.test(KEY) || /service_role/.test(KEY);
export const ONLINE = !SECRET && (URL_RE.test(BASE) || (__BOARD_LOCAL_OK__ && LOCAL_RE.test(BASE))) && KEY_RE.test(KEY);

export const CONFIG_MSG = SECRET
  ? 'Stop: the build holds a SECRET key. Use the publishable key, and rotate the secret key in Supabase. The board stays in demo mode.'
  : !ONLINE && (BASE || KEY)
    ? 'The connection settings look wrong (the URL must look like https://xxxx.supabase.co, the key like sb_publishable_...). The board is in demo mode.'
    : !ONLINE
      ? 'Not connected: this build has no Supabase settings, so the board is in demo mode and saves in this browser only.'
      : '';
