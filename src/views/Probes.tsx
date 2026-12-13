import { useState } from 'react';
import { t } from '../i18n';
import { skillName } from '../library/skills';
import { NAMES, PIDS } from '../model/constants';
import { fmtDay, parseDay } from '../model/text';
import type { PersonId, Probe } from '../model/types';
import { Linked, style } from '../ui/common';
import { colorOf, hit, useApp } from '../ui/ctx';

export function Probes() {
  const { filter } = useApp();
  return (
    <section id="probesView">
      <div className="shd">
        <div>
          <h2>{t('probes.heading')}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>{t('probes.explain')}</p>
        </div>
      </div>
      {PIDS.filter(p => filter === 'all' || p === filter).map(p => <PersonProbes key={p} pid={p} />)}
    </section>
  );
}

function PersonProbes({ pid }: { pid: PersonId }) {
  const { b, query, edit } = useApp();
  const [showClosed, setShowClosed] = useState(false);
  const probes = [...b.probes.values()].filter(q => q.owner === pid && hit(query, q.question, q.finding));
  const open = probes.filter(q => q.open);
  const closed = probes.filter(q => !q.open).sort((x, y) => y.closedAt.localeCompare(x.closedAt));
  return (
    <div className="panel" style={{ ...style(colorOf(pid)), borderTop: '3px solid var(--c)', marginBottom: 16 }} data-person={pid}>
      <div className="sec" style={{ marginTop: 0 }}>
        <h3 style={{ color: 'var(--c)' }}>{NAMES[pid]}</h3>
        <button className="btn-sm" data-new-probe={pid} onClick={() => edit({ kind: 'probe', draft: { owner: pid } })}>{t('probes.new')}</button>
      </div>
      <div className="goals">
        {open.map(q => <ProbeCard key={q.id} q={q} />)}
        {!open.length && <div className="empty">{t('probes.none')}</div>}
      </div>
      {closed.length > 0 && <>
        <button className="linkish" style={{ marginTop: 12 }} data-show-closed={pid} onClick={() => setShowClosed(!showClosed)}>
          {showClosed ? t('probes.hideClosed') : t('probes.showClosed', { n: closed.length })}</button>
        {showClosed && <div className="goals" style={{ marginTop: 10 }}>{closed.map(q => <ProbeCard key={q.id} q={q} />)}</div>}
      </>}
    </div>
  );
}

function ProbeCard({ q }: { q: Probe }) {
  const { edit, openSkill } = useApp();
  return (
    <article className="goal-card probe" style={style(colorOf(q.owner))} data-probe={q.id}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="box">{t('probes.box', { h: q.hours })}</span>
        {!q.open && <span className="small">{q.outcome ? t('outcome.' + q.outcome) : ''}{q.closedAt ? ' · ' + fmtDay(parseDay(q.closedAt)) : ''}</span>}
      </div>
      <h4>{q.question}</h4>
      {q.finding && <div className="dw"><b>{t('probes.found')}</b> <Linked text={q.finding} /></div>}
      {q.skills.length > 0 && <div className="row">{q.skills.map(k => <button key={k} className="pill skill" onClick={() => openSkill(k)}>{skillName(k)}</button>)}</div>}
      <div className="acts">
        {q.open ? <button className="btn-sm pri" data-close-probe={q.id} onClick={() => edit({ kind: 'probe', item: q, closing: true })}>{t('probes.closeIt')}</button> : <span />}
        <button className="btn-sm" onClick={() => edit({ kind: 'probe', item: q })}>{t('common.edit')}</button>
      </div>
    </article>
  );
}
