import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ONLINE } from './config';
import { seedBoard } from './data/seed';
import { login, logout, note, save, saveMany, useBoard, type SaveItem } from './data/store';
import { PATHS } from './library/paths';
import { skillName } from './library/skills';
import { LENS, LIM, NAMES, PIDS, TRACKS, isPid } from './model/constants';
import { levelOf, recommended, skillStates, xpOf } from './model/progress';
import { clean, fmtDay, parseDay, ymd } from './model/text';
import type { BoardData, Owner, PersonId } from './model/types';
import { style, Warn } from './ui/common';
import { Ctx, colorOf, useApp, type AppCtx, type Editing } from './ui/ctx';
import { Dialogs, WhoDialog } from './ui/dialogs';
import { SkillDrawer } from './ui/SkillDrawer';
import { Board } from './views/Board';
import { Goals } from './views/Goals';
import { Retro } from './views/Retro';
import { Skills } from './views/Skills';
import { Stack } from './views/Stack';

// The map pulls in React Flow, so it loads only when the Map tab is opened.
const MapView = lazy(() => import('./views/MapView').then(m => ({ default: m.MapView })));

const VIEWS: [string, string][] = [['board', 'Board'], ['goals', 'Goals and probes'], ['map', 'Map'], ['skills', 'Skills'], ['learn', 'Learning stack'], ['retro', 'Retro']];
const viewFromHash = () => { const v = location.hash.slice(1); return VIEWS.some(([k]) => k === v) ? v : 'board'; };
const readMe = (): Owner => { try { const v = localStorage.getItem('opsMe'); return isPid(v) ? v : ''; } catch { return ''; } };

export function App() {
  const s = useBoard();
  if (s.locked) return <Gate msg={s.gateMsg} />;
  return <Main />;
}

function Gate({ msg }: { msg: string }) {
  const [pw, setPw] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(msg);
  useEffect(() => setErr(msg), [msg]);
  return (
    <div className="gate" id="gate">
      <form className="gbox" id="gateForm" onSubmit={async e => {
        e.preventDefault();
        if (!pw) return;
        setBusy(true); setErr('');
        const m = await login(pw, remember);
        setBusy(false);
        if (m) setErr(m); else setPw('');
      }}>
        <h1>Bootcamp ops board</h1>
        <p id="gTeam">Private board for {NAMES.p1}, {NAMES.p2} and {NAMES.p3}. Enter the team password.</p>
        <label>Password<input type="password" id="gPw" autoComplete="current-password" maxLength={LIM.pw} required autoFocus value={pw} onChange={e => setPw(e.target.value)} /></label>
        <label className="chk small"><input type="checkbox" id="gRem" checked={remember} onChange={e => setRemember(e.target.checked)} /> Keep me signed in on this device (30 days)</label>
        <Warn id="gErr" msg={err} />
        <button className="pri" id="gBtn" disabled={busy}>{busy ? 'Checking…' : 'Unlock'}</button>
      </form>
    </div>
  );
}

