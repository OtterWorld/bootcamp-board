// Short goals tab (spec/short-goals §6): Now, Drafts (the formulator), Record. One person at a time.
import { useEffect, useMemo, useState } from 'react';
import { note, remove, save } from '../data/store';
import { pathText, t, tn } from '../i18n';
import { asksFun, blockSet, buildsWithBlocks } from '../library/blocks';
import { PATHS } from '../library/paths';
import { skillName } from '../library/skills';
import { LIM, MAX, NAMES, PIDS, TIME_BOXES } from '../model/constants';
import {
  addDays, canStart, daysBetween, daysLeft, formulationChecks, isLive, needsCheckIn, newDraft, pace, progress, record, timeUsed, today,
} from '../model/goals';
import { recommended, skillStates } from '../model/progress';
import { clean, fmtDay, parseDay, uid, ymd } from '../model/text';
import type { Fun, Goal, PersonId } from '../model/types';
import { DeleteButton, Field, Linked, SkillPicker, Warn, style } from '../ui/common';
import { colorOf, useApp } from '../ui/ctx';
import { measureFrom, verifyBlock } from '../ui/dialogs';
import { useDraftSave } from './draftSave';
import { GoalBuilder } from './GoalBuilder';

const pct = (x: number | null) => (x === null ? '–' : Math.round(x * 100) + '%');
const day = (s: string) => (s ? fmtDay(parseDay(s)) : '');

export function ShortGoals() {
  const { b, focus, setFilter } = useApp();
  const path = pathText(focus, PATHS[focus]);
  const goals = [...b.goals.values()].filter(g => g.owner === focus);
  const live = goals.filter(isLive).sort((x, y) => (x.due || '9').localeCompare(y.due || '9'));
  return (
    <section id="shortGoals" style={style(colorOf(focus))}>
      <div className="shd">
        <div>
          <h2>{t('sg.heading', { name: NAMES[focus] })}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}><b style={{ color: 'var(--c)' }}>{path.headline}.</b> {path.style}</p>
        </div>
        <div className="chips" role="group" aria-label={t('sg.whose')}>
          {PIDS.map(p => <button key={p} className="chip" data-sgp={p} aria-pressed={focus === p} onClick={() => setFilter(p)}>{NAMES[p]}</button>)}
        </div>
      </div>

      <h3 className="sec-h">{t('sg.now')}</h3>
      <div className="goals" id="sgNow">
        {live.map(g => <GoalPanel key={g.id} g={g} />)}
        {!live.length && <div className="empty">{t('sg.nothingNow')}</div>}
      </div>

      <h3 className="sec-h">{t('sg.drafts')}</h3>
      <Formulator pid={focus} />

      <h3 className="sec-h">{t('sg.record')}</h3>
      <Record pid={focus} />
    </section>
  );
}

// ---------- Now ----------
function Bar({ value, label, cls }: { value: number | null; label: string; cls?: string }) {
  return (
    <div className="small">{label}
      <div className={'track ' + (cls ?? '')} style={{ margin: '3px 0 0' }}><i style={{ width: (value ?? 0) * 100 + '%', background: 'var(--c)' }} /></div>
    </div>
  );
}

