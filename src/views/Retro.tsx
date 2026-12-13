import { useState } from 'react';
import { remove, save } from '../data/store';
import { t } from '../i18n';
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
        <h2 id="retroTitle">{t('retro.heading', { n: cur })}</h2>
        <select id="retroSel" style={{ width: 'auto' }} value={String(cur)} onChange={e => { const v = Number(e.target.value); setPicked(v === b.meta.num ? 0 : v); }}>
          {Array.from({ length: b.meta.num }, (_, i) => b.meta.num - i).map((n, i) => <option key={n} value={n}>{i ? t('retro.sprint', { n }) : t('retro.current', { n })}</option>)}
        </select>
      </div>
      <div className="retro" id="retro">
        {RETRO_KINDS.map(([k]) => {
          const items = [...b.retro.values()].filter(r => r.kind === k && r.sprint === cur && (filter === 'all' || r.who === filter) && hit(query, r.text))
            .sort((x, y) => x.at - y.at);
          return (
            <div className="rbox" key={k}>
              <h3>{t('retro.' + k)}</h3>
              <p className="hint">{t('retro.' + k + '.hint')}</p>
              <div style={{ display: 'grid', gap: 6 }}>
                {items.map(r => (
                  <div className="ritem" key={r.id} style={style(colorOf(r.who))}>
                    <span>{r.who && <b>{NAMES[r.who]}: </b>}{r.text}</span>
                    <button aria-label={t('retro.remove')} onClick={() => void remove('retro', r.id)}>×</button>
                  </div>
                ))}
                {!items.length && <div className="empty">{t('retro.nothing')}</div>}
              </div>
              <RetroAdd kind={k} sprint={cur} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RetroAdd({ kind, sprint }: { kind: RetroKind; sprint: number }) {
  const { me } = useApp();
  const [text, setText] = useState('');
  return (
    <form data-rk={kind} onSubmit={e => {
      e.preventDefault();
      const tx = clean(text);
      if (!tx) return;
      setText('');
      const id = uid('r');
      void save(['retro', id, { id, kind, text: tx, who: me, sprint, at: Date.now() }]);
    }}>
      <input value={text} maxLength={LIM.retro} placeholder={t('retro.add')} aria-label={t('retro.addTo', { kind: t('retro.' + kind) })} autoComplete="off" onChange={e => setText(e.target.value)} />
      <button>{t('common.add')}</button>
    </form>
  );
}
