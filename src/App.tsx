import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ONLINE } from './config';
import { login, logout, note, save, saveMany, signOutOthers, useBoard, type SaveItem } from './data/store';
import { pathText, t, tn, useLang } from './i18n';
import { PATHS } from './library/paths';
import { skillName } from './library/skills';
import { LENS, LIM, NAMES, PIDS, SESSIONS, isPid } from './model/constants';
import { isLive } from './model/goals';
import { levelOf, recommended, skillStates, xpOf } from './model/progress';
import { clean, fmtDay, parseDay, ymd } from './model/text';
import type { BoardData, Goal, Owner, PersonId } from './model/types';
import { LangSwitch, style, Warn } from './ui/common';
import { Ctx, colorOf, useApp, type AppCtx, type DraftRequest, type Editing } from './ui/ctx';
import { Dialogs, WhoDialog } from './ui/dialogs';
import { SkillDrawer } from './ui/SkillDrawer';
import { Board } from './views/Board';
import { Probes } from './views/Probes';
import { Retro } from './views/Retro';
import { ShortGoals } from './views/ShortGoals';
import { Skills } from './views/Skills';
import { Stack } from './views/Stack';

// The map pulls in React Flow, so it loads only when the Map tab is opened.
const MapView = lazy(() => import('./views/MapView').then(m => ({ default: m.MapView })));

const VIEWS = ['goals', 'board', 'probes', 'map', 'skills', 'learn', 'retro'] as const;
const viewFromHash = () => { const v = location.hash.slice(1); return (VIEWS as readonly string[]).includes(v) ? v : 'goals'; };
const readMe = (): Owner => { try { const v = localStorage.getItem('opsMe'); return isPid(v) ? v : ''; } catch { return ''; } };

export function App() {
  useLang();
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
        <div className="row"><h1>{t('app.title')}</h1><LangSwitch /></div>
        <p id="gTeam">{t('gate.team', { a: NAMES.p1, b: NAMES.p2, c: NAMES.p3 })}</p>
        <label>{t('gate.password')}<input type="password" id="gPw" autoComplete="current-password" maxLength={LIM.pw} required autoFocus value={pw} onChange={e => setPw(e.target.value)} /></label>
        <label className="chk small"><input type="checkbox" id="gRem" checked={remember} onChange={e => setRemember(e.target.checked)} /> {t('gate.remember')}</label>
        <Warn id="gErr" msg={err ? t(err, { n: SESSIONS }) : ''} />
        <button className="pri" id="gBtn" disabled={busy}>{busy ? t('gate.checking') : t('gate.unlock')}</button>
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
  const [draftRequest, setDraftRequest] = useState<DraftRequest | null>(null);

  useEffect(() => { const h = () => setView(viewFromHash()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  useEffect(() => { if (!me && s.loaded) setWho(true); }, [me, s.loaded]);

  const setMe = useCallback((p: Owner) => { setMeState(p); try { localStorage.setItem('opsMe', p); } catch { /* storage blocked */ } }, []);
  const go = useCallback((v: string) => { setView(v); history.replaceState(null, '', '#' + v); }, []);
  const closeSkill = useCallback(() => setSkill(null), []);
  const startDraft = useCallback((owner: PersonId, init: Partial<Goal> = {}) => {
    setSkill(null); setEditing(null);
    setFilter(owner);
    go('goals');
    setDraftRequest({ owner, init, at: Date.now() });
  }, [go]);
  const ctx: AppCtx = useMemo(() => ({
    b, me, setMe, askWho: () => setWho(true), filter, setFilter, query, focus: filter !== 'all' ? filter : me || 'p1',
    edit: setEditing, openSkill: setSkill, go, startDraft, draftRequest,
  }), [b, me, setMe, filter, query, go, startDraft, draftRequest]);

  return (
    <Ctx.Provider value={ctx}>
      <main>
        <header className="top">
          <div>
            <div className="row"><h1>{t('app.title')}</h1><LangSwitch /></div>
            <p>{t('app.tagline')}</p>
            <span className="sync" id="sync" data-s={s.sync}>{t(s.syncText)}</span>
          </div>
          <SprintPanel b={b} />
        </header>
        {s.banner && <div className="banner" id="banner" role="status" onClick={() => note('')}>{t(s.banner.key, s.banner.params)}</div>}
        {s.empty && (
          <div className="seed" id="emptyBox">
            <span>{t('app.empty')}</span>
            {PIDS.map(p => <button key={p} className="pri" data-build={p} onClick={() => startDraft(p)}>{t('app.emptyFor', { name: NAMES[p] })}</button>)}
          </div>
        )}
        <Members />
        <div className="filters">
          <div className="chips" id="chips">
            {(['all', ...PIDS] as const).map(k => (
              <button key={k} className="chip" aria-pressed={filter === k} data-f={k} onClick={() => setFilter(k)}>{k === 'all' ? t('app.everyone') : NAMES[k]}</button>
            ))}
          </div>
          <input id="q" type="search" placeholder={t('app.search')} aria-label={t('app.search')} maxLength={LIM.q} value={query} onChange={e => setQuery(clean(e.target.value).toLowerCase())} />
          <label className="me">{t('app.iAm')}
            <select id="me" value={me} onChange={e => setMe(e.target.value as Owner)}>
              <option value="">{t('app.pick')}</option>
              {PIDS.map(p => <option key={p} value={p}>{NAMES[p]}</option>)}
            </select>
          </label>
        </div>
        <nav className="tabs" role="tablist">
          {VIEWS.map(k => <button key={k} role="tab" data-tab={k} aria-selected={view === k} onClick={() => go(k)}>{t('tab.' + k)}</button>)}
        </nav>
        {view === 'goals' && <ShortGoals />}
        {view === 'board' && <Board />}
        {view === 'probes' && <Probes />}
        {view === 'map' && <Suspense fallback={<div className="empty">{t('map.loading')}</div>}><MapView /></Suspense>}
        {view === 'skills' && <Skills />}
        {view === 'learn' && <Stack />}
        {view === 'retro' && <Retro />}
        <footer>
          <span>{ONLINE ? t('app.footerOnline') : t('app.footerDemo')} {t('app.noSecrets')}</span>
          <button id="exportBtn" onClick={() => exportBoard(b)}>{t('app.export')}</button>
          {ONLINE && <OthersButton />}
          {ONLINE && <button id="lockBtn" onClick={() => void logout()}>{t('app.signOut')}</button>}
        </footer>
      </main>
      <Dialogs editing={editing} close={() => setEditing(null)} />
      <WhoDialog open={who} onPick={p => { setWho(false); if (p) setMe(p); }} />
      {skill && <SkillDrawer id={skill} onClose={closeSkill} />}
    </Ctx.Provider>
  );
}

/** Signs every other device out (spec/sign-in): the first click asks, a second within 5 s does it. */
function OthersButton() {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const tm = setTimeout(() => setArmed(false), 5000); return () => clearTimeout(tm); }, [armed]);
  return (
    <button id="othersBtn" onClick={() => { if (!armed) { setArmed(true); return; } setArmed(false); void signOutOthers(); }}>
      {armed ? t('app.othersConfirm') : t('app.signOutOthers')}
    </button>
  );
}

function SprintPanel({ b }: { b: BoardData }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const tm = setTimeout(() => setArmed(false), 5000); return () => clearTimeout(tm); }, [armed]);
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
      <div className="row"><b id="sprintName">{t('sprint.name', { n: m.num })}{day > m.len ? ' ' + t('sprint.over') : ''}</b>
        <select id="sprintLen" aria-label={t('sprint.length')} value={String(m.len)} onChange={e => void save(['meta', 'm', { ...m, len: Number(e.target.value) }])}>
          {LENS.map(n => <option key={n} value={n}>{tn('common.days', n)}</option>)}
        </select>
      </div>
      <div className="small" id="sprintDates">{t('sprint.dates', { from: fmtDay(start), to: fmtDay(end), day: Math.max(1, Math.min(day, m.len)), len: m.len })}</div>
      <div className="track"><i id="sprintBar" style={{ width: Math.max(0, Math.min(100, day / m.len * 100)) + '%' }} /></div>
      <button id="nextSprint" className="btn-sm" onClick={next}>{armed ? t('sprint.confirm', { n: m.num + 1 }) : t('sprint.next')}</button>
    </div>
  );
}

