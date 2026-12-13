// Translation catalogs (spec/i18n): every key the code asks for exists in English, Russian has the
// same keys (plural forms aside), and the Russian library covers every skill, area and route.
// Also the goal builder blocks (spec/short-goals/motivation.md): complete, within the limits, translated.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = f => JSON.parse(readFileSync(join(root, 'src/i18n', f), 'utf8'));
const en = load('en.json'), ru = load('ru.json'), lib = load('ru.library.json');
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.log('  FAIL ' + name); } };

const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p);
  }
})(join(root, 'src'));
const src = files.map(f => readFileSync(f, 'utf8')).join('\n');

const PLURAL = /\.(zero|one|two|few|many|other)$/;
const base = k => k.replace(PLURAL, '');
const has = (cat, k) => k in cat || (k + '.other') in cat;

// 1. literal keys: t('a.b'), tn('a.b', n), and keys handed around as strings ('err.x', 'gate.y' ...)
const used = new Set();
for (const m of src.matchAll(/\btn?\(\s*'([a-zA-Z0-9.]+)'\s*[,)]/g)) used.add(m[1]);
for (const m of src.matchAll(/'((?:err|gate|sync|config|goal|verify)\.[a-zA-Z]+)'/g)) used.add(m[1]);
for (const k of used) ok(has(en, k), 'en has ' + k);

