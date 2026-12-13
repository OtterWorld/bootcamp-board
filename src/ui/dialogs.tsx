import { useState } from 'react';
import { remove, save } from '../data/store';
import { PATHS } from '../library/paths';
import { COLS, LIM, MAX, NAMES, PIDS, TRACKS } from '../model/constants';
import { clean, okUrl, uid, ymd } from '../model/text';
import type { Card, Col, Goal, GoalStatus, Owner, PersonId, Probe, ProbeOutcome, Size, Tech, Track } from '../model/types';
import { DeleteButton, Field, Modal, PersonSelect, SkillPicker, SkillSelect, Warn, style } from './common';
import { colorOf, useApp, type Editing } from './ctx';

/** Why the current person can't sign off this owner's work, or '' when they can. */
export function verifyBlock(me: Owner, owner: Owner): string {
  if (!me) return 'Pick who you are first, so the verification is signed.';
  if (me === owner) return 'A teammate has to verify your proof. Ask ' + PIDS.filter(x => x !== owner).map(x => NAMES[x]).join(' or ') + '.';
  return '';
}

export function Dialogs({ editing, close }: { editing: Editing; close: () => void }) {
  return (
    <>
      <CardDialog editing={editing?.kind === 'card' ? editing : null} close={close} />
      <GoalDialog editing={editing?.kind === 'goal' ? editing : null} close={close} />
      <ProbeDialog editing={editing?.kind === 'probe' ? editing : null} close={close} />
      <TechDialog editing={editing?.kind === 'tech' ? editing : null} close={close} />
      <PersonDialog editing={editing?.kind === 'person' ? editing : null} close={close} />
    </>
  );
}

