import { save } from '../data/store';
import { skillName } from '../library/skills';
import { TECH_LEVELS, XP } from '../model/constants';
import { host } from '../model/text';
import type { BoardData, Tech } from '../model/types';
import { Who, style } from '../ui/common';
import { colorOf, hit, inLane, useApp } from '../ui/ctx';

const techScore = (b: BoardData, t: Tech) => {
  let s = 0;
  for (const c of b.cards.values()) if (c.tech === t.id && c.col === 'done') s += XP[c.size];
  return s + 5 * t.caps.filter(x => x.done).length;
};
function techLevel(s: number) {
  let i = 0;
  TECH_LEVELS.forEach(([min], j) => { if (s >= min) i = j; });
  const cur = TECH_LEVELS[i]!, nx = TECH_LEVELS[i + 1];
  return { n: i + 1, name: cur[1], next: nx ? nx[0] : null, pct: nx ? Math.round((s - cur[0]) / (nx[0] - cur[0]) * 100) : 100 };
}

export function Stack() {
  const { b, filter, query, edit } = useApp();
  const list = [...b.techs.values()]
    .filter(t => inLane(filter, t.owner) && hit(query, t.name, t.notes, ...t.caps.map(c => c.t), ...t.links.map(l => l.t)))
    .sort((x, y) => x.owner.localeCompare(y.owner) || x.name.localeCompare(y.name));
  return (
    <section>
      <div className="shd">
        <div>
          <h2>Learning stack</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>Tools and technologies you are learning: where from, and what you can already do with them.</p>
        </div>
        <button className="pri" id="addTech" onClick={() => edit({ kind: 'tech' })}>+ Technology</button>
      </div>
      <div className="techs" id="techs">
        {list.map(t => {
          const s = techScore(b, t), lv = techLevel(s);
          return (
            <article className="tb" key={t.id} style={style(colorOf(t.owner))}>
              <div className="hd"><h3>{t.name}</h3><span className="lvl">L{lv.n} {lv.name}</span></div>
              <div className="small"><Who p={t.owner} />{t.skill ? ' · ' + skillName(t.skill) : ''} · {s} pts{lv.next != null ? ' · ' + (lv.next - s) + ' to next level' : ''}</div>
              <div className="track"><i style={{ width: lv.pct + '%', background: 'var(--c)' }} /></div>
              {t.caps.length > 0 && <div className="caps">{t.caps.map((c, i) => (
                <label key={i}><input type="checkbox" checked={c.done}
                  onChange={e => void save(['tech', t.id, { ...t, caps: t.caps.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)) }])} /> <span>{c.t}</span></label>
              ))}</div>}
              {t.links.length > 0 && <ul className="links">{t.links.map((l, i) => (
                <li key={i}><a href={l.u} target="_blank" rel="noopener noreferrer">{l.t || host(l.u)}</a> <span className="small">{host(l.u)}</span></li>
              ))}</ul>}
              {t.notes && <p className="small">{t.notes}</p>}
              <button className="edit" onClick={() => edit({ kind: 'tech', item: t })}>Edit</button>
            </article>
          );
        })}
        {!list.length && <div className="empty">{query ? 'No matches.' : 'No technologies yet. Add what you are learning, where from, and what you can already do with it.'}</div>}
      </div>
    </section>
  );
}
