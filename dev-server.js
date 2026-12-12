// Local preview: node dev-server.js, then open http://localhost:8080
// Serves index.html, app.js and config.js (nothing else), and fills their
// placeholders from .env, the same way the GitHub deploy fills them from secrets.
// No dependencies; only this computer can connect (127.0.0.1).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');

const root = __dirname;
const env = {};
try {
  for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { console.log('No .env file: the page will run in demo mode (copy .env.example to .env).'); }

const url = env.SUPABASE_URL || '', key = env.SUPABASE_PUBLISHABLE_KEY || '';
if (/^sb_secret_/.test(key)) { console.error('Stop: .env holds a SECRET key. Use the publishable key.'); process.exit(1); }
if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) console.log('Warning: SUPABASE_URL should look like https://xxxx.supabase.co');
if (key && !/^sb_publishable_[\w-]+$/.test(key)) console.log('Warning: SUPABASE_PUBLISHABLE_KEY should start with sb_publishable_');

const files = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/config.js': 'config.js' };
http.createServer((req, res) => {
  const f = files[req.url.split('?')[0]];
  if (!f) { res.writeHead(404); return res.end('not found'); }
  let body = fs.readFileSync(path.join(root, f), 'utf8');
  if ((f === 'config.js' || f === 'index.html') && url && key) {   // same placeholders as the deploy
    body = body.split('__SUPABASE_URL__').join(url).split('__SUPABASE_PUBLISHABLE_KEY__').join(key);
  }
  res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html', 'cache-control': 'no-store' });
  res.end(body);
}).listen(8080, '127.0.0.1', () => console.log('Board running at http://localhost:8080 (' + (url && key ? 'connected to Supabase' : 'demo mode') + ')'));
