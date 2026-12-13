import { useState } from 'react';
import { remove, save } from '../data/store';
import { LIM, NAMES, RETRO_KINDS } from '../model/constants';
import { clean, uid } from '../model/text';
import type { RetroKind } from '../model/types';
import { style } from '../ui/common';
import { colorOf, hit, useApp } from '../ui/ctx';

export function Retro() {
  const { b, filter, query } = useApp();
  const [picked, setPicked] = useState(0);
  const cur = picked || b.meta.num;
  return (
    <section>
      <div className="shd">
        <h2 id="retroTitle">Sprint {cur} demo and retro</h2>
        <select id="retroSel" style={{ width: 'auto' }} value={String(cur)} onChange={e => { const v = Number(e.target.value); setPicked(v === b.meta.num ? 0 : v); }}>
          {Array.from({ length: b.meta.num }, (_, i) => b.meta.num - i).map((n, i) => <option key={n} value={n}>Sprint {n}{i ? '' : ' (current)'}</option>)}
        </select>
      </div>
      <div className="retro" id="retro">
        {RETRO_KINDS.map(([k, label, hint]) => {
          const items = [...b.retro.values()].filter(r => r.kind === k && r.sprint === cur && (filter === 'all' || r.who === filter) && hit(query, r.text))
            .sort((x, y) => x.at - y.at);
          return (
            <div className="rbox" key={k}>
              <h3>{label}</h3>
              <p className="hint">{hint}</p>
              <div style={{ display: 'grid', gap: 6 }}>
                {items.map(r => (
                  <div className="ritem" key={r.id} style={style(colorOf(r.who))}>
                    <span>{r.who && <b>{NAMES[r.who]}: </b>}{r.text}</span>
                    <button aria-label="Remove note" onClick={() => void remove('retro', r.id)}>×</button>
                  </div>
                ))}
                {!items.length && <div className="empty">Nothing yet.</div>}
              </div>
              <RetroAdd kind={k} label={label} sprint={cur} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RetroAdd({ kind, label, sprint }: { kind: RetroKind; label: string; sprint: number }) {
  const { me } = useApp();
  const [text, setText] = useState('');
  return (
    <form data-rk={kind} onSubmit={e => {
      e.preventDefault();
      const t = clean(text);
      if (!t) return;
      setText('');
      const id = uid('r');
      void save(['retro', id, { id, kind, text: t, who: me, sprint, at: Date.now() }]);
    }}>
      <input value={text} maxLength={LIM.retro} placeholder="Add a note" aria-label={'Add to ' + label} autoComplete="off" onChange={e => setText(e.target.value)} />
      <button>Add</button>
    </form>
  );
}