function GoalPanel({ g }: { g: Goal }) {
  const { b, me, edit, askWho, openSkill } = useApp();
  const p = progress(b, g), tu = timeUsed(g), pc = pace(b, g), left = daysLeft(g), stale = needsCheckIn(g);
  const steps = [...b.cards.values()].filter(c => c.goal === g.id).sort((x, y) => x.ord - y.ord);
  const verify = () => {
    const why = verifyBlock(me, g.owner);
    if (why) { if (!me) askWho(); else note('verify.raw', { text: why }); return; }
    void save(['goals', g.id, { ...g, status: 'done', verifiedBy: me, doneAt: ymd(new Date()) }]);
  };
  const m = g.measure;
  return (
    <article className="goal-card" style={style(colorOf(g.owner))} data-goal={g.id}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className={'status ' + g.status}>{t('status.' + g.status)}</span>
        <span className="row">
          {g.status === 'active' && g.health !== 'ok' && <span className={'status health-' + g.health}>{t('health.' + g.health)}</span>}
          {left !== null && <span className={'small' + (left < 0 ? ' late' : '')}>{left < 0 ? tn('sg.overdue', -left) : tn('sg.daysLeft', left)}</span>}
        </span>
      </div>
      <h4>{g.title}</h4>
      {g.doneWhen && <div className="dw"><b>{t('goal.doneWhenShort')}</b> {g.doneWhen}</div>}
      {g.proof && <div className="dw"><b>{t('goal.proofShort')}</b> <Linked text={g.proof} /></div>}
      {m && <Bar value={p} label={`${m.label}: ${m.baseline} → ${m.current ?? m.baseline} → ${m.target} (${pct(p)})`} />}
      {!m && p !== null && <Bar value={p} label={t('sg.stepsProgress', { p: pct(p) })} />}
      {tu !== null && <Bar value={tu} cls="time" label={t('sg.timeUsed', { p: pct(tu), from: day(g.startDate), to: day(g.due) })} />}
      {pc && <div className={'pace ' + pc} data-pace={pc}>{t('pace.' + pc)}</div>}
      {stale && <div className="small late" data-stale="1">{t('sg.checkInDue')}</div>}
      {g.skills.length > 0 && <div className="row">{g.skills.map(k => <button key={k} className="pill skill" onClick={() => openSkill(k)}>{skillName(k)}</button>)}</div>}
      {steps.length > 0 && <ul className="steps">{steps.map(c => (
        <li key={c.id} className={c.col === 'done' ? 'done' : ''}>{c.col === 'done' ? '✓' : '○'} {c.title} <span className="small">· {t('col.' + c.col)}</span></li>
      ))}</ul>}
      <div className="acts">
        <span className="row">
          {g.status === 'active' && <>
            <button className="btn-sm pri" data-checkin={g.id} onClick={() => edit({ kind: 'checkin', item: g })}>{t('sg.checkIn')}</button>
            <button className="btn-sm" onClick={() => edit({ kind: 'card', draft: { owner: g.owner, goal: g.id, skill: g.skills[0] ?? '' } })}>{t('sg.addStep')}</button>
            <button className="btn-sm" data-submit={g.id} onClick={() => edit({ kind: 'goal', item: g, status: 'proof', warn: 'goal.submitHint' })}>{t('sg.submit')}</button>
          </>}
          {g.status === 'proof' && <button className="btn-sm ver" data-verify={g.id} disabled={me === g.owner} onClick={verify}>
            {me === g.owner ? t('sg.waiting') : t('sg.verify')}</button>}
        </span>
        <span className="row">
          <DeleteButton id={'drop-' + g.id} label={t('sg.drop')} onDelete={() => void save(['goals', g.id, { ...g, status: 'dropped' }])} />
          <button className="btn-sm" onClick={() => edit({ kind: 'goal', item: g })}>{t('common.edit')}</button>
        </span>
      </div>
    </article>
  );
}

// ---------- Drafts: the formulator, or the goal builder (spec/short-goals/motivation.md) ----------
/** An untitled draft fits the builder when its person builds with blocks and it has no skill yet,
 *  or one skill that has blocks. A typed title (from a probe) or another skill means the typed form. */
const fitsBuilder = (g: Goal) => buildsWithBlocks(g.owner) && !g.title
  && (!g.skills.length || (g.skills.length === 1 && !!blockSet(g.owner, g.skills[0]!)));
/** Drafts made with blocks open in the builder; so does a new draft that fits it. */
const isBuilt = (g: Goal) => g.blocks.length > 0 || fitsBuilder(g);
// The last draft request handled. Kept outside the component so a remount (tab switch) does not replay it.
let handledRequest = 0;