function Members() {
  const { b, me, filter, setFilter, edit, openSkill, startDraft } = useApp();
  return (
    <div className="ops" id="ops">
      {PIDS.map(p => {
        const person = b.people[p] ?? { role: '', track: 'undecided', goal: '' };
        const xp = xpOf(b, p), lv = levelOf(xp);
        const states = skillStates(b, p);
        const next = recommended(states, p, 1)[0];
        const active = [...b.goals.values()].filter(g => g.owner === p && isLive(g)).length;
        return (
          <div key={p} className={'op' + (filter === p ? ' on' : '')} style={style(colorOf(p))} data-p={p} role="button" tabIndex={0}
            aria-pressed={filter === p} aria-label={t('member.only', { name: NAMES[p] })}
            onClick={e => { if (!(e.target as HTMLElement).closest('button')) setFilter(filter === p ? 'all' : p); }}
            onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) setFilter(filter === p ? 'all' : p); }}>
            <div className="hd"><h3>{NAMES[p]}{me === p && <span className="small"> {t('member.you')}</span>}</h3><span className="lvl">{t('member.level', { n: lv.level, xp })}</span></div>
            <div className="small">{person.role || t('member.noRole')} · {t('track.' + person.track)} · {tn('member.active', active)}</div>
            <div className="track"><i style={{ width: lv.pct + '%', background: 'var(--c)' }} /></div>
            <div className="goal">{person.goal || pathText(p, PATHS[p]).headline}</div>
            {next && <div className="small">{t('member.next')} <button className="linkish" onClick={() => openSkill(next)}>{skillName(next)}</button></div>}
            <div className="row">
              <button className="btn-sm" data-mbuild={p} onClick={() => startDraft(p)}>{t('member.newGoal')}</button>
              <button className="edit" data-ep={p} onClick={() => edit({ kind: 'person', id: p })}>{t('common.edit')}</button>
            </div>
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
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, (k, v) => (k === '_v' ? undefined : v), 2)], { type: 'application/json' }));
  a.download = 'bootcamp-board-' + ymd(new Date()) + '.json';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
