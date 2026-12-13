import { useEffect, useMemo, useRef } from 'react';
import { areaText, skillText, t } from '../i18n';
import { PATHS } from '../library/paths';
import { AREAS, SKILL, skillName } from '../library/skills';
import { NAMES, PIDS } from '../model/constants';
import { skillStates } from '../model/progress';
import { style } from './common';
import { colorOf, useApp } from './ctx';

export function SkillDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { b, focus, edit, openSkill, startDraft } = useApp();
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
  const tx = skillText(s);
  const a = AREAS.find(([x]) => x === s.area);
  const area = a ? areaText(a[0], a[1], a[2])[0] : s.area;
  const goals = [...b.goals.values()].filter(g => g.skills.includes(id) && g.status !== 'draft');
  const probes = [...b.probes.values()].filter(q => q.skills.includes(id));
  const onRoute = PIDS.filter(p => PATHS[p].route.includes(id));

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" id="skillDrawer" role="dialog" aria-label={tx.name} tabIndex={-1} ref={ref} style={style(colorOf(focus))}>
        <button className="close" onClick={onClose} aria-label={t('common.close')}>×</button>
        <div className="small">{t('drawer.meta', { area, level: s.level, hours: s.hours })}</div>
        <h3>{tx.name}</h3>
        <div>{tx.why}</div>
        <div className="dw"><b>{t('goal.doneWhenShort')}</b> {tx.doneWhen}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="pri" id="makeGoal" onClick={() => { onClose(); startDraft(focus, { skills: [id] }); }}>
            {t('drawer.makeGoal', { name: NAMES[focus] })}</button>
          <button id="probeIt" onClick={() => { onClose(); edit({ kind: 'probe', draft: { owner: focus, question: t('drawer.probeQ', { name: tx.name }), hours: 2, skills: [id] } }); }}>
            {t('drawer.probeIt')}</button>
        </div>
        <div>
          <b>{t('drawer.learn')}</b>
          <ul>{s.res.map(([title, u]) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer">{title}</a></li>)}</ul>
        </div>
        {s.needs.length > 0 && <div><b>{t('drawer.buildsOn')}</b>
          <ul>{s.needs.map(n => <li key={n}><button className="linkish" onClick={() => openSkill(n)}>{skillName(n)}</button></li>)}</ul></div>}
        <div className="states"><b>{t('drawer.team')}</b>
          {states.map(([p, st]) => <span key={p} style={style(colorOf(p))}><span className="who">{NAMES[p]}</span>: {t('state.' + st)}{onRoute.includes(p) ? ' · ' + t('drawer.onRoute') : ''}</span>)}
        </div>
        {(goals.length > 0 || probes.length > 0) && <div><b>{t('drawer.onBoard')}</b>
          <ul>
            {goals.map(g => <li key={g.id}><button className="linkish" onClick={() => { onClose(); edit({ kind: 'goal', item: g }); }}>{NAMES[g.owner || 'p1']}: {g.title}</button> <span className="small">({t('status.' + g.status)})</span></li>)}
            {probes.map(q => <li key={q.id}><button className="linkish" onClick={() => { onClose(); edit({ kind: 'probe', item: q }); }}>{NAMES[q.owner || 'p1']}: {q.question}</button> <span className="small">({t('drawer.probe')})</span></li>)}
          </ul></div>}
      </aside>
    </>
  );
}
