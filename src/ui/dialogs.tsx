import { useState } from 'react';
import { remove, save } from '../data/store';
import { t } from '../i18n';
import { PATHS } from '../library/paths';
import { COLS, LIM, MAX, NAMES, PIDS, TRACKS } from '../model/constants';
import { today } from '../model/goals';
import { clean, okUrl, uid, ymd } from '../model/text';
import type { Card, Col, Goal, GoalStatus, Health, Measure, Owner, PersonId, Probe, ProbeOutcome, Size, Tech, Track } from '../model/types';
import { DeleteButton, Field, Modal, PersonSelect, SkillPicker, SkillSelect, Warn, style } from './common';
import { colorOf, useApp, type Editing } from './ctx';

/** Why the current person can't sign off this owner's work, or '' when they can. */
export function verifyBlock(me: Owner, owner: Owner): string {
  if (!me) return t('verify.pickWho');
  if (me === owner) return t('verify.ask', { names: PIDS.filter(x => x !== owner).map(x => NAMES[x]).join(t('common.or')) });
  return '';
}

export function Dialogs({ editing, close }: { editing: Editing; close: () => void }) {
  return (
    <>
      <CardDialog editing={editing?.kind === 'card' ? editing : null} close={close} />
      <GoalDialog editing={editing?.kind === 'goal' ? editing : null} close={close} />
      <CheckInDialog editing={editing?.kind === 'checkin' ? editing : null} close={close} />
      <ProbeDialog editing={editing?.kind === 'probe' ? editing : null} close={close} />
      <TechDialog editing={editing?.kind === 'tech' ? editing : null} close={close} />
      <PersonDialog editing={editing?.kind === 'person' ? editing : null} close={close} />
    </>
  );
}

function Buttons({ del, close, save: saveLabel, saveId }: { del?: React.ReactNode; close: () => void; save?: string; saveId?: string }) {
  return (
    <div className="btns">
      {del ?? <span />}
      <span style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={close}>{t('common.cancel')}</button>
        <button className="pri" id={saveId}>{saveLabel ?? t('common.save')}</button>
      </span>
    </div>
  );
}