function Main() {
  const s = useBoard();
  const b = s.board;
  const [view, setView] = useState(viewFromHash);
  const [me, setMeState] = useState<Owner>(readMe);
  const [filter, setFilter] = useState<'all' | PersonId>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Editing>(null);
  const [skill, setSkill] = useState<string | null>(null);
  const [who, setWho] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => { const h = () => setView(viewFromHash()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  useEffect(() => { if (!me && s.loaded) setWho(true); }, [me, s.loaded]);

  const setMe = useCallback((p: Owner) => { setMeState(p); try { localStorage.setItem('opsMe', p); } catch { /* storage blocked */ } }, []);
  const go = useCallback((v: string) => { setView(v); history.replaceState(null, '', '#' + v); }, []);
  const closeSkill = useCallback(() => setSkill(null), []);
  const ctx: AppCtx = useMemo(() => ({
    b, me, setMe, askWho: () => setWho(true), filter, setFilter, query, focus: filter !== 'all' ? filter : me || 'p1',
    edit: setEditing, openSkill: setSkill, go,
  }), [b, me, setMe, filter, query, go]);

  return (
    <Ctx.Provider value={ctx}>
      <main>
        <header className="top">
          <div>
            <h1>Bootcamp ops board</h1>
            <p>Short goals, honest proof, and a map of what to explore next.</p>
            <span className="sync" id="sync" data-s={s.sync}>{s.syncText}</span>
          </div>
          <SprintPanel b={b} />
        </header>
        {s.banner && <div className="banner" id="banner" role="status" onClick={() => note('')}>{s.banner.msg}</div>}
        {s.empty && (
          <div className="seed" id="seedBox">
            <span>This board is empty. Load sprint 1 with starter goals and probes picked for each of you?</span>
            <button className="pri" id="seedBtn" disabled={seeding} onClick={async () => { setSeeding(true); await seedBoard(); setSeeding(false); }}>
              {seeding ? 'Loading…' : 'Load starter board'}</button>
          </div>
        )}
        <Members />
        <div className="filters">
          <div className="chips" id="chips">
            {(['all', ...PIDS] as const).map(k => (
              <button key={k} className="chip" aria-pressed={filter === k} data-f={k} onClick={() => setFilter(k)}>{k === 'all' ? 'Everyone' : NAMES[k]}</button>
            ))}
          </div>
          <input id="q" type="search" placeholder="Search" aria-label="Search" maxLength={LIM.q} value={query} onChange={e => setQuery(clean(e.target.value).toLowerCase())} />
          <label className="me">I am
            <select id="me" value={me} onChange={e => setMe(e.target.value as Owner)}>
              <option value="">pick</option>
              {PIDS.map(p => <option key={p} value={p}>{NAMES[p]}</option>)}
            </select>
          </label>
        </div>
        <nav className="tabs" role="tablist">
          {VIEWS.map(([k, l]) => <button key={k} role="tab" data-tab={k} aria-selected={view === k} onClick={() => go(k)}>{l}</button>)}
        </nav>
        {view === 'board' && <Board />}
        {view === 'goals' && <Goals />}
        {view === 'map' && <Suspense fallback={<div className="empty">Loading the map…</div>}><MapView /></Suspense>}
        {view === 'skills' && <Skills />}
        {view === 'learn' && <Stack />}
        {view === 'retro' && <Retro />}
        <footer>
          <span>{ONLINE ? 'Shared board on Supabase.' : 'Demo mode: saved in this browser only.'} No secrets or work findings here, please.</span>
          <button id="exportBtn" onClick={() => exportBoard(b)}>Export JSON</button>
          {ONLINE && <button id="lockBtn" onClick={() => void logout()}>Sign out</button>}
        </footer>
      </main>
      <Dialogs editing={editing} close={() => setEditing(null)} />
      <WhoDialog open={who} onPick={p => { setWho(false); if (p) setMe(p); }} />
      {skill && <SkillDrawer id={skill} onClose={closeSkill} />}
    </Ctx.Provider>
  );
}

function SprintPanel({ b }: { b: BoardData }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 5000); return () => clearTimeout(t); }, [armed]);
  const m = b.meta, start = parseDay(m.start), end = new Date(start);
  end.setDate(end.getDate() + m.len - 1);
  const day = Math.floor((new Date().setHours(0, 0, 0, 0) - start.getTime()) / 864e5) + 1;
  const next = () => {
    if (!armed) { setArmed(true); return; }
    setArmed(false);
    const list: SaveItem[] = [...b.cards.values()].filter(c => c.col === 'done' && !c.archived).map(c => ['cards', c.id, { ...c, archived: true }]);
    list.push(['meta', 'm', { ...m, num: m.num + 1, start: ymd(new Date()) }]);
    void saveMany(list);
  };
  return (
    <div className="sprint">
      <div className="row"><b id="sprintName">Sprint {m.num}{day > m.len ? ' (over)' : ''}</b>
        <select id="sprintLen" aria-label="Sprint length" value={String(m.len)} onChange={e => void save(['meta', 'm', { ...m, len: Number(e.target.value) }])}>
          {LENS.map(n => <option key={n} value={n}>{n} days</option>)}
        </select>
      </div>
      <div className="small" id="sprintDates">{fmtDay(start)} to {fmtDay(end)} · day {Math.max(1, Math.min(day, m.len))} of {m.len}</div>
      <div className="track"><i id="sprintBar" style={{ width: Math.max(0, Math.min(100, day / m.len * 100)) + '%' }} /></div>
      <button id="nextSprint" className="btn-sm" onClick={next}>{armed ? 'Archive Done and start sprint ' + (m.num + 1) + '?' : 'Start next sprint'}</button>
    </div>
  );
}

function Members() {
  const { b, me, filter, setFilter, edit, openSkill } = useApp();
  return (
    <div className="ops" id="ops">
      {PIDS.map(p => {
        const person = b.people[p] ?? { role: '', track: 'undecided', goal: '' };
        const xp = xpOf(b, p), lv = levelOf(xp);
        const states = skillStates(b, p);
        const next = recommended(states, p, 1)[0];
        const active = [...b.goals.values()].filter(g => g.owner === p && (g.status === 'active' || g.status === 'proof')).length;
        const track = TRACKS.find(([k]) => k === person.track)?.[1] ?? '';
        return (
          <div key={p} className={'op' + (filter === p ? ' on' : '')} style={style(colorOf(p))} data-p={p} role="button" tabIndex={0}
            aria-pressed={filter === p} aria-label={'Show only ' + NAMES[p]}
            onClick={e => { if (!(e.target as HTMLElement).closest('button')) setFilter(filter === p ? 'all' : p); }}
            onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) setFilter(filter === p ? 'all' : p); }}>
            <div className="hd"><h3>{NAMES[p]}{me === p && <span className="small"> (you)</span>}</h3><span className="lvl">LV {lv.level} · {xp} XP</span></div>
            <div className="small">{person.role || 'Day job not set'} · {track} · {active} active goal{active === 1 ? '' : 's'}</div>
            <div className="track"><i style={{ width: lv.pct + '%', background: 'var(--c)' }} /></div>
            <div className="goal">{person.goal || PATHS[p].headline}</div>
            {next && <div className="small">Next: <button className="linkish" onClick={() => openSkill(next)}>{skillName(next)}</button></div>}
            <button className="edit" data-ep={p} onClick={() => edit({ kind: 'person', id: p })}>Edit</button>
          </div>
        );
      })}
    </div>
  );
}

function exportBoard(b: BoardData) {
  const data = {
    exported: new Date().toISOString(), sprint: b.meta,
    members: PIDS.map(p => ({ id: p, name: NAMES[p], ...(b.people[p] ?? {}) })),
    goals: [...b.goals.values()], probes: [...b.probes.values()], cards: [...b.cards.values()],
    technologies: [...b.techs.values()], retro: [...b.retro.values()],
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'bootcamp-board-' + ymd(new Date()) + '.json';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