function Formulator({ pid }: { pid: PersonId }) {
  const { b, draftRequest } = useApp();
  const drafts = [...b.goals.values()].filter(g => g.owner === pid && g.status === 'draft');
  const [current, setCurrent] = useState<Goal | null>(null);
  const [gen, setGen] = useState(0);   // bumped by "Load latest" so the form starts again from the stored draft
  // Set by "Type it myself": this draft opens in the typed form even though it has blocks or no title.
  // `unsaved`: the builder handed over changes it had not saved yet, so the typed form saves them.
  const [typed, setTyped] = useState<{ unsaved: boolean } | null>(null);
  const open = (g: Goal | null) => { setCurrent(g); setTyped(null); };

  // A new draft. For someone who builds with blocks it opens the builder, with the skill already
  // picked when it has blocks; a typed title (from a probe) or another skill opens the typed form.
  const fresh = (init: Partial<Goal> = {}): Goal => {
    const d: Goal = { ...newDraft(uid('g'), pid, b.meta.num, init.skills ?? []), ...init, owner: pid, status: 'draft' };
    const k = d.skills[0];
    if (fitsBuilder(d)) return k ? { ...d, blocks: [k], title: skillName(k) } : { ...d, blocks: [] };
    return { ...d, due: d.due || addDays(today(), PATHS[pid].days) };
  };
  // A request from elsewhere (skill drawer, probe, member card) opens a new draft.
  useEffect(() => {
    if (!draftRequest || draftRequest.at <= handledRequest || draftRequest.owner !== pid) return;
    handledRequest = draftRequest.at;
    open(fresh(draftRequest.init));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftRequest, pid, b.meta.num]);
  // Switching person closes a draft of someone else.
  useEffect(() => { setCurrent(c => (c && c.owner !== pid ? null : c)); }, [pid]);

  const start = () => open(fresh());
  const reload = (id: string) => { const g = b.goals.get(id); if (g) { setCurrent(g); setGen(n => n + 1); } };
  // "Type it myself" (spec/short-goals/motivation.md §12): the picks so far become the typed form's
  // starting text; its next save drops the picks. An empty draft gets the person's time box.
  const toTyped = (g: Goal, unsaved: boolean) => {
    setTyped({ unsaved });
    setCurrent({ ...g, blocks: [], due: g.due || addDays(today(), PATHS[pid].days) });
    setGen(n => n + 1);
  };
  return (
    <div className="panel" id="formulator">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="row" id="draftList">
          {drafts.map(d => <button key={d.id} className="chip" data-draft={d.id} aria-pressed={current?.id === d.id} onClick={() => open(d)}>{d.title}</button>)}
          {!drafts.length && !current && <span className="small">{t('sg.noDrafts')}</span>}
        </div>
        <button className="btn-sm pri" id="newDraft" onClick={start}>{t('sg.newDraft')}</button>
      </div>
      {current && (isBuilt(current) && !typed
        ? <GoalBuilder key={current.id + ':' + gen} initial={current} onDone={() => open(null)} isSaved={b.goals.has(current.id)} onReload={() => reload(current.id)} onTyped={toTyped} />
        : <DraftForm key={current.id + ':' + gen} initial={current} onDone={() => open(null)} isSaved={b.goals.has(current.id) && !typed?.unsaved} onReload={() => reload(current.id)} />)}
      {!current && <p className="small" style={{ margin: 0 }}>{t(buildsWithBlocks(pid) ? 'gb.intro' : 'sg.formulateHint')}</p>}
    </div>
  );
}