// ---------- card ----------
type CardEd = Extract<Editing, { kind: 'card' }>;
function CardDialog({ editing, close }: { editing: CardEd | null; close: () => void }) {
  return (
    <Modal id="dlg" open={!!editing} onClose={close} title={t('card.title')}>
      {editing && <CardForm key={editing.item?.id ?? 'new'} ed={editing} close={close} />}
    </Modal>
  );
}
function CardForm({ ed, close }: { ed: CardEd; close: () => void }) {
  const { b, me, focus, askWho } = useApp();
  const old = ed.item;
  const base: Partial<Card> = old ?? ed.draft ?? {};
  const [title, setTitle] = useState(base.title ?? '');
  const [proof, setProof] = useState(base.proof ?? '');
  const [notes, setNotes] = useState(base.notes ?? '');
  const [owner, setOwner] = useState<Owner>(base.owner || me || focus);
  const [col, setCol] = useState<Col>(ed.toCol ?? base.col ?? 'backlog');
  const [skill, setSkill] = useState(base.skill ?? '');
  const [size, setSize] = useState<Size>(base.size ?? 'S');
  const [tech, setTech] = useState(base.tech ?? '');
  const [goal, setGoal] = useState(base.goal ?? '');
  const [warn, setWarn] = useState(ed.warn ? t(ed.warn) : '');
  const techs = [...b.techs.values()].filter(x => x.owner === owner).sort((x, y) => x.name.localeCompare(y.name));
  const goals = [...b.goals.values()].filter(g => g.owner === owner && (g.status === 'active' || g.status === 'proof' || g.id === goal));

  const submit = () => {
    const tt = clean(title), p = clean(proof, true);
    if (!tt) return setWarn(t('card.needTitle'));
    if ((col === 'proof' || col === 'done') && !p) return setWarn(t('card.needProof'));
    const toDone = col === 'done' && (!old || old.col !== 'done');
    if (toDone) { const why = verifyBlock(me, owner); if (why) { if (!me) askWho(); return setWarn(why); } }
    const c: Card = {
      id: old?.id ?? uid('c'), title: tt, proof: p, notes: clean(notes, true), owner, col, skill, size,
      tech: b.techs.has(tech) ? tech : '', goal: b.goals.has(goal) ? goal : '', sprint: old?.sprint ?? b.meta.num,
      ord: !old || old.col !== col ? Date.now() : old.ord, verifiedBy: old?.verifiedBy ?? '', doneAt: old?.doneAt ?? '',
      archived: old?.archived ?? false, _v: old?._v,
    };
    if (toDone) { c.verifiedBy = me; c.doneAt = ymd(new Date()); }
    if (col !== 'done') { c.verifiedBy = ''; c.doneAt = ''; }
    if (col === 'done' && c.verifiedBy === c.owner) return setWarn(t('card.selfVerify'));
    close();
    void save(['cards', c.id, c]);
  };
  return (
    <form id="cardForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{old ? (old.archived ? t('card.fromSprint', { n: old.sprint }) : t('card.edit')) : t('card.new')}</h2>
      <Field label={t('card.what')} id="fTitle" value={title} onChange={setTitle} max={LIM.title} autoFocus={!ed.warn} />
      <Field label={t('card.proof')} id="fProof" value={proof} onChange={setProof} max={LIM.proof} multi rows={2} autoFocus={!!ed.warn} />
      <Warn id="fWarn" msg={warn} />
      <div className="two">
        <PersonSelect id="fOwner" value={owner} onChange={v => { setOwner(v); setTech(''); setGoal(''); }} />
        <label>{t('card.column')}
          <select id="fCol" value={col} onChange={e => setCol(e.target.value as Col)}>
            {COLS.map(([k]) => <option key={k} value={k}>{t('col.' + k)}</option>)}
          </select>
        </label>
      </div>
      <div className="two">
        <label>{t('card.goal')}
          <select id="fGoal" value={goal} onChange={e => setGoal(e.target.value)}>
            <option value="">{t('common.none')}</option>
            {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </label>
        <SkillSelect id="fSkill" value={skill} onChange={setSkill} />
      </div>
      <div className="two">
        <label>{t('card.size')}
          <select id="fSize" value={size} onChange={e => setSize(e.target.value as Size)}>
            {(['S', 'M', 'L'] as Size[]).map(s => <option key={s} value={s}>{t('size.' + s)}</option>)}
          </select>
        </label>
        <label>{t('card.tech')}
          <select id="fTech" value={tech} onChange={e => setTech(e.target.value)}>
            <option value="">{t('common.none')}</option>
            {techs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
      </div>
      <Field label={t('field.notes')} id="fNotes" value={notes} onChange={setNotes} max={LIM.notes} multi />
      <Buttons close={close} saveId="fSave" del={old ? <DeleteButton id="fDel" onDelete={() => { close(); void remove('cards', old.id); }} /> : undefined} />
    </form>
  );
}

// ---------- goal (running or finished; drafts use the formulator) ----------
type GoalEd = Extract<Editing, { kind: 'goal' }>;
const EDIT_STATUSES: GoalStatus[] = ['active', 'proof', 'done', 'dropped'];
function GoalDialog({ editing, close }: { editing: GoalEd | null; close: () => void }) {
  return (
    <Modal id="gdlg" open={!!editing} onClose={close} title={t('goal.title')}>
      {editing && <GoalForm key={editing.item.id} ed={editing} close={close} />}
    </Modal>
  );
}
export const measureFrom = (label: string, baseline: string, target: string, current: string): Measure | null | 'bad' => {
  const l = clean(label);
  if (!l) return null;
  const n = (s: string) => (s.trim() === '' ? NaN : Number(s));
  const b0 = n(baseline), tg = n(target), c = current.trim() === '' ? null : n(current);
  const ok = (x: number) => Number.isInteger(x) && x >= 0 && x <= MAX.measureValue;
  if (!ok(b0) || !ok(tg) || b0 === tg || (c !== null && !ok(c))) return 'bad';
  return { label: l, baseline: b0, target: tg, current: c };
};
function GoalForm({ ed, close }: { ed: GoalEd; close: () => void }) {
  const { me, askWho } = useApp();
  const old = ed.item;
  const [title, setTitle] = useState(old.title);
  const [doneWhen, setDoneWhen] = useState(old.doneWhen);
  const [skills, setSkills] = useState<string[]>(old.skills);
  const [status, setStatus] = useState<GoalStatus>(ed.status ?? old.status);
  const [proof, setProof] = useState(old.proof);
  const [due, setDue] = useState(old.due);
  const [ml, setMl] = useState(old.measure?.label ?? '');
  const [mb, setMb] = useState(old.measure ? String(old.measure.baseline) : '');
  const [mt, setMt] = useState(old.measure ? String(old.measure.target) : '');
  const [mc, setMc] = useState(old.measure?.current != null ? String(old.measure.current) : '');
  const [notes, setNotes] = useState(old.notes);
  const [warn, setWarn] = useState(ed.warn ? t(ed.warn) : '');

  const submit = () => {
    const tt = clean(title), p = clean(proof, true);
    if (!tt) return setWarn(t('goal.needTitle'));
    if ((status === 'proof' || status === 'done') && !p) return setWarn(t('goal.needProof'));
    const m = measureFrom(ml, mb, mt, mc);
    if (m === 'bad') return setWarn(t('measure.bad'));
    const toDone = status === 'done' && old.status !== 'done';
    if (toDone) { const why = verifyBlock(me, old.owner); if (why) { if (!me) askWho(); return setWarn(why); } }
    const g: Goal = {
      ...old, title: tt, doneWhen: clean(doneWhen, true), skills, status, proof: p, measure: m,
      due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '', notes: clean(notes, true),
      startDate: old.startDate || (status === 'active' ? today() : ''),
    };
    if (toDone) { g.verifiedBy = me; g.doneAt = ymd(new Date()); }
    if (status !== 'done') { g.verifiedBy = ''; g.doneAt = ''; }
    if (status === 'done' && g.verifiedBy === g.owner) return setWarn(t('goal.selfVerify'));
    close();
    void save(['goals', g.id, g]);
  };
  const route = old.owner ? PATHS[old.owner].route : [];
  return (
    <form id="goalForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{t('goal.edit', { name: old.owner ? NAMES[old.owner] : '' })}</h2>
      <Field label={t('goal.goal')} id="gTitle" value={title} onChange={setTitle} max={LIM.title} autoFocus={!ed.warn} />
      <Field label={t('goal.doneWhen')} id="gDoneWhen" value={doneWhen} onChange={setDoneWhen} max={LIM.doneWhen} multi rows={2} />
      <div className="two">
        <label>{t('goal.status')}
          <select id="gStatus" value={status} onChange={e => setStatus(e.target.value as GoalStatus)}>
            {EDIT_STATUSES.map(k => <option key={k} value={k}>{t('status.' + k)}</option>)}
          </select>
        </label>
        <label>{t('goal.due')}<input id="gDue" type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
      </div>
      <Field label={t('goal.proof')} id="gProof" value={proof} onChange={setProof} max={LIM.proof} multi rows={2} autoFocus={!!ed.warn} />
      <Warn id="gWarn" msg={warn} />
      <fieldset className="lk">
        <legend>{t('measure.legend')}</legend>
        <Field label={t('measure.label')} id="gMl" value={ml} onChange={setMl} max={LIM.measure} placeholder={t('measure.placeholder')} />
        <div className="three">
          <label>{t('measure.baseline')}<input id="gMb" type="number" min={0} value={mb} onChange={e => setMb(e.target.value)} /></label>
          <label>{t('measure.current')}<input id="gMc" type="number" min={0} value={mc} onChange={e => setMc(e.target.value)} /></label>
          <label>{t('measure.target')}<input id="gMt" type="number" min={0} value={mt} onChange={e => setMt(e.target.value)} /></label>
        </div>
      </fieldset>
      <SkillPicker value={skills} onChange={setSkills} suggested={route.slice(0, 12)} />
      <Field label={t('field.notes')} id="gNotes" value={notes} onChange={setNotes} max={LIM.notes} multi rows={2} />
      <Buttons close={close} saveId="gSave" del={<DeleteButton id="gDel" onDelete={() => { close(); void remove('goals', old.id); }} />} />
    </form>
  );
}

// ---------- check-in ----------
type CheckEd = Extract<Editing, { kind: 'checkin' }>;
const HEALTHS: Health[] = ['ok', 'risk', 'blocked'];
function CheckInDialog({ editing, close }: { editing: CheckEd | null; close: () => void }) {
  return (
    <Modal id="cdlg" open={!!editing} onClose={close} title={t('checkin.title')}>
      {editing && <CheckInForm key={editing.item.id} g={editing.item} close={close} />}
    </Modal>
  );
}
function CheckInForm({ g, close }: { g: Goal; close: () => void }) {
  const m = g.measure;
  const [cur, setCur] = useState(m ? String(m.current ?? m.baseline) : '');
  const [health, setHealth] = useState<Health>(g.health);
  const [warn, setWarn] = useState('');
  const submit = () => {
    let measure = m;
    if (m) {
      const c = Number(cur);
      if (!Number.isInteger(c) || c < 0 || c > MAX.measureValue) return setWarn(t('measure.bad'));
      measure = { ...m, current: c };
    }
    close();
    void save(['goals', g.id, { ...g, measure, health, checkIn: today() }]);
  };
  return (
    <form id="checkinForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{t('checkin.title')}: {g.title}</h2>
      {m && <label>{m.label} ({m.baseline} → {m.target})
        <input id="ciValue" type="number" min={0} value={cur} autoFocus onChange={e => setCur(e.target.value)} /></label>}
      <fieldset className="lk">
        <legend>{t('checkin.health')}</legend>
        {HEALTHS.map(h => <label key={h} className="chk"><input type="radio" name="ciHealth" value={h} checked={health === h} onChange={() => setHealth(h)} /> {t('health.' + h)}</label>)}
      </fieldset>
      <Warn id="ciWarn" msg={warn} />
      <Buttons close={close} saveId="ciSave" save={t('checkin.save')} />
    </form>
  );
}

// ---------- probe ----------
type ProbeEd = Extract<Editing, { kind: 'probe' }>;
const OUTCOMES: Exclude<ProbeOutcome, ''>[] = ['goal', 'later', 'notforme'];
function ProbeDialog({ editing, close }: { editing: ProbeEd | null; close: () => void }) {
  return (
    <Modal id="qdlg" open={!!editing} onClose={close} title={t('probe.title')}>
      {editing && <ProbeForm key={(editing.item?.id ?? 'new') + String(editing.closing)} ed={editing} close={close} />}
    </Modal>
  );
}
function ProbeForm({ ed, close }: { ed: ProbeEd; close: () => void }) {
  const { b, me, focus, startDraft } = useApp();
  const old = ed.item;
  const base: Partial<Probe> = old ?? ed.draft ?? {};
  const closing = !!ed.closing || (old ? !old.open : false);
  const [question, setQuestion] = useState(base.question ?? '');
  const [owner, setOwner] = useState<Owner>(base.owner || me || focus);
  const [hours, setHours] = useState(String(base.hours ?? 2));
  const [skills, setSkills] = useState<string[]>(base.skills ?? []);
  const [finding, setFinding] = useState(base.finding ?? '');
  const [outcome, setOutcome] = useState<ProbeOutcome>(base.outcome ?? '');
  const [warn, setWarn] = useState('');

  const submit = () => {
    const q = clean(question), f = clean(finding, true), h = Number(hours);
    if (!q) return setWarn(t('probe.needQuestion'));
    if (!Number.isInteger(h) || h < 1 || h > MAX.probeHours) return setWarn(t('probe.badHours', { max: MAX.probeHours }));
    if (closing && (!f || !outcome)) return setWarn(t('probe.needFinding'));
    const p: Probe = {
      id: old?.id ?? uid('q'), question: q, owner, hours: h, open: !closing, finding: f, outcome: closing ? outcome : '',
      skills, sprint: old?.sprint ?? b.meta.num, closedAt: closing ? (old?.closedAt || ymd(new Date())) : '', _v: old?._v,
    };
    void save(['probes', p.id, p]);
    close();
    const spawn = closing && outcome === 'goal' && owner && ![...b.goals.values()].some(g => g.fromProbe === p.id);
    if (spawn) startDraft(owner as PersonId, { skills, fromProbe: p.id, title: q.slice(0, LIM.title), notes: t('probe.fromNote', { q }).slice(0, LIM.notes) });
  };
  const route = owner ? PATHS[owner].route : [];
  return (
    <form id="probeForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{closing ? t('probe.close') : old ? t('probe.edit') : t('probe.new')}</h2>
      <p className="small" style={{ margin: 0 }}>{t('probe.explain')}</p>
      <Field label={t('probe.question')} id="qQuestion" value={question} onChange={setQuestion} max={LIM.question} autoFocus={!closing}
        placeholder={t('probe.placeholder')} />
      <div className="two">
        <PersonSelect id="qOwner" value={owner} onChange={setOwner} />
        <label>{t('probe.hours')}<input id="qHours" type="number" min={1} max={MAX.probeHours} value={hours} onChange={e => setHours(e.target.value)} /></label>
      </div>
      <SkillPicker value={skills} onChange={setSkills} suggested={route.slice(0, 12)} legend={t('probe.skills')} />
      {closing && <>
        <Field label={t('probe.finding')} id="qFinding" value={finding} onChange={setFinding} max={LIM.finding} multi rows={4} autoFocus />
        <fieldset className="lk">
          <legend>{t('probe.next')}</legend>
          {OUTCOMES.map(k => (
            <label key={k} className="chk"><input type="radio" name="qOutcome" value={k} checked={outcome === k} onChange={() => setOutcome(k)} /> {t('outcome.' + k)}</label>
          ))}
        </fieldset>
      </>}
      <Warn id="qWarn" msg={warn} />
      <Buttons close={close} saveId="qSave" save={closing ? t('probe.closeBtn') : undefined}
        del={old ? <DeleteButton id="qDel" onDelete={() => { close(); void remove('probes', old.id); }} /> : undefined} />
    </form>
  );
}

// ---------- technology ----------
type TechEd = Extract<Editing, { kind: 'tech' }>;
function TechDialog({ editing, close }: { editing: TechEd | null; close: () => void }) {
  return (
    <Modal id="tdlg" open={!!editing} onClose={close} title={t('tech.title')}>
      {editing && <TechForm key={editing.item?.id ?? 'new'} old={editing.item} close={close} />}
    </Modal>
  );
}
function TechForm({ old, close }: { old?: Tech; close: () => void }) {
  const { b, me, focus } = useApp();
  const [name, setName] = useState(old?.name ?? '');
  const [owner, setOwner] = useState<Owner>(old?.owner || me || focus);
  const [skill, setSkill] = useState(old?.skill ?? '');
  const [links, setLinks] = useState(Array.from({ length: MAX.links }, (_, i) => old?.links[i] ?? { u: '', t: '' }));
  const [caps, setCaps] = useState(old ? old.caps.map(c => c.t).join('\n') : '');
  const [notes, setNotes] = useState(old?.notes ?? '');
  const [warn, setWarn] = useState('');
  const capLines = caps.split('\n').filter(s => s.trim());

  const submit = () => {
    const n = clean(name);
    if (!n) return setWarn(t('tech.needName'));
    const ls = [];
    for (let i = 0; i < links.length; i++) {
      const lt = clean(links[i]?.t), u = (links[i]?.u ?? '').trim();
      if (!lt && !u) continue;
      if (!u) return setWarn(t('tech.linkNoUrl', { n: i + 1 }));
      if (!okUrl(u)) return setWarn(t('tech.linkBad', { n: i + 1 }));
      ls.push({ t: lt, u });
    }
    const lines = [...new Set(caps.split('\n').map(s => clean(s)).filter(Boolean))];
    if (lines.length > MAX.caps) return setWarn(t('tech.tooManyCaps', { n: MAX.caps }));
    if (lines.some(s => s.length > LIM.cap)) return setWarn(t('tech.capTooLong', { n: LIM.cap }));
    if ((!old || old.owner !== owner) && [...b.techs.values()].filter(x => x.owner === owner).length >= MAX.techPerPerson)
      return setWarn(t('tech.tooMany', { n: MAX.techPerPerson }));
    const prev = new Map((old?.caps ?? []).map(c => [c.t, c.done]));
    const tc: Tech = { id: old?.id ?? uid('t'), name: n, owner, skill, links: ls, caps: lines.map(s => ({ t: s, done: !!prev.get(s) })), notes: clean(notes, true), _v: old?._v };
    close();
    void save(['tech', tc.id, tc]);
  };
  return (
    <form id="techForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{old ? t('tech.edit') : t('tech.new')}</h2>
      <Field label={t('tech.name')} id="tName" value={name} onChange={setName} max={LIM.tname} autoFocus placeholder="Burp Suite" />
      <div className="two">
        <PersonSelect id="tOwner" value={owner} onChange={setOwner} />
        <SkillSelect id="tSkill" value={skill} onChange={setSkill} />
      </div>
      <fieldset className="lk">
        <legend>{t('tech.links', { n: MAX.links })}</legend>
        {links.map((l, i) => (
          <div className="lrow" key={i}>
            <input maxLength={LIM.ltitle} placeholder={t('tech.linkTitle')} aria-label={t('tech.linkTitleN', { n: i + 1 })} value={l.t}
              onChange={e => setLinks(links.map((x, j) => (j === i ? { ...x, t: e.target.value } : x)))} />
            <input maxLength={LIM.url} inputMode="url" spellCheck={false} autoComplete="off" placeholder="https://" aria-label={t('tech.linkUrlN', { n: i + 1 })}
              value={l.u} onChange={e => setLinks(links.map((x, j) => (j === i ? { ...x, u: e.target.value } : x)))} />
          </div>
        ))}
      </fieldset>
      <label>{t('tech.caps', { n: MAX.caps })}
        <textarea id="tCaps" rows={4} value={caps} maxLength={MAX.caps * (LIM.cap + 1)} onChange={e => setCaps(e.target.value)} placeholder={t('tech.capsPlaceholder')} />
        <span className={'cnt' + (capLines.length > MAX.caps ? ' hot' : '')}>{capLines.length} / {MAX.caps}</span>
      </label>
      <Field label={t('field.notes')} id="tNotes" value={notes} onChange={setNotes} max={LIM.tnotes} multi rows={2} />
      <Warn id="tWarn" msg={warn} />
      <Buttons close={close} del={old ? <DeleteButton id="tDel" onDelete={() => { close(); void remove('tech', old.id); }} /> : undefined} />
    </form>
  );
}

// ---------- member ----------
type PersonEd = Extract<Editing, { kind: 'person' }>;
function PersonDialog({ editing, close }: { editing: PersonEd | null; close: () => void }) {
  return (
    <Modal id="pdlg" open={!!editing} onClose={close} title={t('person.title')}>
      {editing && <PersonForm key={editing.id} id={editing.id} close={close} />}
    </Modal>
  );
}
function PersonForm({ id, close }: { id: PersonId; close: () => void }) {
  const { b } = useApp();
  const p = b.people[id] ?? { role: '', track: 'undecided' as Track, goal: '' };
  const [role, setRole] = useState(p.role);
  const [track, setTrack] = useState<Track>(p.track);
  const [goal, setGoal] = useState(p.goal);
  return (
    <form id="personForm" onSubmit={e => { e.preventDefault(); close(); void save(['people', id, { role: clean(role), track, goal: clean(goal, true), _v: p._v }]); }}>
      <h2>{t('person.edit', { name: NAMES[id] })}</h2>
      <Field label={t('person.role')} id="pRole" value={role} onChange={setRole} max={LIM.role} autoFocus />
      <label>{t('person.track')}
        <select id="pTrack" value={track} onChange={e => setTrack(e.target.value as Track)}>
          {TRACKS.map(([k]) => <option key={k} value={k}>{t('track.' + k)}</option>)}
        </select>
      </label>
      <Field label={t('person.focus')} id="pGoal" value={goal} onChange={setGoal} max={LIM.goal} multi rows={3} />
      <Buttons close={close} />
    </form>
  );
}

// ---------- who am I ----------
export function WhoDialog({ open, onPick }: { open: boolean; onPick: (p: PersonId | null) => void }) {
  return (
    <Modal id="wdlg" open={open} onClose={() => onPick(null)} title={t('who.title')}>
      <form onSubmit={e => e.preventDefault()}>
        <h2>{t('who.title')}</h2>
        <p className="small" style={{ margin: 0 }}>{t('who.explain')}</p>
        <div className="wb" id="whoBtns">
          {PIDS.map(p => <button type="button" key={p} data-who={p} style={style(colorOf(p))} onClick={() => onPick(p)}>{NAMES[p]}</button>)}
        </div>
      </form>
    </Modal>
  );
}
