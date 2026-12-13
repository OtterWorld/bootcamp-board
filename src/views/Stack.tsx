import { save } from '../data/store';
import { t } from '../i18n';
import { skillName } from '../library/skills';
import { TECH_LEVELS, XP } from '../model/constants';
import { host } from '../model/text';
import type { BoardData, Tech } from '../model/types';
import { Who, style } from '../ui/common';
import { colorOf, hit, inLane, useApp } from '../ui/ctx';

const techScore = (b: BoardData, tc: Tech) => {
  let s = 0;
  for (const c of b.cards.values()) if (c.tech === tc.id && c.col === 'done') s += XP[c.size];
  return s + 5 * tc.caps.filter(x => x.done).length;
};
function techLevel(s: number) {
  let i = 0;
  TECH_LEVELS.forEach(([min], j) => { if (s >= min) i = j; });
  const cur = TECH_LEVELS[i]!, nx = TECH_LEVELS[i + 1];
  return { n: i + 1, next: nx ? nx[0] : null, pct: nx ? Math.round((s - cur[0]) / (nx[0] - cur[0]) * 100) : 100 };
}

export function Stack() {
  const { b, filter, query, edit } = useApp();
  const list = [...b.techs.values()]
    .filter(x => inLane(filter, x.owner) && hit(query, x.name, x.notes, ...x.caps.map(c => c.t), ...x.links.map(l => l.t)))
    .sort((x, y) => x.owner.localeCompare(y.owner) || x.name.localeCompare(y.name));
  return (
    <section>
      <div className="shd">
        <div>
          <h2>{t('stack.heading')}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>{t('stack.explain')}</p>
        </div>
        <button className="pri" id="addTech" onClick={() => edit({ kind: 'tech' })}>{t('stack.add')}</button>
      </div>
      <div className="techs" id="techs">
        {list.map(x => {
          const s = techScore(b, x), lv = techLevel(s);
          return (
            <article className="tb" key={x.id} style={style(colorOf(x.owner))}>
              <div className="hd"><h3>{x.name}</h3><span className="lvl">L{lv.n} {t('techLevel.' + lv.n)}</span></div>
              <div className="small"><Who p={x.owner} />{x.skill ? ' · ' + skillName(x.skill) : ''} · {t('stack.points', { n: s })}{lv.next != null ? ' · ' + t('stack.toNext', { n: lv.next - s }) : ''}</div>
              <div className="track"><i style={{ width: lv.pct + '%', background: 'var(--c)' }} /></div>
              {x.caps.length > 0 && <div className="caps">{x.caps.map((c, i) => (
                <label key={i}><input type="checkbox" checked={c.done}
                  onChange={e => void save(['tech', x.id, { ...x, caps: x.caps.map((y, j) => (j === i ? { ...y, done: e.target.checked } : y)) }])} /> <span>{c.t}</span></label>
              ))}</div>}
              {x.links.length > 0 && <ul className="links">{x.links.map((l, i) => (
                <li key={i}><a href={l.u} target="_blank" rel="noopener noreferrer">{l.t || host(l.u)}</a> <span className="small">{host(l.u)}</span></li>
              ))}</ul>}
              {x.notes && <p className="small">{x.notes}</p>}
              <button className="edit" onClick={() => edit({ kind: 'tech', item: x })}>{t('common.edit')}</button>
            </article>
          );
        })}
        {!list.length && <div className="empty">{query ? t('common.noMatches') : t('stack.empty')}</div>}
      </div>
    </section>
  );
}