function DraftForm({ initial, onDone, isSaved, onReload }: { initial: Goal; onDone: () => void; isSaved: boolean; onReload: () => void }) {
  const { b } = useApp();
  const pid = initial.owner as PersonId;
  const [title, setTitle] = useState(initial.title);
  const [doneWhen, setDoneWhen] = useState(initial.doneWhen);
  const [skills, setSkills] = useState<string[]>(initial.skills);
  const [due, setDue] = useState(initial.due);
  const [ml, setMl] = useState(initial.measure?.label ?? '');
  const [mb, setMb] = useState(initial.measure ? String(initial.measure.baseline) : '');
  const [mt, setMt] = useState(initial.measure ? String(initial.measure.target) : '');
  const [steps, setSteps] = useState<string[]>(initial.steps.length ? initial.steps : ['']);
  const [warn, setWarn] = useState('');
  const [busy, setBusy] = useState(false);

  const m = measureFrom(ml, mb, mt, '');
  const draft: Goal = {
    ...initial, title: clean(title), doneWhen: clean(doneWhen, true), skills, due,
    measure: m === 'bad' ? initial.measure : m, steps: steps.map(s => clean(s)).filter(Boolean).slice(0, MAX.steps),
  };
  const checks = formulationChecks(b, draft);
  const ready = canStart(checks);
  const states = useMemo(() => skillStates(b, pid), [b, pid]);
  const next = recommended(states, pid, 4);
  const box = due ? daysBetween(today(), due) : null;

  // Autosave (spec/short-goals §7): 1.2 s after the last change, once there is a title.
  const sig = JSON.stringify([draft.title, draft.doneWhen, draft.skills, draft.due, draft.measure, draft.steps]);
  const { state, keepMine, drop, start } = useDraftSave(initial, isSaved, draft, sig);

  const startGoal = async () => {
    if (!ready || busy) return;
    if (m === 'bad') { setWarn(t('measure.bad')); return; }
    setBusy(true);
    const ok = await start(b);
    setBusy(false);
    if (ok) onDone();
  };

  return (
    <form id="draftForm" className="draft" onSubmit={e => { e.preventDefault(); void startGoal(); }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>{t('sg.formulating', { name: NAMES[pid] })}</b>
        <span className="row">
          <span className={'small save-' + state} id="draftState">{t('sg.save.' + state)}</span>
          {(state === 'conflict' || state === 'gone') && <button type="button" className="btn-sm pri" id="keepMine" onClick={keepMine}>{t('sg.keepMine')}</button>}
          {state === 'conflict' && <button type="button" className="btn-sm" id="loadLatest" onClick={onReload}>{t('sg.loadLatest')}</button>}
        </span>
      </div>
      <ol className="steps-guide">
        <li>
          <SkillPicker value={skills} onChange={setSkills} suggested={next} legend={t('sg.q.skill')} />
        </li>
        <li><Field label={t('sg.q.goal')} id="dTitle" value={title} onChange={setTitle} max={LIM.title} placeholder={t('sg.q.goalHint')} autoFocus /></li>
        <li><Field label={t('sg.q.doneWhen')} id="dDoneWhen" value={doneWhen} onChange={setDoneWhen} max={LIM.doneWhen} multi rows={2} placeholder={t('sg.q.doneWhenHint')} /></li>
        <li>
          <fieldset className="lk">
            <legend>{t('sg.q.measure')}</legend>
            <Field label={t('measure.label')} id="dMl" value={ml} onChange={setMl} max={LIM.measure} placeholder={t('measure.placeholder')} />
            <div className="two">
              <label>{t('measure.baseline')}<input id="dMb" type="number" min={0} value={mb} onChange={e => setMb(e.target.value)} /></label>
              <label>{t('measure.target')}<input id="dMt" type="number" min={0} value={mt} onChange={e => setMt(e.target.value)} /></label>
            </div>
            {m === 'bad' && <Warn msg={t('measure.bad')} />}
          </fieldset>
        </li>
        <li>
          <fieldset className="lk">
            <legend>{t('sg.q.box')}</legend>
            <div className="row">
              {TIME_BOXES.map(d => <button type="button" key={d} className="chip" data-box={d} aria-pressed={box === d}
                onClick={() => setDue(addDays(today(), d))}>{tn('common.days', d)}</button>)}
            </div>
            {due && <span className="small">{t('sg.dueOn', { date: fmtDay(parseDay(due)) })}</span>}
          </fieldset>
        </li>
        <li>
          <fieldset className="lk">
            <legend>{t('sg.q.steps', { n: MAX.steps })}</legend>
            {steps.map((s, i) => (
              <div key={i} style={{ display: 'flex', gap: 6 }}>
                <input data-step={i} value={s} maxLength={LIM.step} aria-label={t('sg.stepN', { n: i + 1 })} placeholder={i === 0 ? t('sg.q.stepHint') : ''}
                  onChange={e => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))} />
                <button type="button" aria-label={t('sg.removeStep', { n: i + 1 })} onClick={() => setSteps(steps.length > 1 ? steps.filter((_, j) => j !== i) : [''])}>×</button>
              </div>
            ))}
            {steps.length < MAX.steps && <button type="button" className="linkish" id="addStep" onClick={() => setSteps([...steps, ''])}>{t('sg.addStepLine')}</button>}
          </fieldset>
        </li>
      </ol>
      <ul className="checks" id="dChecks">
        {checks.map(c => <li key={c.key} data-check={c.key} className={c.ok ? 'ok' : c.required ? 'need' : ''}>
          {c.ok ? '✓' : c.required ? '✗' : '·'} {t('check.' + c.key)}{c.required ? ' *' : ''}</li>)}
      </ul>
      <p className="small" style={{ margin: 0 }}>{t('sg.requiredNote')}</p>
      <Warn id="dWarn" msg={warn} />
      <div className="btns">
        <span className="row">
          {isSaved || state === 'saved'
            ? <DeleteButton id="discardDraft" label={t('sg.discard')} onDelete={() => { drop(); void remove('goals', initial.id); onDone(); }} />
            : <button type="button" onClick={onDone}>{t('common.close')}</button>}
        </span>
        <button className="pri" id="startGoal" disabled={!ready || busy}>
          {busy ? t('sync.saving') : draft.steps.length ? tn('sg.startWithSteps', draft.steps.length) : t('sg.start')}</button>
      </div>
    </form>
  );
}

