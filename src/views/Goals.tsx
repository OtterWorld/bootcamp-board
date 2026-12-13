import { useState } from 'react';
import { seedPerson } from '../data/seed';
import { note, save } from '../data/store';
import { PATHS } from '../library/paths';
import { skillName } from '../library/skills';
import { NAMES, PIDS } from '../model/constants';
import { goalProgress } from '../model/progress';
import { fmtDay, parseDay, ymd } from '../model/text';
import type { Goal, PersonId, Probe } from '../model/types';
import { Linked, style } from '../ui/common';
import { colorOf, hit, useApp } from '../ui/ctx';
import { verifyBlock } from '../ui/dialogs';

const STATUS_LABEL = { active: 'ACTIVE', proof: 'PROOF PENDING', done: 'DONE', dropped: 'DROPPED' } as const;
const OUTCOME_LABEL = { '': '', goal: 'became a goal', later: 'later', notforme: 'not for me' } as const;

export function Goals() {
  const { filter } = useApp();
  const people = PIDS.filter(p => filter === 'all' || p === filter);
  return (
    <section id="goalsView">
      <div className="shd">
        <div>
          <h2>Goals and probes</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>
            <b>Goals</b> are short and tangible: one or two weeks, ending in something you can show.
            {' '}<b>Probes</b> are time-boxed questions about what you don't know yet; each one ends in a decision.
          </p>
        </div>
      </div>
      {people.map(p => <PersonGoals key={p} pid={p} />)}
    </section>
  );
}

function PersonGoals({ pid }: { pid: PersonId }) {
  const { b, query, edit } = useApp();
  const [showDone, setShowDone] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const goals = [...b.goals.values()].filter(g => g.owner === pid && hit(query, g.title, g.doneWhen, g.notes, g.proof));
  const probes = [...b.probes.values()].filter(q => q.owner === pid && hit(query, q.question, q.finding));
  const live = goals.filter(g => g.status === 'active' || g.status === 'proof').sort((x, y) => (x.due || '9').localeCompare(y.due || '9'));
  const past = goals.filter(g => g.status === 'done' || g.status === 'dropped').sort((x, y) => y.doneAt.localeCompare(x.doneAt));
  const open = probes.filter(q => q.open);
  const closed = probes.filter(q => !q.open).sort((x, y) => y.closedAt.localeCompare(x.closedAt));
  const nothing = ![...b.goals.values()].some(g => g.owner === pid) && ![...b.probes.values()].some(q => q.owner === pid);

  return (
    <div className="panel" style={{ ...style(colorOf(pid)), borderTop: '3px solid var(--c)', marginBottom: 16 }} data-person={pid}>
      <div className="sec" style={{ marginTop: 0 }}>
        <div>
          <h3 style={{ color: 'var(--c)' }}>{NAMES[pid]}</h3>
          <p>{PATHS[pid].headline}</p>
        </div>
        <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-sm" data-new-goal={pid} onClick={() => edit({ kind: 'goal', draft: { owner: pid } })}>+ Goal</button>
          <button className="btn-sm" data-new-probe={pid} onClick={() => edit({ kind: 'probe', draft: { owner: pid } })}>+ Probe</button>
        </span>
      </div>
      {nothing && (
        <div className="seed">
          <span>No goals yet. Load three starter goals and two probes picked for {NAMES[pid]}?</span>
          <button className="pri btn-sm" data-seed={pid} disabled={seeding}
            onClick={async () => { setSeeding(true); await seedPerson(b, pid); setSeeding(false); }}>{seeding ? 'Loading…' : 'Load starter goals'}</button>
        </div>
      )}
      <div className="goals">
        {live.map(g => <GoalCard key={g.id} g={g} />)}
        {open.map(q => <ProbeCard key={q.id} q={q} />)}
        {!live.length && !open.length && !nothing && <div className="empty">Nothing active. Pick a suggested skill on the Map or Skills tab and make it a goal.</div>}
      </div>
      {(past.length > 0 || closed.length > 0) && (
        <>
          <button className="linkish" style={{ marginTop: 12 }} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide' : 'Show'} finished ({past.length} goals, {closed.length} probes)
          </button>
          {showDone && <div className="goals" style={{ marginTop: 10 }}>
            {past.map(g => <GoalCard key={g.id} g={g} />)}
            {closed.map(q => <ProbeCard key={q.id} q={q} />)}
          </div>}
        </>
      )}
    </div>
  );
}

