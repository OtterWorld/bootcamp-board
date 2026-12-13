// Database tests: run the setup phases from ../sql/ in PGlite (Postgres compiled to
// WebAssembly, with pgcrypto) and check every rule of the four web functions.
// Run: cd tests && npm install && npm run test:db
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { setupSql, SUPABASE_ROLES as SUPA, SQL_DIR, PHASES } from "./helpers.mjs";

const sql = setupSql();
let pass = 0, failn = 0;
const ok = (name, cond, extra='') => { if (cond) pass++; else failn++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  -> ' + extra : '')); };

// all-or-nothing: a failure late in the script must leave nothing behind
{ const db0 = new PGlite({ extensions: { pgcrypto } }); await db0.exec(SUPA);
  let e0 = null; try { await db0.exec(sql.replace(/\ncommit;/, '\nselect 1/0;\ncommit;')); } catch (e) { e0 = e.message; }
  try { await db0.exec('rollback'); } catch {}
  const n = (await db0.query(`select count(*)::int n from pg_namespace where nspname = 'board'`)).rows[0].n;
  ok('failed install leaves nothing behind', e0 && n === 0, e0 + ' / board schema count ' + n); }

const db = new PGlite({ extensions: { pgcrypto } });
const err = async (q, p=[]) => { try { await db.query(q, p); return null; } catch (e) { return e.message; } };
const one = async (q, p=[]) => (await db.query(q, p)).rows[0];
await db.exec(SUPA);
await db.exec(sql);  ok('script runs', true);
{ let e2 = null; try { await db.exec(sql); } catch (e) { e2 = e.message; } try { await db.exec('rollback'); } catch {}
  ok('second run stops at already exists', /already exists/.test(e2 || ''), e2); }
ok('short password refused', /12 to 200/.test(await err(`select board.set_password('short')`)));
await db.query(`select board.set_password('correct horse battery staple')`);
// Fix 11 on top of an installed database: safe to run again, the web key can still save, and an
// older fix (10) can no longer put back the board_save without conflict checks.
{ const run = async file => { try { await db.exec(readFileSync(path.join(SQL_DIR, file), 'utf8')); return null; } catch (e) { try { await db.exec('rollback'); } catch {} return e.message; } };
  const e11 = await run('11-save-conflicts.sql');
  const r = await one(`select exists (select 1 from pg_indexes where schemaname = 'board' and indexname = 'docs_rev') ix,
                              has_function_privilege('anon', 'public.board_save(text, jsonb)', 'execute') g,
                              pg_get_function_result('public.board_save(text, jsonb)'::regprocedure) t`);
  ok('fix 11 runs on an installed database, grants kept, reply is JSON', !e11 && r.ix && r.g && r.t === 'jsonb', e11 || JSON.stringify(r));
  const e10 = await run('10-tune-sync.sql');
  ok('older fix 10 refused after fix 11', /return type/.test(e10 || ''), e10);
  ok('...and board_save still replies with JSON', (await one(`select pg_get_function_result('public.board_save(text, jsonb)'::regprocedure) t`)).t === 'jsonb');
  // Fix 12 (goal builder picks) is older than this install, which already has fix 13: refused.
  const e12 = await run('12-goal-blocks.sql');
  const c12 = await one(`select board.clean('g/test', '{"t": "Host firewall", "o": 3, "s": 4, "bl": ["s-firewall", "fw-bots"]}')::text c`);
  ok('fix 12 refused on an install that has fix 13, picks still kept', /fix 13 is already in/.test(e12 || '') && c12.c === '{"o": 3, "s": 4, "t": "Host firewall", "bl": ["s-firewall", "fw-bots"]}', e12 || c12.c);
  // Fix 13 (fun check) on top: runs, keeps fn on a done goal, and fix 12 can no longer undo it.
  const e13 = await run('13-fun-check.sql');
  const c13 = await one(`select board.clean('g/test', '{"t": "Phishing quiz", "o": 2, "s": 2, "p": "shown", "v": 1, "d": "2026-12-20", "fn": 1}')::text c`);
  ok('fix 13 runs on an installed database and keeps the answer', !e13 && c13.c === '{"d": "2026-12-20", "o": 2, "p": "shown", "s": 2, "t": "Phishing quiz", "v": 1, "fn": 1}', e13 || c13.c);
  const e12b = await run('12-goal-blocks.sql');
  ok('older fix 12 refused after fix 13', /fix 13 is already in/.test(e12b || ''), e12b);
  const c13b = await one(`select board.clean('g/test', '{"t": "x", "o": 2, "s": 2, "p": "shown", "v": 1, "fn": 3}')::text c`);
  ok('...and the answer is still kept', /"fn": 3/.test(c13b.c), c13b.c);
  const body = (f, fn = 'board.clean(') => { const t = readFileSync(path.join(SQL_DIR, f), 'utf8'); const i = t.indexOf('function ' + fn); return i < 0 ? 'missing ' + fn : t.slice(i, t.indexOf('end $$;', i)); };
  ok('fix 13 restates board.clean exactly as phase 2 has it', body('13-fun-check.sql') === body('2-checks.sql'));
  // Fix 14 (three signed-in devices): runs twice, board_logout gets its new reply and keeps the
  // web key's permission, and fix 7 can no longer put back the old board_login.
  const e14 = await run('14-session-limit.sql'), e14b = await run('14-session-limit.sql');
  const r14 = await one(`select has_function_privilege('anon', 'public.board_logout(text, boolean)', 'execute') g,
                                pg_get_function_result('public.board_logout(text, boolean)'::regprocedure) t`);
  ok('fix 14 runs twice on an installed database, web key can still sign out', !e14 && !e14b && r14.g && r14.t === 'integer', e14 || e14b || JSON.stringify(r14));
  const e7 = await run('7-fix-login.sql');
  ok('older fix 7 refused after fix 14', /fix 14 is already in/.test(e7 || ''), e7);
  ok('fix 14 restates board_login and board_logout exactly as phase 4 has them',
     ['public.board_login(', 'public.board_logout('].every(fn => body('14-session-limit.sql', fn) === body('4-web-functions.sql', fn))); }
const fns = (await db.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1`)).rows.map(r => r.proname);
ok('public schema holds only the four web functions', JSON.stringify(fns) === JSON.stringify(['board_login','board_logout','board_save','board_sync']), fns.join(','));

await db.exec('set role authenticated');
ok('authenticated role cannot reach board schema', /permission denied for schema board/.test(await err('select * from board.sessions')));
await db.exec('reset role; set role anon');
ok('anon cannot reach board schema tables', /permission denied for schema board/.test(await err('select * from board.docs')));
ok('anon cannot read the password hash', /permission denied/.test(await err('select * from board.secret')));
ok('anon cannot set the password', /permission denied/.test(await err(`select board.set_password('x123456789012')`)));
ok('anon cannot call internal helpers', /permission denied/.test(await err(`select board.clean('m','{}')`)));

ok('wrong password gives no token', (await one(`select public.board_login('wrong password here', false) t`)).t === null);
const tok = (await one(`select public.board_login('correct horse battery staple', true) t`)).t;
ok('right password gives 48-hex token', /^[0-9a-f]{48}$/.test(tok));
ok('fake token refused', /bad session/.test(await err(`select * from public.board_sync($1, 0)`, ['f'.repeat(48)])));
ok('missing token refused', /bad session/.test(await err(`select * from public.board_sync(null, 0)`)));
{ // a fresh "keep me signed in" session is checked without writing to it (same row version)
  await db.exec('reset role');
  const before = (await one(`select xmin::text x, expires::text e from board.sessions`));
  await db.exec('set role anon');
  await db.query(`select * from public.board_sync($1, 0)`, [tok]); await db.query(`select * from public.board_sync($1, 5)`, [tok]);
  await db.exec('reset role');
  const after = (await one(`select xmin::text x, expires::text e from board.sessions`));
  await db.exec('set role anon');
  ok('checking a fresh session writes nothing', before.x === after.x && before.e === after.e, JSON.stringify([before, after])); }

const saveMany = items => err(`select public.board_save($1, $2::jsonb)`, [tok, JSON.stringify(items)]);
const put = (path, data) => saveMany([[path, data]]);
const del = path => saveMany([[path, null]]);
ok('valid card saved', (await put('c/a1', { t: 'Set up lab', o: 1, k: 'linux', s: 'M', sp: 1, q: 5, junk: 'x'.repeat(50) })) === null);
const saved = (await one(`select data from public.board_sync($1, 0) where path = 'c/a1'`, [tok])).data;
ok('unknown keys stripped, defaults compacted', JSON.stringify(saved) === JSON.stringify({ k: 'linux', o: 1, q: 5, s: 'M', t: 'Set up lab', sp: 1 }), JSON.stringify(saved));
ok('title over 100 refused', /too long/.test(await put('c/a2', { t: 'x'.repeat(101), o: 1 })));
ok('empty title refused', /required/.test(await put('c/a2', { t: '   ', o: 1 })));
ok('unknown member refused', /unknown member/.test(await put('c/a2', { t: 'x', o: 4 })));
ok('4th member profile refused', /bad path/.test(await put('p/4', { r: 'x' })));
ok('unknown path refused', /bad path/.test(await put('x/1', {})));
ok('control character refused', /unusual/.test(await put('c/a2', { t: 'a\u0007b', o: 1 })));
ok('text-direction trick refused', /unusual/.test(await put('c/a2', { t: 'invoice\u202efdp.exe', o: 1 })));
ok('line break in one-line title refused', /unusual/.test(await put('c/a2', { t: 'a\nb', o: 1 })));
ok('line break in notes allowed', (await put('c/a2', { t: 'ok', n: 'line1\nline2', o: 1 })) === null);
ok('proof pending without proof refused', /proof/.test(await put('c/a3', { t: 'x', o: 1, c: 2 })));
ok('done without verifier refused', /teammate/.test(await put('c/a3', { t: 'x', o: 1, c: 3, p: 'link' })));
ok('done verified by owner refused', /teammate/.test(await put('c/a3', { t: 'x', o: 1, c: 3, p: 'link', v: 1 })));
ok('done verified by teammate accepted', (await put('c/a3', { t: 'x', o: 1, c: 3, p: 'link', v: 2, d: '2026-12-12' })) === null);
ok('impossible date refused', /bad value/.test(await put('c/a4', { t: 'x', o: 1, c: 3, p: 'l', v: 2, d: '2026-02-31' })));
ok('fractional number refused', /bad value/.test(await put('c/a4', { t: 'x', o: 1, q: 1.5 })));
ok('javascript: link refused', /https/.test(await put('t/b1', { n: 'Nmap', o: 1, l: [['javascript:alert(1)']] })));
ok('link over 300 characters refused', /https/.test(await put('t/b1', { n: 'Nmap', o: 1, l: [['https://x.io/' + 'a'.repeat(300)]] })));
ok('6 links refused', /up to 5/.test(await put('t/b1', { n: 'Nmap', o: 1, l: Array(6).fill(['https://nmap.org']) })));
ok('valid technology saved', (await put('t/b1', { n: 'Nmap', o: 1, l: [['https://nmap.org', 'Docs'], ['https://x.io']], c: ['I can scan', 'I can read output'], d: 255 })) === null);
const t1 = (await one(`select data from public.board_sync($1, 0) where path = 't/b1'`, [tok])).data;
ok('capability bits trimmed to real capabilities', t1.d === 3, JSON.stringify(t1));
for (let i = 2; i <= 20; i++) await put('t/b' + i, { n: 'T' + i, o: 1 });
ok('21st technology for one person refused', /up to 20/.test(await put('t/b21', { n: 'T21', o: 1 })));
ok('other person can still add technology', (await put('t/b21', { n: 'T21', o: 2 })) === null);
ok('sprint length 10 refused', /bad value/.test(await put('m', { n: 1, l: 10, s: '2026-12-12' })));
ok('sprint saved', (await put('m', { n: 1, l: 14, s: '2026-12-12' })) === null);

// goals, probes, library skill ids
const get = async path => (await one(`select data from public.board_sync($1, 0) where path = $2`, [tok, path]))?.data;
ok('card with library skill id and goal link saved', (await put('c/k1', { t: 'x', o: 1, k: 'w-top10', gl: 'g1' })) === null
  && JSON.stringify(await get('c/k1')) === '{"k":"w-top10","o":1,"t":"x","gl":"g1"}', JSON.stringify(await get('c/k1')));
ok('card skill id with spaces refused', /bad value/.test(await put('c/k2', { t: 'x', o: 1, k: 'w top10' })));
ok('card goal link with odd characters refused', /bad value/.test(await put('c/k2', { t: 'x', o: 1, gl: 'g/1' })));
ok('valid goal saved, duplicate skills merged', (await put('g/g1', { t: 'Harden SSH', o: 3, w: 'Key-only login', k: ['s-ssh', 's-ssh', 's-f2b'], u: '2026-12-31', junk: 1 })) === null
  && JSON.stringify(await get('g/g1')) === '{"k":["s-ssh","s-f2b"],"o":3,"t":"Harden SSH","u":"2026-12-31","w":"Key-only login"}', JSON.stringify(await get('g/g1')));
ok('goal without owner refused', /unknown member/.test(await put('g/g2', { t: 'x' })));
ok('goal with 7 skills refused', /up to 6/.test(await put('g/g2', { t: 'x', o: 1, k: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })));
ok('goal skill that is not a library id refused', /bad value/.test(await put('g/g2', { t: 'x', o: 1, k: ['<b>'] })));
ok('goal in proof without proof refused', /proof/.test(await put('g/g2', { t: 'x', o: 1, s: 1 })));
ok('goal done verified by owner refused', /teammate/.test(await put('g/g2', { t: 'x', o: 1, s: 2, p: 'link', v: 1 })));
ok('goal done verified by teammate accepted', (await put('g/g2', { t: 'x', o: 1, s: 2, p: 'link', v: 2, d: '2026-12-13' })) === null);
ok('dropped goal needs no proof, done date dropped', (await put('g/g3', { t: 'x', o: 1, s: 3, d: '2026-12-13' })) === null
  && JSON.stringify(await get('g/g3')) === '{"o":1,"s":3,"t":"x"}', JSON.stringify(await get('g/g3')));
// short goals: drafts, steps, measure, check-ins (spec/short-goals)
ok('draft goal keeps its planned steps (blank ones dropped)', (await put('g/d1', { t: 'Bandit 0-10', o: 2, s: 4, st: ['Level 0', '  ', 'Level 1'], hl: 1 })) === null
  && JSON.stringify(await get('g/d1')) === '{"o":2,"s":4,"t":"Bandit 0-10","st":["Level 0","Level 1"]}', JSON.stringify(await get('g/d1')));
ok('active goal drops planned steps', (await put('g/d2', { t: 'x', o: 2, st: ['a'], sd: '2026-12-13', u: '2026-12-20' })) === null
  && JSON.stringify(await get('g/d2')) === '{"o":2,"t":"x","u":"2026-12-20","sd":"2026-12-13"}', JSON.stringify(await get('g/d2')));
ok('6 planned steps refused', /up to 5 steps/.test(await put('g/d3', { t: 'x', o: 2, s: 4, st: ['1', '2', '3', '4', '5', '6'] })));
ok('step over 100 characters refused', /too long/.test(await put('g/d3', { t: 'x', o: 2, s: 4, st: ['x'.repeat(101)] })));
ok('status 5 refused', /bad value/.test(await put('g/d3', { t: 'x', o: 2, s: 5 })));
ok('measure without target refused', /baseline/.test(await put('g/d3', { t: 'x', o: 2, ml: 'levels', mb: 0 })));
ok('measure with equal baseline and target refused', /baseline/.test(await put('g/d3', { t: 'x', o: 2, ml: 'levels', mb: 3, mt: 3 })));
ok('negative measure value refused', /bad value/.test(await put('g/d3', { t: 'x', o: 2, ml: 'levels', mb: -1, mt: 3 })));
ok('check-in stored: current value, health, date', (await put('g/d3', { t: 'x', o: 2, ml: 'levels', mb: 0, mt: 10, mc: 4, hl: 1, ck: '2026-12-15' })) === null
  && JSON.stringify(await get('g/d3')) === '{"o":2,"t":"x","ck":"2026-12-15","hl":1,"mb":0,"mc":4,"ml":"levels","mt":10}', JSON.stringify(await get('g/d3')));
ok('numbers without a measure label dropped', (await put('g/d4', { t: 'x', o: 2, mb: 1, mt: 2, mc: 1 })) === null && JSON.stringify(await get('g/d4')) === '{"o":2,"t":"x"}');
ok('health dropped on a done goal', (await put('g/d4', { t: 'x', o: 2, s: 2, p: 'link', v: 1, hl: 2 })) === null && !('hl' in await get('g/d4')));
// goal builder picks (fix 12, spec/short-goals/motivation.md): the skill, then up to three block ids
ok('builder picks kept on a draft', (await put('g/b1', { t: 'Host firewall', o: 3, s: 4, bl: ['s-firewall', 'fw-bots'] })) === null
  && JSON.stringify((await get('g/b1')).bl) === '["s-firewall","fw-bots"]', JSON.stringify(await get('g/b1')));
ok('...and on an active and a done goal', (await put('g/b2', { t: 'x', o: 3, bl: ['s-ssh', 'ssh-bots', 'ssh-red', 'ssh-scan'] })) === null
  && (await get('g/b2')).bl.length === 4 && (await put('g/b3', { t: 'x', o: 3, s: 2, p: 'link', v: 1, bl: ['s-ssh'] })) === null
  && JSON.stringify((await get('g/b3')).bl) === '["s-ssh"]');
ok('empty picks left out', (await put('g/b4', { t: 'x', o: 3, bl: [] })) === null && !('bl' in await get('g/b4')));
ok('picks that are not a list refused', /bad value/.test(await put('g/b5', { t: 'x', o: 3, bl: 's-ssh' })));
ok('5 picks refused', /up to 4/.test(await put('g/b5', { t: 'x', o: 3, bl: ['a', 'b', 'c', 'd', 'e'] })));
ok('a pick with odd characters refused', /bad value/.test(await put('g/b5', { t: 'x', o: 3, bl: ['s-ssh', 'Fw_Ports'] })));
ok('a pick that is not text refused', /bad value/.test(await put('g/b5', { t: 'x', o: 3, bl: ['s-ssh', 3] })));
ok('a pick listed twice refused', /twice/.test(await put('g/b5', { t: 'x', o: 3, bl: ['s-ssh', 'ssh-red', 'ssh-red'] })));
// fun check (fix 13, spec/short-goals/motivation.md §11): kept on done goals only
ok('fun answer kept on a done goal', (await put('g/f1', { t: 'x', o: 2, s: 2, p: 'shown', v: 1, fn: 1 })) === null
  && (await get('g/f1')).fn === 1, JSON.stringify(await get('g/f1')));
ok('...all three answers allowed', (await put('g/f1', { t: 'x', o: 2, s: 2, p: 'shown', v: 1, fn: 3 })) === null && (await get('g/f1')).fn === 3);
ok('fun answer dropped on an active, a draft and a dropped goal', (await put('g/f2', { t: 'x', o: 2, fn: 1 })) === null && !('fn' in await get('g/f2'))
  && (await put('g/f3', { t: 'x', o: 2, s: 4, fn: 2 })) === null && !('fn' in await get('g/f3'))
  && (await put('g/f4', { t: 'x', o: 2, s: 3, fn: 3 })) === null && !('fn' in await get('g/f4')));
ok('fun answer 0 refused', /bad value/.test(await put('g/f5', { t: 'x', o: 2, s: 2, p: 'shown', v: 1, fn: 0 })));
ok('fun answer 4 refused', /bad value/.test(await put('g/f5', { t: 'x', o: 2, s: 2, p: 'shown', v: 1, fn: 4 })));
ok('fun answer as text refused', /bad value/.test(await put('g/f5', { t: 'x', o: 2, s: 2, p: 'shown', v: 1, fn: '1' })));
ok('a bad fun answer is refused on an active goal too', /bad value/.test(await put('g/f5', { t: 'x', o: 2, fn: 9 })));
ok('valid probe saved', (await put('q/q1', { t: 'Which pentest cert fits a developer?', o: 1, h: 3, k: ['o-method'] })) === null);
ok('probe question over 150 refused', /too long/.test(await put('q/q2', { t: 'x'.repeat(151), o: 1 })));
ok('probe time box over 40 hours refused', /bad value/.test(await put('q/q2', { t: 'x', o: 1, h: 41 })));
ok('closed probe without finding refused', /finding/.test(await put('q/q2', { t: 'x', o: 1, s: 1, r: 1 })));
ok('closed probe without outcome refused', /finding/.test(await put('q/q2', { t: 'x', o: 1, s: 1, f: 'learned' })));
ok('closed probe saved', (await put('q/q2', { t: 'x', o: 1, s: 1, f: 'learned', r: 3, d: '2026-12-13' })) === null);
ok('open probe drops outcome and date', (await put('q/q3', { t: 'x', o: 2, r: 2, d: '2026-12-13' })) === null
  && JSON.stringify(await get('q/q3')) === '{"o":2,"t":"x"}', JSON.stringify(await get('q/q3')));

const rev0 = Number((await one(`select max(rev) r from public.board_sync($1, 0)`, [tok])).r);
ok('batch with one bad item rejected', /too long/.test(await saveMany([['c/m1', { t: 'ok', o: 1 }], ['c/m2', { t: 'x'.repeat(200), o: 1 }]])));
ok('...and nothing from it saved', (await db.query(`select * from public.board_sync($1, $2)`, [tok, rev0])).rows.length === 0);
ok('delete accepted', (await del('c/a1')) === null);
const delta = (await db.query(`select path, data from public.board_sync($1, $2)`, [tok, rev0])).rows;
ok('delta after delete holds only the deletion marker', delta.length === 1 && delta[0].path === 'c/a1' && delta[0].data === null, JSON.stringify(delta));
ok('full sync leaves deleted items out', !(await db.query(`select path from public.board_sync($1, 0)`, [tok])).rows.some(r => r.path === 'c/a1'));
ok('deleting sprint settings refused', /bad path/.test(await del('m')));
ok('sprint settings cannot be deleted', (await db.query(`select path from public.board_sync($1, 0) where path = 'm'`, [tok])).rows.length === 1);
ok('goal and probe can be deleted', (await saveMany([['g/g3', null], ['q/q3', null]])) === null && !(await get('g/g3')) && !(await get('q/q3')));

ok('batch of 51 refused', /bad value/.test(await saveMany(Array(51).fill(['c/z', { t: 'x', o: 1 }]))));
ok('batch of 50 accepted', (await saveMany(Array.from({ length: 50 }, (_, i) => ['c/z' + i, { t: 'x', o: 1 }]))) === null);
// spec/sync: bases, conflicts, no-op saves and replies
{ const reply = async items => (await one(`select public.board_save($1, $2::jsonb) r`, [tok, JSON.stringify(items)])).r;
  const rows = async () => (await db.query(`select path, data, rev from public.board_sync($1, 1)`, [tok])).rows;
  const row = async p => (await rows()).find(x => x.path === p);
  const r1 = (await reply([['c/s1', { t: 'one', o: 1 }, 0]]))['c/s1'];
  ok('base 0 on a new path: saved, reply gives its revision', r1 > 0 && Number((await row('c/s1')).rev) === r1, r1);
  const r2 = (await reply([['c/s1', { t: 'two', o: 1 }, r1]]))['c/s1'];
  ok('matching base: saved with a higher revision', r2 > r1 && (await row('c/s1')).data.t === 'two', r2);
  const e3 = await saveMany([['c/s1', { t: 'three', o: 1 }, r1], ['c/s2', { t: 'x', o: 1 }, 0]]);
  ok('stale base: conflict names the path and current revision', e3 === 'conflict: c/s1 ' + r2, e3);
  ok('...and nothing in the batch is saved', (await row('c/s1')).data.t === 'two' && !(await row('c/s2')));
  ok('base 0 on an existing item: conflict', /^conflict: c\/s1 \d+$/.test(await saveMany([['c/s1', { t: 'new', o: 1 }, 0]]) || ''));
  const same = await reply([['c/s1', { t: 'two', o: 1 }, r1]]);
  ok('identical record with an old base: accepted, revision unchanged', same['c/s1'] === r2 && Number((await row('c/s1')).rev) === r2, JSON.stringify(same));
  ok('delete with a stale base: conflict', /^conflict: c\/s1 /.test(await saveMany([['c/s1', null, r1]]) || '') && (await row('c/s1')).data);
  const r3 = (await reply([['c/s1', null, r2]]))['c/s1'];
  ok('delete with the current base: deleted', r3 > r2 && (await row('c/s1')).data === null, r3);
  ok('editing an item deleted meanwhile: conflict marked deleted', (await saveMany([['c/s1', { t: 'back', o: 1 }, r2]])) === 'conflict: c/s1 ' + r3 + ' deleted');
  ok('deleting an already deleted item: accepted, same revision', (await reply([['c/s1', null, r1]]))['c/s1'] === r3);
  ok('deleting a path that never existed: accepted, revision 0', (await reply([['c/never', null, 7]]))['c/never'] === 0);
  ok('base on a path with no row at all: conflict marked deleted', (await saveMany([['c/gone', { t: 'x', o: 1 }, 42]])) === 'conflict: c/gone 0 deleted');
  ok('re-creating a deleted item from its delete revision: saved', (await reply([['c/s1', { t: 'back', o: 1 }, r3]]))['c/s1'] > r3);
  const nb = await reply([['c/s3', { t: 'x', o: 1 }], ['c/s3b', { t: 'y', o: 1 }, null]]);
  ok('items without a base: saved as before, reply lists them', nb['c/s3'] > 0 && nb['c/s3b'] > nb['c/s3'], JSON.stringify(nb));
  ok('negative base refused', /bad value/.test(await saveMany([['c/s3', { t: 'z', o: 1 }, -1]]) || ''));
  ok('fractional base refused', /bad value/.test(await saveMany([['c/s3', { t: 'z', o: 1 }, 1.5]]) || ''));
  ok('text base refused', /bad value/.test(await saveMany([['c/s3', { t: 'z', o: 1 }, '3']]) || ''));
  ok('same path twice with the same base: the second conflicts', /^conflict: c\/s4 /.test(await saveMany([['c/s4', { t: 'a', o: 1 }, 0], ['c/s4', { t: 'b', o: 1 }, 0]]) || '') && !(await row('c/s4')));
  await saveMany([['c/s1', null], ['c/s3', null], ['c/s3b', null]]); }
ok('item that is not [path, record] refused', /bad path/.test(await saveMany([{ p: 'c/q' }])));
ok('sprint numbers stored clean', (await put('m', { n: 2.0, l: 14, s: '2026-12-12' })) === null && JSON.stringify((await one(`select data from public.board_sync($1, 0) where path = 'm'`, [tok])).data) === '{"l":14,"n":2,"s":"2026-12-12"}');
ok('retro demo kind left out', (await put('r/r1', { k: 0, t: 'hello', w: 1 })) === null && JSON.stringify((await one(`select data from public.board_sync($1, 0) where path = 'r/r1'`, [tok])).data) === '{"t":"hello","w":1}');
await db.exec('reset role');
await db.exec(`update board.docs set saved_at = now() - interval '8 days' where path = 'c/a1'`);
await db.exec('set role anon');
await put('c/z0', { t: 'touch', o: 1 });
await db.exec('reset role');
ok('deletion markers older than 7 days are cleared', (await db.query(`select 1 from board.docs where path = 'c/a1'`)).rows.length === 0);
await db.exec('set role anon');
for (let b = 0; b < 62; b++) {
  const ids = Array.from({ length: 50 }, (_, i) => 'c/g' + b + '_' + i);
  await saveMany(ids.map(id => [id, { t: 'x', o: 1 }])); await saveMany(ids.map(id => [id, null]));
}
await db.exec('reset role');
const nm = (await db.query('select count(*)::int n from board.docs where data is null')).rows[0].n;
await db.exec('set role anon');
ok('at most 3000 deletion markers kept', nm === 3000, nm);
// the 3000-item limit, counted once per save and kept up to date inside a batch
{ await db.exec('reset role');
  const live0 = (await one('select count(*)::int n from board.docs where data is not null')).n;
  await db.exec('set role anon');
  let need = 2999 - live0, b = 0;
  while (need > 0) {
    const n = Math.min(50, need);
    await saveMany(Array.from({ length: n }, (_, i) => ['c/f' + b + '_' + i, { t: 'x', o: 1 }])); need -= n; b++;
  }
  const liveNow = async () => { await db.exec('reset role'); const n = (await one('select count(*)::int n from board.docs where data is not null')).n; await db.exec('set role anon'); return n; };
  ok('board filled to 2999 items', (await liveNow()) === 2999, await liveNow());
  ok('two new items over the limit: whole batch refused', /board is full/.test(await saveMany([['c/full1', { t: 'x', o: 1 }], ['c/full2', { t: 'x', o: 1 }]])) && (await liveNow()) === 2999);
  ok('item number 3000 accepted', (await put('c/full1', { t: 'x', o: 1 })) === null && (await liveNow()) === 3000);
  ok('a full board still accepts changes to existing items', (await put('c/full1', { t: 'changed', o: 1 })) === null);
  ok('a full board refuses a new item', /board is full/.test(await put('c/full2', { t: 'x', o: 1 })));
  ok('delete and add in one batch fits', (await saveMany([['c/full1', null], ['c/full2', { t: 'x', o: 1 }]])) === null && (await liveNow()) === 3000);
  ok('deleting twice in one batch counts once', (await saveMany([['c/full2', null], ['c/full2', null], ['c/full3', { t: 'x', o: 1 }]])) === null && (await liveNow()) === 3000); }
// sliding renewal
const tokShort = (await one(`select public.board_login('correct horse battery staple', false) t`)).t;
await db.exec('reset role');
await db.exec(`update board.sessions set expires = now() + interval '1 day' where remember;
               update board.sessions set expires = now() + interval '1 hour' where not remember;`);
await db.exec('set role anon');
await db.query(`select * from public.board_sync($1, 0)`, [tok]);
await db.query(`select * from public.board_sync($1, 0)`, [tokShort]);
await db.exec('reset role');
const ex = (await db.query(`select remember, extract(epoch from expires - now())/86400 as days from board.sessions order by remember`)).rows;
await db.exec('set role anon');
ok('"keep me signed in" session renewed to 30 days on use', ex.find(r => r.remember).days > 29.9, JSON.stringify(ex.map(r => [r.remember, Math.round(r.days * 100) / 100])));
ok('normal session not extended', ex.find(r => !r.remember).days < 0.05);

await db.query(`select public.board_logout($1)`, [tok]);
ok('token dead after sign-out', /bad session/.test(await err(`select * from public.board_sync($1, 0)`, [tok])));
for (let i = 0; i < 29; i++) await db.query(`select public.board_login('guess ' || $1, false)`, [i]); // 1 earlier wrong attempt -> 30
ok('sign-ins pause after 30 wrong passwords', /too many attempts/.test(await err(`select public.board_login('correct horse battery staple', false)`)));
ok('...while signed-in devices keep working', (await err(`select * from public.board_sync($1, 0)`, [tokShort])) === null);
await db.exec('reset role');
await db.query(`select board.set_password('another long password')`);
await db.exec('set role anon');
ok('password change signs everyone out', /bad session/.test(await err(`select * from public.board_sync($1, 0)`, [tokShort])));
const s1 = (await one(`select public.board_login('another long password', false) t`)).t;
ok('new password works and the pause is cleared', /^[0-9a-f]{48}$/.test(s1));
// At most three signed-in devices (spec/sign-in). s1 holds the first place.
{ const pw = 'another long password', TOK = /^[0-9a-f]{48}$/;
  const login = async p => { try { return (await one(`select public.board_login($1, false) t`, [p])).t; } catch (e) { return e.message; } };
  const asOwner = async q => { await db.exec('reset role'); try { return await one(q); } finally { await db.exec('set role anon'); } };
  const alive = async t => (await err(`select * from public.board_sync($1, 0)`, [t])) === null;
  const s2 = await login(pw), s3 = await login(pw);
  ok('three devices can sign in', [s1, s2, s3].every(x => TOK.test(x)), [s2, s3].join(' / '));
  ok('a fourth sign-in is refused while three are signed in', /all places taken/.test(await login(pw)));
  const f0 = (await asOwner(`select fails from board.secret`)).fails;
  ok('...a wrong password too, and it is not counted as a guess', /all places taken/.test(await login('wrong password here')) && (await asOwner(`select fails from board.secret`)).fails === f0);
  await db.exec('reset role');
  await db.query(`update board.sessions set expires = now() - interval '1 minute' where tok_hash = encode(extensions.digest($1, 'sha256'), 'hex')`, [s3]);
  await db.exec('set role anon');
  const s4 = await login(pw);
  ok('an expired session frees its place', TOK.test(s4), s4);
  ok('signing out one device replies 1 (what older pages send)', (await one(`select public.board_logout($1) n`, [s2])).n === 1);
  const s5 = await login(pw);
  ok('...and frees a place', TOK.test(s5), s5);
  ok('signing out the others needs a live session', /bad session/.test(await err(`select public.board_logout($1, true)`, ['f'.repeat(48)])));
  ok('...and a fake token ends nothing', /all places taken/.test(await login(pw)) && await alive(s4) && await alive(s5));
  ok('sign out other devices ends the other two and says so', (await one(`select public.board_logout($1, true) n`, [s1])).n === 2);
  ok('...keeps this device signed in', await alive(s1));
  ok('...and the others are signed out', !(await alive(s4)) && !(await alive(s5)));
  ok('signing out an ended session replies 0', (await one(`select public.board_logout($1) n`, [s4])).n === 0);
  ok('places are free again', TOK.test(await login(pw)));
  ok('never more than 3 sessions', (await asOwner(`select count(*)::int n from board.sessions`)).n <= 3); }
// Kill switch (sql/kill-switch.sql, owner only): signs everyone out, optionally a new password.
{ const ks = readFileSync(path.join(SQL_DIR, 'kill-switch.sql'), 'utf8'), SLOT = "new_password text := '';";
  const withPw = p => ks.replace(SLOT, () => `new_password text := '${p}';`);
  const run = async t => { try { await db.exec(t); return null; } catch (e) { try { await db.exec('rollback'); } catch {} return e.message; } };
  const signedIn = async () => (await one(`select count(*)::int n from board.sessions`)).n;
  const login = async p => (await one(`select public.board_login($1, false) t`, [p])).t;
  await db.exec('reset role');
  ok('kill switch has one password slot, empty', ks.split(SLOT).length === 2);
  const k1 = await run(ks);
  ok('kill switch signs everyone out and keeps the password', !k1 && (await signedIn()) === 0 && /^[0-9a-f]{48}$/.test(await login('another long password')), k1);
  const k2 = await run(withPw('short'));
  ok('...a too-short new password changes nothing, not even the sign-outs', /12 to 200/.test(k2 || '') && (await signedIn()) === 1, k2);
  const k3 = await run(withPw('a brand new long password'));
  ok('...with a new password: everyone out, old password refused, new one works',
     !k3 && (await signedIn()) === 0 && (await login('another long password')) === null && /^[0-9a-f]{48}$/.test(await login('a brand new long password')), k3);
  await db.exec('set role anon'); }
// Supabase refuses web-originated UPDATE/DELETE without WHERE (pg_safeupdate). PGlite
// does not have that guard, so check the source of every phase and fix instead.
{ const bad = [];
  for (const f of readdirSync(SQL_DIR).filter(f => f.endsWith('.sql'))) {   // the phases and every fix
    const text = readFileSync(path.join(SQL_DIR, f), "utf8").replace(/--.*$/gm, "");
    for (const st of text.split(";")) {
      const m = st.match(/\b(update\s+board\.\w+|delete\s+from\s+board\.\w+)[\s\S]*/i);
      if (m && !/\bwhere\b/i.test(m[0])) bad.push(f + ": " + m[1]);
    }
  }
  ok("every update/delete in sql/ has a where clause", bad.length === 0, bad.join("; ")); }

console.log(`\n${pass} passed, ${failn} failed`);
process.exitCode = failn ? 1 : 0;