// 2. dynamic keys: t('prefix.' + x). Each prefix needs at least one key, and the known sets are complete.
const prefixes = new Set([...src.matchAll(/\btn?\(\s*'([a-zA-Z0-9.]+\.)'\s*\+/g)].map(m => m[1]));
for (const p of prefixes) ok(Object.keys(en).some(k => k.startsWith(p)), 'en has keys under ' + p);
const sets = {
  'col.': ['backlog', 'doing', 'proof', 'done'], 'status.': ['draft', 'active', 'proof', 'done', 'dropped'],
  'health.': ['ok', 'risk', 'blocked'], 'track.': ['undecided', 'appsec', 'blue', 'red'], 'size.': ['S', 'M', 'L'],
  'state.': ['owned', 'active', 'scouted', 'next', 'fog'], 'map.st.': ['owned', 'active', 'scouted', 'next', 'fog', 'rec', 'ready'], 'outcome.': ['goal', 'later', 'notforme'],
  'pace.': ['ahead', 'on', 'behind'], 'techLevel.': ['1', '2', '3', '4'], 'sg.save.': ['idle', 'needTitle', 'saving', 'saved', 'conflict', 'gone'],
  'check.': ['named', 'provable', 'short', 'measurable', 'grounded', 'startable', 'focused'],
  'tab.': ['goals', 'board', 'probes', 'map', 'skills', 'learn', 'retro'],
  'gb.level.': ['skill', 'lead', 'proof', 'size', 'step'], 'gb.q.': ['skill', 'lead', 'proof', 'size', 'step'],
  'gb.kind.': ['bots', 'audit', 'explain', 'work', 'role', 'pentest', 'interview'], 'gb.with.': ['writeUp', 'show', 'pr'],
  'gb.line.': ['interview', 'now', 'empty'], 'gb.days.': ['writeUp', 'show', 'pr'], 'fun.': ['q', 'liked', 'unsure', 'not'],
  'retro.': ['demo', 'keep', 'change', 'try', 'demo.hint', 'keep.hint', 'change.hint', 'try.hint'],
};
for (const [p, xs] of Object.entries(sets)) for (const x of xs) ok(has(en, p + x), 'en has ' + p + x);

// 3. parity: same base keys in both languages, same {placeholders}, plural keys keep "other"
const bases = c => new Set(Object.keys(c).map(base));
const enB = bases(en), ruB = bases(ru);
for (const k of enB) ok(ruB.has(k), 'ru has ' + k);
for (const k of ruB) ok(enB.has(k), 'en has ru key ' + k);
const ph = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
for (const k of Object.keys(en)) {
  const rk = k in ru ? k : PLURAL.test(k) ? base(k) + '.other' : k;
  if (rk in ru) ok(ph(en[k]) === ph(ru[rk]), 'same placeholders in ' + k);
}
for (const k of Object.keys(ru).filter(k => PLURAL.test(k))) ok((base(k) + '.other') in ru, 'ru plural has other: ' + base(k));
for (const k of ['one', 'few', 'many']) ok(('common.days.' + k) in ru, 'ru common.days.' + k);

// 4. no empty strings and no invisible/control characters
const bad = /[\u0000-\u0008\u000b-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;
for (const [n, c] of [['en', en], ['ru', ru]]) for (const [k, v] of Object.entries(c)) {
  ok(typeof v === 'string' && v.length > 0, n + ' ' + k + ' is a non-empty string');
  ok(!bad.test(v), n + ' ' + k + ' has no invisible characters');
}

// 5. the Russian library covers every skill, area and route, with all three texts
const skillIds = [...readFileSync(join(root, 'src/library/skills.ts'), 'utf8').matchAll(/\bS\(\s*'([a-z0-9-]+)'/g)].map(m => m[1]);
ok(skillIds.length >= 50, 'found the skill ids (' + skillIds.length + ')');
for (const id of skillIds) {
  const s = lib.skills[id];
  ok(!!s && !!s.name && !!s.doneWhen && !!s.why, 'ru library has ' + id);
}
ok(Object.keys(lib.skills).every(id => skillIds.includes(id)), 'ru library has no unknown skills');
const areaIds = [...readFileSync(join(root, 'src/library/skills.ts'), 'utf8').matchAll(/^  \['([a-z]+)', '/gm)].map(m => m[1]);
ok(areaIds.length === 7, 'found the areas (' + areaIds.join(', ') + ')');
for (const a of areaIds) ok(Array.isArray(lib.areas[a]) && lib.areas[a].length === 2, 'ru area ' + a);
// topics (spec/map): each has its Russian name and blurb, and its end skills exist
const topicsSrc = readFileSync(join(root, 'src/library/topics.ts'), 'utf8');
const topics = [...topicsSrc.matchAll(/id: '([a-z0-9-]+)',[\s\S]*?ends: \[([^\]]*)\]/g)].map(m => ({ id: m[1], ends: [...m[2].matchAll(/'([a-z0-9-]+)'/g)].map(e => e[1]) }));
ok(topics.length >= 1, 'found the topics');
for (const tp of topics) {
  ok(Array.isArray(lib.topics?.[tp.id]) && lib.topics[tp.id].length === 2 && lib.topics[tp.id].every(Boolean), 'ru topic ' + tp.id);
  ok(tp.ends.length > 0 && tp.ends.every(id => skillIds.includes(id)), 'topic ' + tp.id + ' ends in known skills');
}
ok(Object.keys(lib.topics ?? {}).every(id => topics.some(tp => tp.id === id)), 'ru library has no unknown topics');
for (const p of ['p1', 'p2', 'p3']) ok(!!lib.paths[p]?.headline && !!lib.paths[p]?.style, 'ru route ' + p);

// 6. goal builder blocks: every route skill of a person with blocks has a set (1-2 leads, 1-2
// proofs, 1-2 steps, two time boxes); ids unique and valid; audit leads name both frameworks;
// a proof with slots has a label, two different numbers and {a} {b} in its title; filled texts fit
// the goal limits (title 100, done-when 200 with the write-up or show note, measure label 40, step
// 100) in both languages; every block has its Russian texts with the same placeholders. Each person
// has a style with hints, and only the lead kinds of that style; Arch's sets are 3 or 5 days, and
// explain leads continue "Now I can …" in both languages. Momon's sets are 7 or 10 days and use all
// four of Momon's kinds across the route; a proof's own note (pull request, write-up, show) exists.
const imp = p => import(pathToFileURL(join(root, p)).href);
const { BLOCKS, STYLE } = await imp('src/library/blocks.ts');
const { PATHS } = await imp('src/library/paths.ts');
const { TIME_BOXES } = { TIME_BOXES: [3, 5, 7, 10, 14] };
ok(readFileSync(join(root, 'src/model/constants.ts'), 'utf8').includes('TIME_BOXES = [3, 5, 7, 10, 14]'), 'time boxes as expected by the block check');
const seen = new Set();
const fill = (x, a, b) => x.replace(/\{a\}/g, String(a)).replace(/\{b\}/g, String(b));
const blocks = [];
for (const [pid, sets] of Object.entries(BLOCKS)) {
  const st = STYLE[pid];
  ok(!!st && st.offer >= 1 && st.kinds.length > 0 && ('gb.line.' + st.line) in en && has(en, 'gb.days.' + st.with) && ('gb.with.' + st.with) in en, pid + ' has a builder style');
  if (!st) continue;
  for (const l of ['skill', 'lead', 'proof', 'size', 'step']) ok(('gb.hint.' + pid + '.' + l) in en, pid + ' has the hint for ' + l);
  for (const k of PATHS[pid].route) ok(!!sets[k], pid + ' has blocks for route skill ' + k);
  const kindsUsed = new Set(Object.values(sets).flatMap(x => x.leads.map(l => l.kind)));
  ok(st.kinds.every(k => kindsUsed.has(k)), pid + ' uses every lead kind of the style somewhere: ' + [...kindsUsed].join(','));
  for (const [k, set] of Object.entries(sets)) {
    ok(PATHS[pid].route.includes(k) && skillIds.includes(k), pid + ' blocks only for route skills: ' + k);
    for (const [part, n] of [['leads', 2], ['proofs', 2], ['steps', 2]]) ok(set[part].length >= 1 && set[part].length <= n, k + ' has 1-' + n + ' ' + part);
    ok(set.days.length === 2 && set.days.every(d => TIME_BOXES.includes(d)) && set.days[0] !== set.days[1], k + ' offers two time boxes');
    if (pid === 'p2') ok(set.days[0] === 3 && set.days[1] === 5, k + ': Arch gets 3 or 5 days');
    if (pid === 'p1') ok(set.days[0] === 7 && set.days[1] === 10, k + ': Momon gets 7 or 10 days');
    for (const p of set.proofs) ok(p.with === undefined || (('gb.with.' + p.with) in en && has(en, 'gb.days.' + p.with)), 'proof ' + p.id + ': its note exists');
    for (const x of [...set.leads, ...set.proofs, ...set.steps]) {
      ok(/^[a-z0-9-]{1,40}$/.test(x.id) && !skillIds.includes(x.id) && !seen.has(x.id), 'block id ok and unique: ' + x.id);
      seen.add(x.id); blocks.push([x, set, st]);
    }
    for (const l of set.leads) {
      ok(st.kinds.includes(l.kind), 'lead ' + l.id + ': a kind of ' + pid + "'s style");
      ok(l.kind === 'audit' ? !!l.iso && !!l.soc : !l.iso && !l.soc, 'lead ' + l.id + ': audit leads name ISO and SOC 2');
      ok(l.kind !== 'explain' || (l.line.startsWith('explain ') && (lib.blocks[l.id]?.line ?? '').startsWith('объяснить')), 'lead ' + l.id + ': continues "Now I can …"');
      ok(l.kind !== 'audit' || (l.line.includes(l.iso.split(',')[0]) && l.line.includes(l.soc.split(',')[0])), 'lead ' + l.id + ': its line names the controls');
    }
    for (const p of set.proofs) {
      const slots = p.label !== undefined;
      ok(slots ? p.base !== undefined && p.target !== undefined && p.base !== p.target && p.title.includes('{a}') && p.title.includes('{b}')
        : p.base === undefined && p.target === undefined && !/\{[ab]\}/.test(p.title + p.text + p.line), 'proof ' + p.id + ': slots are consistent');
    }
  }
}
for (const [x, , st] of blocks) {
  const r = lib.blocks[x.id];
  ok(!!r, 'ru library has block ' + x.id);
  if (!r) continue;
  for (const field of ['text', 'line', 'title', 'label']) {
    if (x[field] === undefined) { ok(r[field] === undefined, 'ru block ' + x.id + ' has no extra ' + field); continue; }
    ok(typeof r[field] === 'string' && r[field].length > 0 && !bad.test(r[field]), 'ru block ' + x.id + ' has ' + field);
    ok(ph(x[field]) === ph(r[field] || ''), 'same placeholders in block ' + x.id + ' ' + field);
  }
  const w = 'gb.with.' + (x.with ?? st.with);
  for (const [lang, v, wu] of [['en', x, en[w]], ['ru', { ...x, ...r }, ru[w]]]) {
    const a = 999999, b = 1000000;
    if (v.title !== undefined) {
      ok(fill(v.title, a, b).length <= 100, lang + ' ' + x.id + ' title fits 100');
      ok(fill(v.text, a, b).length + 1 + wu.length <= 200, lang + ' ' + x.id + ' done-when fits 200');
      ok(v.label === undefined || v.label.length <= 40, lang + ' ' + x.id + ' measure label fits 40');
    } else if (v.line === undefined) ok(v.text.length <= 100, lang + ' ' + x.id + ' step fits 100');
  }
}
ok(Object.keys(lib.blocks).every(id => seen.has(id)), 'ru library has no unknown blocks');

console.log(`i18n: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