// ---------- Record ----------
function Record({ pid }: { pid: PersonId }) {
  const { b, edit } = useApp();
  const r = record(b, pid);
  const finished = [...b.goals.values()].filter(g => g.owner === pid && (g.status === 'done' || g.status === 'dropped'))
    .sort((x, y) => (y.doneAt || y.due).localeCompare(x.doneAt || x.due));
  return (
    <div id="sgRecord">
      <div className="stats">
        <div><b>{r.done}</b><span>{t('rec.done')}</span></div>
        <div><b>{r.done ? `${r.onTime}/${r.done}` : '–'}</b><span>{t('rec.onTime')}</span></div>
        <div><b>{r.medianDays ?? '–'}</b><span>{t('rec.median')}</span></div>
        <div><b>{r.active}</b><span>{t('rec.active')}</span></div>
        <div><b>{r.dropped}</b><span>{t('rec.dropped')}</span></div>
      </div>
      {finished.length > 0 && <ul className="finished">
        {finished.map(g => {
          const onTime = g.status === 'done' && g.due && g.doneAt && g.doneAt <= g.due;
          return (
            <li key={g.id} data-finished={g.id}>
              <span className={'status ' + g.status}>{t('status.' + g.status)}</span>{' '}
              <button className="linkish" onClick={() => edit({ kind: 'goal', item: g })}>{g.title}</button>
              <span className="small">
                {g.status === 'done' && <> · {t('rec.doneOn', { date: day(g.doneAt) })}{g.verifiedBy ? ' · ' + t('rec.verifiedBy', { name: NAMES[g.verifiedBy] }) : ''}{g.due ? ' · ' + (onTime ? t('rec.inTime') : t('rec.late')) : ''}</>}
                {g.measure && <> · {g.measure.label}: {g.measure.current ?? g.measure.baseline}/{g.measure.target}</>}
              </span>
              {g.status === 'done' && asksFun(g.owner) && <FunCheck g={g} />}
              {g.status === 'dropped' && <button className="btn-sm" onClick={() => void save(['goals', g.id, { ...g, status: 'active', startDate: g.startDate || today() }])}>{t('rec.reopen')}</button>}
            </li>
          );
        })}
      </ul>}
    </div>
  );
}

// "Did you enjoy it?" (spec/short-goals/motivation.md §11): the owner answers on their own device;
// everyone else sees the answer. Pressing another answer changes it.
const FUNS: Exclude<Fun, ''>[] = ['liked', 'unsure', 'not'];
function FunCheck({ g }: { g: Goal }) {
  const { me } = useApp();
  if (me !== g.owner) return g.fun ? <span className={'pill fun ' + g.fun} data-funtag={g.id}>{t('fun.' + g.fun)}</span> : null;
  return (
    <span className="row fun-ask" role="group" aria-label={t('fun.q')} data-funask={g.id}>
      <span className="small">{t('fun.q')}</span>
      {FUNS.map(f => <button key={f} type="button" className="chip" data-fun={f} aria-pressed={g.fun === f}
        onClick={() => { if (g.fun !== f) void save(['goals', g.id, { ...g, fun: f }]); }}>{t('fun.' + f)}</button>)}
    </span>
  );
}
