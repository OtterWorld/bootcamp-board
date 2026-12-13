// Translation catalogs (spec/i18n): every key the code asks for exists in English, Russian has the
// same keys (plural forms aside), and the Russian library covers every skill, area and route.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  'state.': ['owned', 'active', 'scouted', 'next', 'fog'], 'outcome.': ['goal', 'later', 'notforme'],
  'pace.': ['ahead', 'on', 'behind'], 'techLevel.': ['1', '2', '3', '4'], 'sg.save.': ['idle', 'needTitle', 'saving', 'saved', 'conflict', 'gone'],
  'check.': ['named', 'provable', 'short', 'measurable', 'grounded', 'startable', 'focused'],
  'tab.': ['goals', 'board', 'probes', 'map', 'skills', 'learn', 'retro'],
  'retro.': ['demo', 'keep', 'change', 'try', 'demo.hint', 'keep.hint', 'change.hint', 'try.hint'],
};
for (const [p, xs] of Object.entries(sets)) for (const x of xs) ok((p + x) in en, 'en has ' + p + x);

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
for (const a of ['basics', 'web', 'devsec', 'offense', 'defense', 'gov']) ok(Array.isArray(lib.areas[a]) && lib.areas[a].length === 2, 'ru area ' + a);
for (const p of ['p1', 'p2', 'p3']) ok(!!lib.paths[p]?.headline && !!lib.paths[p]?.style, 'ru route ' + p);

console.log(`i18n: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
