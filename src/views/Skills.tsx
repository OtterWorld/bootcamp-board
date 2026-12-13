import { useMemo } from 'react';
import { PATHS } from '../library/paths';
import { AREAS, SKILL, SKILLS } from '../library/skills';
import { NAMES } from '../model/constants';
import { levelOf, recommended, routeProgress, skillStates, xpOf } from '../model/progress';
import { style } from '../ui/common';
import { colorOf, hit, useApp } from '../ui/ctx';

const MARK = { owned: '✓', active: '●', scouted: '?', next: '›', fog: '' } as const;

export function Skills() {
  const { b, focus, query, openSkill } = useApp();
  const states = useMemo(() => skillStates(b, focus), [b, focus]);
  const rec = new Set(recommended(states, focus));
  const prog = routeProgress(states, focus);
  const path = PATHS[focus];
  const xp = xpOf(b, focus), lv = levelOf(xp);

  return (
    <section id="skillsView" style={style(colorOf(focus))}>
      <div className="shd">
        <div>
          <h2><span style={{ color: 'var(--c)' }}>{NAMES[focus]}</span>: {path.headline}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>{path.style}</p>
        </div>
        <span className="lvl">LV {lv.level} · {xp} XP · {prog.owned}/{prog.total} route skills</span>
      </div>
      <div className="skills-layout">
        <div className="panel">
          <h3>Recommended route</h3>
          <p className="small">A suggestion, in order. A skill is proven when a goal or card with it is verified by a teammate.</p>
          <ol className="trail" id="trail">
            {path.route.map(id => {
              const s = SKILL.get(id); if (!s) return null;
              const st = states.get(id) ?? 'fog';
              return (
                <li key={id} className={st + (rec.has(id) ? ' rec' : '')}>
                  <span className="dot" aria-hidden="true">{MARK[st]}</span>
                  <button className="step" onClick={() => openSkill(id)}>
                    <span className="nm">{s.name}</span>
                    <span className="small" style={{ display: 'block' }}>{s.doneWhen}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="panel">
          <h3>Skill library</h3>
          <p className="small">{SKILLS.length} concrete skills. Colours show {NAMES[focus]}'s progress; pick any of them, on the route or not.</p>
          {AREAS.map(([a, name, blurb]) => {
            const list = SKILLS.filter(s => s.area === a && hit(query, s.name, s.doneWhen, s.why));
            if (!list.length) return null;
            return (
              <div className="lib-area" key={a}>
                <h4>{name} <span className="small">· {blurb}</span></h4>
                <div className="lib-list">
                  {list.map(s => <button key={s.id} className={states.get(s.id) ?? 'fog'} data-skill={s.id} onClick={() => openSkill(s.id)}>{s.name}</button>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
