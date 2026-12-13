// Browser tests: the real built page in headless Chrome, talking to a local stand-in for
// Supabase (PGlite with the sql/ phases, behind a tiny copy of Supabase's /rest/v1/rpc API).
// The checks themselves are in e2e/browser-checks.js and run inside the page.
// Run: npm run test:e2e   (CHROME=/path/to/chrome to override)
import http from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { ROOT, setupSql, SUPABASE_ROLES } from './helpers.mjs';

const PORT = 8765, BASE = `http://127.0.0.1:${PORT}`, PASSWORD = 'correct horse battery staple';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(CHROME)) { console.log('SKIP: Chrome not found at ' + CHROME + ' (set CHROME=...)'); process.exit(0); }

// 1. Database
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(SUPABASE_ROLES);
await db.exec(setupSql());
await db.query('select board.set_password($1)', [PASSWORD]);
await db.exec('set role anon');                      // the API runs everything as the web role

// 2. The page: a real production build, pointed at the local server (the e2e mode is the only
//    one that accepts a http://127.0.0.1 address). The checks are added as one extra script.
const www = mkdtempSync(path.join(os.tmpdir(), 'board-e2e-'));
process.env.SUPABASE_URL = BASE;
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
process.env.REQUIRE_SUPABASE = '1';
await build({ root: ROOT, mode: 'e2e', logLevel: 'error', build: { outDir: www, emptyOutDir: true } });
const html = readFileSync(path.join(www, 'index.html'), 'utf8');
if (!html.includes('connect-src ' + BASE + ';')) throw new Error('CSP was not filled with the test address');
writeFileSync(path.join(www, 'index.html'), html.replace('</body>', '<script src="./e2e.js"></script></body>'));
writeFileSync(path.join(www, 'e2e.js'), readFileSync(new URL('./e2e/browser-checks.js', import.meta.url)));

// 3. Server: static files, /stats (traffic per function) and /rest/v1/rpc/<function>
const TYPES = { js: 'text/javascript', css: 'text/css', html: 'text/html' };
const stats = {}; let queue = Promise.resolve();
const RETURNS_TABLE = new Set(['board_sync']);
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c);
  req.on('end', () => queue = queue.then(async () => {
    if (req.method === 'GET') {
      if (req.url === '/stats') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(stats)); }
      const f = (req.url.split('?')[0].slice(1) || 'index.html');
      if (!/^(assets\/)?[\w.-]+$/.test(f)) { res.writeHead(404); return res.end(); }
      try {
        const b = readFileSync(path.join(www, f));
        res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] ?? 'application/octet-stream' }); return res.end(b);
      } catch { res.writeHead(404); return res.end(); }
    }
    const m = req.url.match(/^\/rest\/v1\/rpc\/(board_\w+)$/);
    if (!m || !req.headers.apikey) { res.writeHead(404); return res.end(); }
    const fn = m[1], args = JSON.parse(body || '{}'), keys = Object.keys(args);
    const vals = keys.map(k => args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]);
    const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
    let status = 200, out;
    try {
      const r = await db.query(RETURNS_TABLE.has(fn) ? `select * from public.${fn}(${list})` : `select public.${fn}(${list}) as r`, vals);
      out = JSON.stringify(RETURNS_TABLE.has(fn) ? r.rows : (r.rows[0].r ?? null));
    } catch (e) { status = 400; out = JSON.stringify({ code: 'P0001', message: e.message }); }
    const s = stats[fn] ??= { calls: 0, bytes: 0, maxBytes: 0, errors: 0 };
    s.calls++; s.bytes += out.length; s.maxBytes = Math.max(s.maxBytes, out.length); if (status !== 200) s.errors++;
    if (fn === 'board_sync' && status === 200 && JSON.parse(out).length === 0) s.emptyReplies = (s.emptyReplies || 0) + 1;
    res.writeHead(status, { 'content-type': 'application/json' }); res.end(out);
  }));
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));

// 4. Chrome runs the page with virtual time, then prints the final page, which holds the results.
const profile = mkdtempSync(path.join(os.tmpdir(), 'board-chrome-'));
const dom = await new Promise((resolve, reject) => execFile(CHROME,
  ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + profile, '--window-size=1400,1000',
   '--virtual-time-budget=500000', '--timeout=240000', '--dump-dom', BASE + '/'],
  { maxBuffer: 1 << 26, timeout: 600000 }, (e, out) => e && !out ? reject(e) : resolve(out)));
server.close(); rmSync(profile, { recursive: true, force: true }); rmSync(www, { recursive: true, force: true });

const m = dom.match(/<pre id="RESULT">([\s\S]*?)<\/pre>/);
const lines = (m ? m[1].replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&') : 'ERROR no results in the page').split('\n');
for (const l of lines) console.log(l);
if (m && !lines.includes('END')) lines.push('ERROR the page ran out of time before the last check');
const passed = lines.filter(l => l.startsWith('PASS')).length, failed = lines.filter(l => /^(FAIL|ERROR)/.test(l)).length;
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed || !passed ? 1 : 0;