// ---------- card ----------
type CardEd = Extract<Editing, { kind: 'card' }>;
function CardDialog({ editing, close }: { editing: CardEd | null; close: () => void }) {
  return (
    <Modal id="dlg" open={!!editing} onClose={close} title="Card">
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
  const [warn, setWarn] = useState(ed.warn ?? '');
  const techs = [...b.techs.values()].filter(t => t.owner === owner).sort((x, y) => x.name.localeCompare(y.name));
  const goals = [...b.goals.values()].filter(g => g.owner === owner && (g.status === 'active' || g.status === 'proof' || g.id === goal));

  const submit = () => {
    const t = clean(title), p = clean(proof, true);
    if (!t) return setWarn('Write what the card is about first.');
    if ((col === 'proof' || col === 'done') && !p) return setWarn('Add the proof of done before this card can move on.');
    const toDone = col === 'done' && (!old || old.col !== 'done');
    if (toDone) { const why = verifyBlock(me, owner); if (why) { if (!me) askWho(); return setWarn(why); } }
    const c: Card = {
      id: old?.id ?? uid('c'), title: t, proof: p, notes: clean(notes, true), owner, col, skill, size,
      tech: b.techs.has(tech) ? tech : '', goal: b.goals.has(goal) ? goal : '', sprint: old?.sprint ?? b.meta.num,
      ord: !old || old.col !== col ? Date.now() : old.ord, verifiedBy: old?.verifiedBy ?? '', doneAt: old?.doneAt ?? '',
      archived: old?.archived ?? false,
    };
    if (toDone) { c.verifiedBy = me; c.doneAt = ymd(new Date()); }
    if (col !== 'done') { c.verifiedBy = ''; c.doneAt = ''; }
    if (col === 'done' && c.verifiedBy === c.owner) return setWarn('The person who verified this card cannot also own it.');
    close();
    void save(['cards', c.id, c]);
  };
  return (
    <form id="cardForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{old ? (old.archived ? 'Card from sprint ' + old.sprint : 'Edit card') : 'New card'}</h2>
      <Field label="What will you do?" id="fTitle" value={title} onChange={setTitle} max={LIM.title} autoFocus={!ed.warn} />
      <Field label="Proof of done (a link or a short description)" id="fProof" value={proof} onChange={setProof} max={LIM.proof} multi rows={2} autoFocus={!!ed.warn} />
      <Warn id="fWarn" msg={warn} />
      <div className="two">
        <PersonSelect id="fOwner" value={owner} onChange={v => { setOwner(v); setTech(''); setGoal(''); }} />
        <label>Column
          <select id="fCol" value={col} onChange={e => setCol(e.target.value as Col)}>
            {COLS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className="two">
        <label>Goal it moves forward
          <select id="fGoal" value={goal} onChange={e => setGoal(e.target.value)}>
            <option value="">None</option>
            {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </label>
        <SkillSelect id="fSkill" value={skill} onChange={setSkill} />
      </div>
      <div className="two">
        <label>Size
          <select id="fSize" value={size} onChange={e => setSize(e.target.value as Size)}>
            <option value="S">S · 10 XP · under 2 hours</option>
            <option value="M">M · 25 XP · an evening</option>
            <option value="L">L · 50 XP · several sessions</option>
          </select>
        </label>
        <label>Technology
          <select id="fTech" value={tech} onChange={e => setTech(e.target.value)}>
            <option value="">None</option>
            {techs.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>
      <Field label="Notes" id="fNotes" value={notes} onChange={setNotes} max={LIM.notes} multi />
      <div className="btns">
        {old ? <DeleteButton id="fDel" onDelete={() => { close(); void remove('cards', old.id); }} /> : <span />}
        <span style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={close}>Cancel</button>
          <button className="pri" id="fSave">Save</button>
        </span>
      </div>
    </form>
  );
}

// ---------- goal ----------
type GoalEd = Extract<Editing, { kind: 'goal' }>;
const GOAL_STATUSES: [GoalStatus, string][] = [['active', 'Active'], ['proof', 'Proof pending'], ['done', 'Done (verified)'], ['dropped', 'Dropped']];
function GoalDialog({ editing, close }: { editing: GoalEd | null; close: () => void }) {
  return (
    <Modal id="gdlg" open={!!editing} onClose={close} title="Goal">
      {editing && <GoalForm key={editing.item?.id ?? 'new'} ed={editing} close={close} />}
    </Modal>
  );
}
function GoalForm({ ed, close }: { ed: GoalEd; close: () => void }) {
  const { b, me, focus, askWho } = useApp();
  const old = ed.item;
  const base: Partial<Goal> = old ?? ed.draft ?? {};
  const [title, setTitle] = useState(base.title ?? '');
  const [owner, setOwner] = useState<Owner>(base.owner || me || focus);
  const [doneWhen, setDoneWhen] = useState(base.doneWhen ?? '');
  const [skills, setSkills] = useState<string[]>(base.skills ?? []);
  const [status, setStatus] = useState<GoalStatus>(base.status ?? 'active');
  const [proof, setProof] = useState(base.proof ?? '');
  const [due, setDue] = useState(base.due ?? '');
  const [notes, setNotes] = useState(base.notes ?? '');
  const [warn, setWarn] = useState(ed.warn ?? '');

  const submit = () => {
    const t = clean(title), p = clean(proof, true);
    if (!t) return setWarn('Name the goal first.');
    if ((status === 'proof' || status === 'done') && !p) return setWarn('Add the proof (a link or what you can show) first.');
    const toDone = status === 'done' && old?.status !== 'done';
    if (toDone) { const why = verifyBlock(me, owner); if (why) { if (!me) askWho(); return setWarn(why); } }
    const g: Goal = {
      id: old?.id ?? uid('g'), title: t, owner, doneWhen: clean(doneWhen, true), skills, status, proof: p,
      verifiedBy: old?.verifiedBy ?? '', doneAt: old?.doneAt ?? '', due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '',
      fromProbe: base.fromProbe ?? '', sprint: old?.sprint ?? b.meta.num, notes: clean(notes, true),
    };
    if (toDone) { g.verifiedBy = me; g.doneAt = ymd(new Date()); }
    if (status !== 'done') { g.verifiedBy = ''; g.doneAt = ''; }
    if (status === 'done' && g.verifiedBy === g.owner) return setWarn('The person who verified this goal cannot also own it.');
    close();
    void save(['goals', g.id, g]);
  };
  const route = isPersonId(owner) ? PATHS[owner].route : [];
  return (
    <form id="goalForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{old ? 'Edit goal' : 'New goal'}</h2>
      <p className="small" style={{ margin: 0 }}>A goal is short (one or two weeks) and ends in something you can show.</p>
      <Field label="Goal" id="gTitle" value={title} onChange={setTitle} max={LIM.title} autoFocus placeholder="Harden SSH on my VPS" />
      <Field label="Done when (what you will show)" id="gDoneWhen" value={doneWhen} onChange={setDoneWhen} max={LIM.doneWhen} multi rows={2}
        placeholder="ssh-audit shows no red findings and login is key-only" />
      <div className="two">
        <PersonSelect id="gOwner" value={owner} onChange={setOwner} />
        <label>Status
          <select id="gStatus" value={status} onChange={e => setStatus(e.target.value as GoalStatus)}>
            {GOAL_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>
      <SkillPicker value={skills} onChange={setSkills} suggested={route.slice(0, 12)} />
      <Field label="Proof (needed for proof pending and done)" id="gProof" value={proof} onChange={setProof} max={LIM.proof} multi rows={2} />
      <Warn id="gWarn" msg={warn} />
      <label>Target date (optional)<input id="gDue" type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
      <Field label="Notes" id="gNotes" value={notes} onChange={setNotes} max={LIM.notes} multi rows={2} />
      <div className="btns">
        {old ? <DeleteButton id="gDel" onDelete={() => { close(); void remove('goals', old.id); }} /> : <span />}
        <span style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={close}>Cancel</button>
          <button className="pri" id="gSave">Save</button>
        </span>
      </div>
    </form>
  );
}
const isPersonId = (o: Owner): o is PersonId => o !== '';

// ---------- probe ----------
type ProbeEd = Extract<Editing, { kind: 'probe' }>;
const OUTCOMES: [Exclude<ProbeOutcome, ''>, string][] = [['goal', 'Worth it: make it a goal'], ['later', 'Interesting, but later'], ['notforme', 'Not for me']];
function ProbeDialog({ editing, close }: { editing: ProbeEd | null; close: () => void }) {
  return (
    <Modal id="qdlg" open={!!editing} onClose={close} title="Probe">
      {editing && <ProbeForm key={(editing.item?.id ?? 'new') + String(editing.closing)} ed={editing} close={close} />}
    </Modal>
  );
}
function ProbeForm({ ed, close }: { ed: ProbeEd; close: () => void }) {
  const { b, me, focus, edit } = useApp();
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
    if (!q) return setWarn('Write the question first.');
    if (!Number.isInteger(h) || h < 1 || h > MAX.probeHours) return setWarn('Time box: 1 to ' + MAX.probeHours + ' hours.');
    if (closing && (!f || !outcome)) return setWarn('Write what you found and pick what happens next.');
    const p: Probe = {
      id: old?.id ?? uid('q'), question: q, owner, hours: h, open: !closing, finding: f, outcome: closing ? outcome : '',
      skills, sprint: old?.sprint ?? b.meta.num, closedAt: closing ? (old?.closedAt || ymd(new Date())) : '',
    };
    void save(['probes', p.id, p]);
    const spawn = closing && outcome === 'goal' && ![...b.goals.values()].some(g => g.fromProbe === p.id);
    if (spawn) edit({ kind: 'goal', draft: { owner, skills, fromProbe: p.id, notes: 'From the probe: ' + q } });
    else close();
  };
  const route = isPersonId(owner) ? PATHS[owner].route : [];
  return (
    <form id="probeForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{closing ? 'Close the probe' : old ? 'Edit probe' : 'New probe'}</h2>
      <p className="small" style={{ margin: 0 }}>A probe is a time-boxed question about something you don't know yet. When the time is up, write what you found and decide.</p>
      <Field label="Question" id="qQuestion" value={question} onChange={setQuestion} max={LIM.question} autoFocus={!closing}
        placeholder="Is Wazuh light enough for our small servers?" />
      <div className="two">
        <PersonSelect id="qOwner" value={owner} onChange={setOwner} />
        <label>Time box (hours)<input id="qHours" type="number" min={1} max={MAX.probeHours} value={hours} onChange={e => setHours(e.target.value)} /></label>
      </div>
      <SkillPicker value={skills} onChange={setSkills} suggested={route.slice(0, 12)} />
      {closing && <>
        <Field label="What did you find?" id="qFinding" value={finding} onChange={setFinding} max={LIM.finding} multi rows={4} autoFocus />
        <fieldset className="lk">
          <legend>What happens next?</legend>
          {OUTCOMES.map(([k, l]) => (
            <label key={k} className="chk"><input type="radio" name="qOutcome" value={k} checked={outcome === k} onChange={() => setOutcome(k)} /> {l}</label>
          ))}
        </fieldset>
      </>}
      <Warn id="qWarn" msg={warn} />
      <div className="btns">
        {old ? <DeleteButton id="qDel" onDelete={() => { close(); void remove('probes', old.id); }} /> : <span />}
        <span style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={close}>Cancel</button>
          <button className="pri" id="qSave">{closing ? 'Close probe' : 'Save'}</button>
        </span>
      </div>
    </form>
  );
}

// ---------- technology ----------
type TechEd = Extract<Editing, { kind: 'tech' }>;
function TechDialog({ editing, close }: { editing: TechEd | null; close: () => void }) {
  return (
    <Modal id="tdlg" open={!!editing} onClose={close} title="Technology">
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
    if (!n) return setWarn('Give the technology a name.');
    const ls = [];
    for (let i = 0; i < links.length; i++) {
      const t = clean(links[i]?.t), u = (links[i]?.u ?? '').trim();
      if (!t && !u) continue;
      if (!u) return setWarn('Link ' + (i + 1) + ' has a title but no address.');
      if (!okUrl(u)) return setWarn('Link ' + (i + 1) + ' needs a full address that starts with https://');
      ls.push({ t, u });
    }
    const lines = [...new Set(caps.split('\n').map(s => clean(s)).filter(Boolean))];
    if (lines.length > MAX.caps) return setWarn('Up to ' + MAX.caps + ' capabilities. Merge or remove some.');
    if (lines.some(s => s.length > LIM.cap)) return setWarn('Keep each capability under ' + LIM.cap + ' characters.');
    if ((!old || old.owner !== owner) && [...b.techs.values()].filter(t => t.owner === owner).length >= MAX.techPerPerson)
      return setWarn('Each person can have up to ' + MAX.techPerPerson + ' technologies.');
    const prev = new Map((old?.caps ?? []).map(c => [c.t, c.done]));
    const t: Tech = { id: old?.id ?? uid('t'), name: n, owner, skill, links: ls, caps: lines.map(s => ({ t: s, done: !!prev.get(s) })), notes: clean(notes, true) };
    close();
    void save(['tech', t.id, t]);
  };
  return (
    <form id="techForm" onSubmit={e => { e.preventDefault(); submit(); }}>
      <h2>{old ? 'Edit technology' : 'New technology'}</h2>
      <Field label="Name" id="tName" value={name} onChange={setName} max={LIM.tname} autoFocus placeholder="Burp Suite" />
      <div className="two">
        <PersonSelect id="tOwner" value={owner} onChange={setOwner} />
        <SkillSelect id="tSkill" value={skill} onChange={setSkill} />
      </div>
      <fieldset className="lk">
        <legend>Where you learn it (up to {MAX.links} links)</legend>
        {links.map((l, i) => (
          <div className="lrow" key={i}>
            <input maxLength={LIM.ltitle} placeholder="Title (optional)" aria-label={'Link ' + (i + 1) + ' title'} value={l.t}
              onChange={e => setLinks(links.map((x, j) => (j === i ? { ...x, t: e.target.value } : x)))} />
            <input maxLength={LIM.url} inputMode="url" spellCheck={false} autoComplete="off" placeholder="https://" aria-label={'Link ' + (i + 1) + ' address'}
              value={l.u} onChange={e => setLinks(links.map((x, j) => (j === i ? { ...x, u: e.target.value } : x)))} />
          </div>
        ))}
      </fieldset>
      <label>What you can do with it (one per line, up to {MAX.caps})
        <textarea id="tCaps" rows={4} value={caps} maxLength={MAX.caps * (LIM.cap + 1)} onChange={e => setCaps(e.target.value)}
          placeholder={'I can intercept and replay a request\nI can use Intruder for a simple brute force'} />
        <span className={'cnt' + (capLines.length > MAX.caps ? ' hot' : '')}>{capLines.length} of {MAX.caps} lines</span>
      </label>
      <Field label="Notes" id="tNotes" value={notes} onChange={setNotes} max={LIM.tnotes} multi rows={2} />
      <Warn id="tWarn" msg={warn} />
      <div className="btns">
        {old ? <DeleteButton id="tDel" onDelete={() => { close(); void remove('tech', old.id); }} /> : <span />}
        <span style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={close}>Cancel</button>
          <button className="pri">Save</button>
        </span>
      </div>
    </form>
  );
}

// ---------- member ----------
type PersonEd = Extract<Editing, { kind: 'person' }>;
function PersonDialog({ editing, close }: { editing: PersonEd | null; close: () => void }) {
  return (
    <Modal id="pdlg" open={!!editing} onClose={close} title="Member">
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
    <form id="personForm" onSubmit={e => { e.preventDefault(); close(); void save(['people', id, { role: clean(role), track, goal: clean(goal, true) }]); }}>
      <h2>Edit {NAMES[id]}</h2>
      <Field label="Day job" id="pRole" value={role} onChange={setRole} max={LIM.role} autoFocus />
      <label>Track
        <select id="pTrack" value={track} onChange={e => setTrack(e.target.value as Track)}>
          {TRACKS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <Field label="Sprint focus (one sentence)" id="pGoal" value={goal} onChange={setGoal} max={LIM.goal} multi rows={3} />
      <div className="btns"><span /><span style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={close}>Cancel</button><button className="pri">Save</button></span></div>
    </form>
  );
}

// ---------- who am I ----------
export function WhoDialog({ open, onPick }: { open: boolean; onPick: (p: PersonId | null) => void }) {
  return (
    <Modal id="wdlg" open={open} onClose={() => onPick(null)} title="Who are you?">
      <form onSubmit={e => e.preventDefault()}>
        <h2>Who are you?</h2>
        <p className="small" style={{ margin: 0 }}>Saved on this device. It signs your verifications and retro notes.</p>
        <div className="wb" id="whoBtns">
          {PIDS.map(p => <button type="button" key={p} data-who={p} style={style(colorOf(p))} onClick={() => onPick(p)}>{NAMES[p]}</button>)}
        </div>
      </form>
    </Modal>
  );
}