function SkillPills({ ids }: { ids: string[] }) {
  const { openSkill } = useApp();
  if (!ids.length) return null;
  return <div className="row">{ids.map(k => <button key={k} className="pill skill" style={{ minHeight: 0 }} onClick={() => openSkill(k)}>{skillName(k)}</button>)}</div>;
}

function GoalCard({ g }: { g: Goal }) {
  const { b, me, edit, askWho } = useApp();
  const pr = goalProgress(b, g);
  const verify = () => {
    const why = verifyBlock(me, g.owner);
    if (why) { if (!me) askWho(); else note(why); return; }
    void save(['goals', g.id, { ...g, status: 'done', verifiedBy: me, doneAt: ymd(new Date()) }]);
  };
  const from = g.fromProbe ? b.probes.get(g.fromProbe) : undefined;
  return (
    <article className={'goal-card' + (g.status === 'done' ? ' done' : '')} style={style(colorOf(g.owner))} data-goal={g.id}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className={'status ' + g.status}>{STATUS_LABEL[g.status]}{g.status === 'done' && g.verifiedBy ? ' · ' + NAMES[g.verifiedBy] : ''}</span>
        {g.due && g.status !== 'done' && <span className="small">by {fmtDay(parseDay(g.due))}</span>}
        {g.doneAt && <span className="small">{fmtDay(parseDay(g.doneAt))}</span>}
      </div>
      <h4>{g.title}</h4>
      {g.doneWhen && <div className="dw"><b>Done when:</b> {g.doneWhen}</div>}
      {g.proof && <div className="dw"><b>Proof:</b> <Linked text={g.proof} /></div>}
      <SkillPills ids={g.skills} />
      {pr.total > 0 && <div className="small">{pr.done} of {pr.total} steps done<div className="track" style={{ margin: '4px 0 0' }}><i style={{ width: pr.done / pr.total * 100 + '%', background: 'var(--c)' }} /></div></div>}
      {from && <div className="small">From the probe: {from.question}</div>}
      <div className="acts">
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {g.status === 'active' && <>
            <button className="btn-sm" onClick={() => edit({ kind: 'card', draft: { owner: g.owner, goal: g.id, skill: g.skills[0] ?? '' } })}>+ Step</button>
            <button className="btn-sm" data-submit={g.id} onClick={() => edit({ kind: 'goal', item: { ...g, status: 'proof' }, warn: 'Add the proof, then save to ask a teammate to verify.' })}>Submit proof</button>
          </>}
          {g.status === 'proof' && <button className="btn-sm ver" data-verify={g.id} disabled={me === g.owner} onClick={verify}>
            {me === g.owner ? 'Waiting for a teammate' : 'Verify proof'}</button>}
        </span>
        <button className="btn-sm" onClick={() => edit({ kind: 'goal', item: g })}>Edit</button>
      </div>
    </article>
  );
}

function ProbeCard({ q }: { q: Probe }) {
  const { edit } = useApp();
  return (
    <article className="goal-card probe" style={style(colorOf(q.owner))} data-probe={q.id}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="box">PROBE · {q.hours} h time box</span>
        {!q.open && <span className="small">{OUTCOME_LABEL[q.outcome]}{q.closedAt ? ' · ' + fmtDay(parseDay(q.closedAt)) : ''}</span>}
      </div>
      <h4>{q.question}</h4>
      {q.finding && <div className="dw"><b>Found:</b> <Linked text={q.finding} /></div>}
      <SkillPills ids={q.skills} />
      <div className="acts">
        {q.open ? <button className="btn-sm pri" data-close-probe={q.id} onClick={() => edit({ kind: 'probe', item: q, closing: true })}>Time's up: close it</button> : <span />}
        <button className="btn-sm" onClick={() => edit({ kind: 'probe', item: q })}>Edit</button>
      </div>
    </article>
  );
}
