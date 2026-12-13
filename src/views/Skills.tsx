import { useMemo } from 'react';
import { areaText, pathText, skillText, t } from '../i18n';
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
  const path = pathText(focus, PATHS[focus]);
  const xp = xpOf(b, focus), lv = levelOf(xp);

  return (
    <section id="skillsView" style={style(colorOf(focus))}>
      <div className="shd">
        <div>
          <h2><span style={{ color: 'var(--c)' }}>{NAMES[focus]}</span>: {path.headline}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>{path.style}</p>
        </div>
        <span className="lvl">{t('skills.level', { lv: lv.level, xp, owned: prog.owned, total: prog.total })}</span>
      </div>
      <div className="skills-layout">
        <div className="panel">
          <h3>{t('skills.route')}</h3>
          <p className="small">{t('skills.routeHint')}</p>
          <ol className="trail" id="trail">
            {PATHS[focus].route.map(id => {
              const s = SKILL.get(id); if (!s) return null;
              const st = states.get(id) ?? 'fog', tx = skillText(s);
              return (
                <li key={id} className={st + (rec.has(id) ? ' rec' : '')}>
                  <span className="dot" aria-hidden="true">{MARK[st]}</span>
                  <button className="step" onClick={() => openSkill(id)}>
                    <span className="nm">{tx.name}</span>{rec.has(id) && <span className="sugg"> · {t('state.suggested')}</span>}
                    <span className="small" style={{ display: 'block' }}>{tx.doneWhen}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="panel">
          <h3>{t('skills.library')}</h3>
          <p className="small">{t('skills.libraryHint', { n: SKILLS.length, name: NAMES[focus] })}</p>
          {AREAS.map(([a, name, blurb]) => {
            const [an, ab] = areaText(a, name, blurb);
            const list = SKILLS.filter(s => { const tx = skillText(s); return s.area === a && hit(query, tx.name, tx.doneWhen, tx.why); });
            if (!list.length) return null;
            return (
              <div className="lib-area" key={a}>
                <h4>{an} <span className="small">· {ab}</span></h4>
                <div className="lib-list">
                  {list.map(s => <button key={s.id} className={states.get(s.id) ?? 'fog'} data-skill={s.id} onClick={() => openSkill(s.id)}>{skillText(s).name}</button>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
