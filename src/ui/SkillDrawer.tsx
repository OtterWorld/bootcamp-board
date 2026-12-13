import { useEffect, useMemo, useRef } from 'react';
import { PATHS } from '../library/paths';
import { AREAS, SKILL } from '../library/skills';
import { NAMES, PIDS } from '../model/constants';
import { skillStates, type SkillState } from '../model/progress';
import { style } from './common';
import { colorOf, useApp } from './ctx';

const WORD: Record<SkillState, string> = { owned: 'proven', active: 'in progress', scouted: 'scouted', next: 'ready to start', fog: 'not started' };

export function SkillDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { b, focus, edit, openSkill } = useApp();
  const s = SKILL.get(id);
  const ref = useRef<HTMLDivElement>(null);
  const states = useMemo(() => PIDS.map(p => [p, skillStates(b, p).get(id) ?? 'fog'] as const), [b, id]);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [id, onClose]);
  if (!s) return null;
  const area = AREAS.find(([a]) => a === s.area)?.[1] ?? s.area;
  const goals = [...b.goals.values()].filter(g => g.skills.includes(id));
  const probes = [...b.probes.values()].filter(q => q.skills.includes(id));
  const onRoute = PIDS.filter(p => PATHS[p].route.includes(id));

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" id="skillDrawer" role="dialog" aria-label={s.name} tabIndex={-1} ref={ref} style={style(colorOf(focus))}>
        <button className="close" onClick={onClose} aria-label="Close">×</button>
        <div className="small">{area} · level {s.level} · about {s.hours} h</div>
        <h3>{s.name}</h3>
        <div>{s.why}</div>
        <div className="dw"><b>Done when:</b> {s.doneWhen}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="pri" id="makeGoal" onClick={() => { onClose(); edit({ kind: 'goal', draft: { owner: focus, title: s.name, doneWhen: s.doneWhen, skills: [id] } }); }}>
            Make it a goal for {NAMES[focus]}</button>
          <button id="probeIt" onClick={() => { onClose(); edit({ kind: 'probe', draft: { owner: focus, question: 'Is "' + s.name + '" worth my time right now?', hours: 2, skills: [id] } }); }}>
            Probe it first</button>
        </div>
        <div>
          <b>Learn from</b>
          <ul>{s.res.map(([t, u]) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer">{t}</a></li>)}</ul>
        </div>
        {s.needs.length > 0 && <div><b>Builds on</b>
          <ul>{s.needs.map(n => <li key={n}><button className="linkish" onClick={() => openSkill(n)}>{SKILL.get(n)?.name ?? n}</button></li>)}</ul></div>}
        <div className="states"><b>The team</b>
          {states.map(([p, st]) => <span key={p} style={style(colorOf(p))}><span className="who">{NAMES[p]}</span>: {WORD[st]}{onRoute.includes(p) ? ' · on route' : ''}</span>)}
        </div>
        {(goals.length > 0 || probes.length > 0) && <div><b>On the board</b>
          <ul>
            {goals.map(g => <li key={g.id}><button className="linkish" onClick={() => { onClose(); edit({ kind: 'goal', item: g }); }}>{NAMES[g.owner || 'p1']}: {g.title}</button> <span className="small">({g.status})</span></li>)}
            {probes.map(q => <li key={q.id}><button className="linkish" onClick={() => { onClose(); edit({ kind: 'probe', item: q }); }}>{NAMES[q.owner || 'p1']}: {q.question}</button> <span className="small">(probe)</span></li>)}
          </ul></div>}
      </aside>
    </>
  );
}
