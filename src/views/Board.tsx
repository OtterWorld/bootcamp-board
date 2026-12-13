import { useState } from 'react';
import { note, save } from '../data/store';
import { skillName } from '../library/skills';
import { COLS, NAMES, XP } from '../model/constants';
import { fmtDay, parseDay, ymd } from '../model/text';
import type { Card, Col } from '../model/types';
import { Linked, Who, style } from '../ui/common';
import { colorOf, hit, inLane, useApp } from '../ui/ctx';
import { verifyBlock } from '../ui/dialogs';

const COL_IX = Object.fromEntries(COLS.map(([k], i) => [k, i])) as Record<Col, number>;

export function Board() {
  const { b, me, filter, query, edit, askWho, openSkill } = useApp();
  const [showArch, setShowArch] = useState(false);
  const [over, setOver] = useState<Col | null>(null);
  const [drag, setDrag] = useState<string | null>(null);

  const moveTo = (c: Card, to: Col) => {
    if (c.col === to || c.archived) return;
    if ((to === 'proof' || to === 'done') && !c.proof) { edit({ kind: 'card', item: c, toCol: to, warn: 'Add the proof of done before this card can move on.' }); return; }
    if (to === 'done') { const why = verifyBlock(me, c.owner); if (why) { if (!me) askWho(); else note(why); return; } }
    void save(['cards', c.id, { ...c, col: to, ord: Date.now(), verifiedBy: to === 'done' ? me : '', doneAt: to === 'done' ? ymd(new Date()) : '' }]);
  };
  const list = [...b.cards.values()]
    .filter(c => (showArch || !c.archived) && inLane(filter, c.owner) && hit(query, c.title, c.proof, c.notes))
    .sort((x, y) => x.ord - y.ord);

  return (
    <section>
      <div className="shd">
        <h2>Sprint {b.meta.num} board</h2>
        <span style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="chk small"><input type="checkbox" id="arch" checked={showArch} onChange={e => setShowArch(e.target.checked)} /> Show past sprints</label>
          <button className="pri" id="addCard" onClick={() => edit({ kind: 'card' })}>+ Card</button>
        </span>
      </div>
      <div className="board" id="board">
        {COLS.map(([k, label]) => {
          const cs = list.filter(c => c.col === k);
          return (
            <div key={k} className={'col' + (over === k ? ' over' : '')} data-c={k}
              onDragOver={e => { if (drag) { e.preventDefault(); setOver(k); } }}
              onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={e => { e.preventDefault(); setOver(null); const c = drag ? b.cards.get(drag) : undefined; setDrag(null); if (c) moveTo(c, k); }}>
              <h3>{label}<span>{cs.length}</span></h3>
              {cs.map(c => <CardView key={c.id} c={c} onMove={moveTo} onDrag={setDrag} openSkill={openSkill} />)}
              {!cs.length && <div className="empty">{query ? 'No matches.' : k === 'proof' ? 'Cards wait here until a teammate checks the proof.' : 'Drop cards here.'}</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CardView({ c, onMove, onDrag, openSkill }: {
  c: Card; onMove: (c: Card, to: Col) => void; onDrag: (id: string | null) => void; openSkill: (id: string) => void;
}) {
  const { b, me, edit } = useApp();
  const i = COL_IX[c.col], t = b.techs.get(c.tech), g = b.goals.get(c.goal);
  const open = () => edit({ kind: 'card', item: c });
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className={'card' + (c.col === 'done' ? ' done' : '') + (c.archived ? ' arch' : '')} draggable={!c.archived} tabIndex={0} data-id={c.id}
      style={style(colorOf(c.owner))} onClick={open} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); }}
      onDragStart={e => { onDrag(c.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); }} onDragEnd={() => onDrag(null)}>
      <div className="t">{c.title}</div>
      <div className="pf">{c.proof ? <><b>Proof:</b> <span onClick={stop}><Linked text={c.proof} /></span></> : 'Proof: not yet'}</div>
      <div className="meta">
        <Who p={c.owner} />
        {g && <span className="tag" title="Goal">◎ {g.title}</span>}
        {c.skill && <button className="pill skill btn-sm" style={{ minHeight: 0, padding: '0 8px' }} onClick={e => { stop(e); openSkill(c.skill); }}>{skillName(c.skill)}</button>}
        {t && <span className="tag">{t.name}</span>}
        <span className="tag xp">{XP[c.size]} XP</span>
        {c.archived && <span className="tag">Sprint {c.sprint}</span>}
      </div>
      {!c.archived && (
        <div className="acts">
          {c.col === 'proof'
            ? <button className="ver" data-v={c.id} disabled={me === c.owner} title={me === c.owner ? 'A teammate verifies your proof' : ''}
              onClick={e => { stop(e); onMove(c, 'done'); }}>{me === c.owner ? 'Waiting for a teammate' : 'Verify proof'}</button>
            : c.col === 'done'
              ? <span className="stamp">VERIFIED{c.verifiedBy ? ' · ' + NAMES[c.verifiedBy] : ''}{c.doneAt ? ' · ' + fmtDay(parseDay(c.doneAt)) : ''}</span>
              : <span />}
          <span className="mv">
            {i > 0 && <button aria-label="Move left" onClick={e => { stop(e); onMove(c, COLS[i - 1]![0]); }}>‹</button>}
            {i < 3 && <button aria-label="Move right" onClick={e => { stop(e); onMove(c, COLS[i + 1]![0]); }}>›</button>}
          </span>
        </div>
      )}
    </div>
  );
}
