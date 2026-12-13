// Goal builder (spec/short-goals/motivation.md): a corridor of levels on the left, one open at a
// time, and the goal growing as a small mind map on the right. Everything is picked; the only
// thing typed is a number in a proof slot. Each person has a style (STYLE in library/blocks.ts):
// how many skills are offered, the centre sentence, and what comes with every proof.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { remove } from '../data/store';
import { blockText, skillText, t, tn } from '../i18n';
import { blockSet, styleOf, withOf, type BlockSet, type Lead, type Proof, type Step, type Style } from '../library/blocks';
import { PATHS } from '../library/paths';
import { SKILL, skillName } from '../library/skills';
import { BOX_MAX, BOX_MIN, MAX, NAMES } from '../model/constants';
import { addDays, canStart, daysBetween, formulationChecks, today } from '../model/goals';
import { recommended, skillStates } from '../model/progress';
import { fmtDay, parseDay } from '../model/text';
import type { Goal, PersonId } from '../model/types';
import { DeleteButton, Warn } from '../ui/common';
import { useApp } from '../ui/ctx';
import { useDraftSave } from './draftSave';

type Level = 'skill' | 'lead' | 'proof' | 'size' | 'step';
const LEVELS: Level[] = ['skill', 'lead', 'proof', 'size', 'step'];
const CORE: Level[] = ['skill', 'lead', 'proof', 'size'];

interface Picks { skill: string; set?: BlockSet; lead?: Lead; proof?: Proof; step?: Step }
/** What a draft has picked so far, read from its blocks: the skill first, then block ids. */
function picksOf(g: Goal): Picks {
  const skill = g.blocks[0] ?? '';
  const set = skill ? blockSet(g.owner, skill) : undefined;
  const find = <T extends { id: string }>(xs: T[] | undefined) => xs?.find(x => g.blocks.includes(x.id));
  return { skill, set, lead: find(set?.leads), proof: find(set?.proofs), step: find(set?.steps) };
}
const blocksOf = (p: Picks): string[] => [p.skill, p.lead?.id, p.proof?.id, p.step?.id].filter((x): x is string => !!x);
const fill = (s: string, a: number, b: number) => s.replace(/\{a\}/g, String(a)).replace(/\{b\}/g, String(b));
const clampN = (n: number) => Math.max(0, Math.min(MAX.measureValue, Math.round(n) || 0));

/** The goal's title, done-when and measure, written from the picked proof and its slot numbers.
 *  The done-when ends with what comes with the proof (write-up, show or pull request). */
function withProof(g: Goal, p: Picks, a: number, b: number): Goal {
  const next = { ...g, blocks: blocksOf(p), skills: p.skill ? [p.skill] : [], steps: p.step ? [blockText(p.step).text] : [] };
  if (!p.proof) return { ...next, title: p.skill ? skillName(p.skill) : '', doneWhen: '', measure: null };
  const pt = blockText(p.proof);
  return {
    ...next, title: fill(pt.title, a, b), doneWhen: fill(pt.text, a, b) + ' ' + t('gb.with.' + withOf(g.owner, p.proof)),
    measure: pt.label && a !== b ? { label: pt.label, baseline: a, target: b, current: null } : null,
  };
}

/** The sentence at the centre of the map, as far as the picks go: an interview line, or "Now I can …".
 *  The time at the end follows what comes with the proof ("Shipped in …" after a pull request). */
function lineOf(st: Style, pid: string, p: Picks, a: number, b: number, days: number | null): string {
  if (!p.skill) return t('gb.line.empty');
  if (!p.lead) return skillName(p.skill) + ' …';
  const lead = blockText(p.lead).line;
  if (!p.proof) return lead + ' …';
  const s = t('gb.line.' + st.line, { lead, proof: fill(blockText(p.proof).line, a, b) });
  return days !== null ? s + ' ' + tn('gb.days.' + withOf(pid, p.proof), days) : s;
}

const controls = (l: Lead) => (l.iso ? `ISO 27001 ${l.iso} · SOC 2 ${l.soc}` : '');

export function GoalBuilder({ initial, onDone, isSaved, onReload, onTyped }: {
  initial: Goal; onDone: () => void; isSaved: boolean; onReload: () => void;
  /** "Type it myself": the draft so far, with its version, goes to the typed formulator */
  onTyped: (g: Goal, unsaved: boolean) => void;
}) {
  const { b } = useApp();
  const pid = initial.owner as PersonId;
  const st = styleOf(pid);
  const [g, setG] = useState<Goal>(initial);
  const [open, setOpen] = useState<Level | null>(null);   // a level reopened by hand; null = the next one to decide
  const [allSkills, setAllSkills] = useState(false);
  const [busy, setBusy] = useState(false);
  const p = picksOf(g);
  const [slots, setSlots] = useState<[number, number]>(() => [g.measure?.baseline ?? p.proof?.base ?? 0, g.measure?.target ?? p.proof?.target ?? 0]);
  const [a, bb] = slots;

  const box = g.due ? daysBetween(today(), g.due) : null;
  const sizeOk = box !== null && box >= BOX_MIN && box <= BOX_MAX;
  const done: Record<Level, boolean> = { skill: !!p.set, lead: !!p.lead, proof: !!p.proof, size: sizeOk, step: !!p.step };
  const next = CORE.find(l => !done[l]) ?? 'step';
  const level = open ?? next;
  const slotsBad = !!p.proof?.label && a === bb;

  const sig = JSON.stringify([g.blocks, g.title, g.doneWhen, g.measure, g.due, g.steps]);
  const { state, keepMine, drop, start, handOver } = useDraftSave(initial, isSaved, g, sig, 600);
  const ready = CORE.every(l => done[l]) && !slotsBad && canStart(formulationChecks(b, g));

  // Skills offered: the next ones on the route that have blocks (three for Baksas, one for Arch),
  // or the whole route on request.
  const states = useMemo(() => skillStates(b, pid), [b, pid]);
  const route = PATHS[pid].route.filter(k => blockSet(pid, k));
  const suggested = recommended(states, pid, route.length).filter(k => blockSet(pid, k)).slice(0, st.offer);
  const showAll = allSkills || !suggested.length;
  const skillList = showAll ? route : [...new Set([...suggested, ...(p.skill ? [p.skill] : [])])];
  // The fun check feeds back here: skills of finished goals answered "Liked it", newest first.
  const liked = st.fun ? [...new Set([...b.goals.values()]
    .filter(x => x.owner === pid && x.status === 'done' && x.fun === 'liked' && x.skills.length)
    .sort((x, y) => y.doneAt.localeCompare(x.doneAt)).map(x => x.skills[0]!))].slice(0, 3) : [];

  const pick = (np: Picks, s: [number, number] = slots) => { setG(withProof(g, np, s[0], s[1])); setOpen(null); };
  const pickSkill = (k: string) => {
    if (k === p.skill) { setOpen(null); return; }
    pick({ skill: k, set: blockSet(pid, k) });   // a new skill clears the lead, proof and step
    setAllSkills(false);
  };
  const pickProof = (x: Proof) => {
    if (x.id === p.proof?.id) { setOpen(null); return; }
    const s: [number, number] = [x.base ?? 0, x.target ?? 0];
    setSlots(s);
    pick({ ...p, proof: x }, s);
    if (x.label) setOpen('proof');   // stay, so the numbers can be set
  };
  const setSlot = (i: 0 | 1, v: number) => {
    const s: [number, number] = i === 0 ? [clampN(v), bb] : [a, clampN(v)];
    setSlots(s);
    setG(withProof(g, p, s[0], s[1]));
  };
  const pickSize = (d: number) => { setG({ ...g, due: addDays(today(), d) }); setOpen(null); };

  const startGoal = async () => {
    if (!ready || busy) return;
    setBusy(true);
    const ok = await start(b);
    setBusy(false);
    if (ok) onDone();
  };

  const summary = (l: Level): string => {
    if (l === 'skill') return p.skill ? skillName(p.skill) : '';
    if (l === 'lead') return p.lead ? t('gb.kind.' + p.lead.kind) : '';
    if (l === 'proof') return p.proof ? fill(blockText(p.proof).title, a, bb) : '';
    if (l === 'size') return sizeOk ? tn('common.days', box ?? 0) : '';
    return p.step ? blockText(p.step).text : '';
  };
  const reachable = (l: Level) => LEVELS.indexOf(l) <= LEVELS.indexOf(next) || done[l];

  return (
    <div id="builder" className="gb">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>{t('gb.heading', { name: NAMES[pid] })}</b>
        <span className="row">
          {state !== 'needTitle' && <span className={'small save-' + state} id="draftState">{t('sg.save.' + state)}</span>}
          {(state === 'conflict' || state === 'gone') && <button type="button" className="btn-sm pri" id="keepMine" onClick={keepMine}>{t('sg.keepMine')}</button>}
          {state === 'conflict' && <button type="button" className="btn-sm" id="loadLatest" onClick={onReload}>{t('sg.loadLatest')}</button>}
        </span>
      </div>
      <div className="gb-body">
        <ol className="gb-corridor">
          {LEVELS.map((l, i) => {
            const n = i + 1;
            if (l !== level) {
              return (
                <li key={l} className={'gb-row ' + (done[l] ? 'done' : 'locked')} data-row={l}>
                  <span>{done[l] ? '✓' : n}</span>
                  <span className="gb-rl">{t('gb.level.' + l)}{l === 'step' ? ' · ' + t('gb.optional') : ''}</span>
                  {done[l] && <b className="gb-sum">{summary(l)}</b>}
                  {reachable(l) && <button type="button" className="linkish" data-reopen={l} onClick={() => setOpen(l)}>{done[l] ? t('gb.change') : t('gb.open')}</button>}
                </li>
              );
            }
            return (
              <li key={l} className="gb-open" data-level={l}>
                <h4>{n}. {t('gb.q.' + l)}</h4>
                <p className="small">{t('gb.hint.' + pid + '.' + l)}</p>
                {l === 'skill' && liked.length > 0 && <p className="small gb-liked" id="gbLiked">{t('gb.youLiked', { skills: liked.map(skillName).join(', ') })}</p>}
                <div className="gb-blocks">
                  {l === 'skill' && <>
                    {skillList.map(k => {
                      const s = SKILL.get(k);
                      return (
                        <button type="button" key={k} className={'blk ' + (states.get(k) ?? 'fog')} data-bskill={k} aria-pressed={p.skill === k} onClick={() => pickSkill(k)}>
                          <b>{skillName(k)}</b>{s && <span className="small">{skillText(s).why}</span>}
                        </button>
                      );
                    })}
                    {!showAll && <button type="button" className="linkish" id="gbAllSkills" onClick={() => setAllSkills(true)}>{t('gb.wholeRoute')}</button>}
                  </>}
                  {l === 'lead' && p.set?.leads.map(x => {
                    const xt = blockText(x);
                    return (
                      <button type="button" key={x.id} className="blk" data-block={x.id} aria-pressed={p.lead?.id === x.id} onClick={() => pick({ ...p, lead: x })}>
                        <span className={'kind ' + x.kind}>{t('gb.kind.' + x.kind)}</span>
                        <span>{xt.text}</span>
                        {x.iso && <span className="ctl">{controls(x)}</span>}
                      </button>
                    );
                  })}
                  {l === 'proof' && p.set?.proofs.map(x => {
                    const xt = blockText(x), on = p.proof?.id === x.id;
                    return (
                      <div key={x.id} className="gb-proof">
                        <button type="button" className="blk" data-block={x.id} aria-pressed={on} onClick={() => pickProof(x)}>
                          <span>{fill(xt.text, on ? a : x.base ?? 0, on ? bb : x.target ?? 0)}</span>
                          <span className="small">{t('gb.with.' + withOf(pid, x))}</span>
                        </button>
                        {on && xt.label && <div className="slots" role="group" aria-label={xt.label}>
                          <Slot id="gbA" label={t('gb.before')} value={a} onChange={v => setSlot(0, v)} />
                          <span aria-hidden="true">→</span>
                          <Slot id="gbB" label={t('gb.after')} value={bb} onChange={v => setSlot(1, v)} />
                        </div>}
                      </div>
                    );
                  })}
                  {l === 'size' && p.set?.days.map((d, j) => (
                    <button type="button" key={d} className="blk size" data-bsize={d} aria-pressed={box === d} onClick={() => pickSize(d)}>
                      <b>{tn('common.days', d)}</b>{j === 0 && <span className="small">{t('gb.suggested')}</span>}
                    </button>
                  ))}
                  {l === 'step' && p.set?.steps.map(x => (
                    <button type="button" key={x.id} className="blk" data-block={x.id} aria-pressed={p.step?.id === x.id}
                      onClick={() => pick({ ...p, step: p.step?.id === x.id ? undefined : x })}>{blockText(x).text}</button>
                  ))}
                </div>
                {l === 'size' && g.due && <span className="small">{t('sg.dueOn', { date: fmtDay(parseDay(g.due)) })}</span>}
                {slotsBad && l === 'proof' && <Warn msg={t('gb.sameNumbers')} />}
                {open && <button type="button" className="btn-sm" id="gbNext" disabled={slotsBad} onClick={() => setOpen(null)}>{t('gb.next')} →</button>}
              </li>
            );
          })}
        </ol>
        <MindMap p={p} line={lineOf(st, pid, p, a, bb, sizeOk ? box : null)} proofTitle={summary('proof')} size={summary('size')} />
      </div>
      <div className="btns">
        <span className="row">
          {isSaved || state === 'saved'
            ? <DeleteButton id="discardDraft" label={t('sg.discard')} onDelete={() => { drop(); void remove('goals', initial.id); onDone(); }} />
            : <button type="button" onClick={onDone}>{t('common.close')}</button>}
          <button type="button" className="linkish" id="gbTyped" onClick={() => { const h = handOver(); onTyped(h.goal, h.unsaved); }}>{t('gb.typed')}</button>
        </span>
        <button type="button" className="pri" id="gbStart" disabled={!ready || busy} onClick={() => void startGoal()}>
          {busy ? t('sync.saving') : p.step ? tn('sg.startWithSteps', 1) : t('sg.start')}</button>
      </div>
    </div>
  );
}

function Slot({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="slot">{label}
      <span className="row">
        <button type="button" aria-label={t('gb.less', { what: label })} data-dec={id} onClick={() => onChange(value - 1)}>−</button>
        <input id={id} type="number" min={0} max={MAX.measureValue} value={value} onChange={e => onChange(Number(e.target.value))} />
        <button type="button" aria-label={t('gb.more', { what: label })} data-inc={id} onClick={() => onChange(value + 1)}>+</button>
      </span>
    </label>
  );
}

/** The goal as a small mind map: the sentence in the centre, one node per level around it. */
function MindMap({ p, line, proofTitle, size }: { p: Picks; line: string; proofTitle: string; size: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<number[][]>([]);
  const nodes: [string, string, string, boolean][] = [
    ['skill', t('gb.level.skill'), p.skill ? skillName(p.skill) : '?', !!p.skill],
    ['lead', t('gb.level.lead'), p.lead ? t('gb.kind.' + p.lead.kind) + (p.lead.iso ? ' · ' + controls(p.lead) : '') : '?', !!p.lead],
    ['proof', t('gb.level.proof'), proofTitle || '?', !!p.proof],
    ['size', t('gb.level.size'), size || '?', !!size],
    ['step', t('gb.level.step'), p.step ? blockText(p.step).text : t('gb.optional'), !!p.step],
    ['check', t('gb.check'), t('gb.checkBy'), true],
  ];
  // Lines from the centre to each node, measured after layout (redrawn when the size changes).
  const draw = () => {
    const el = wrap.current;
    const c = el?.querySelector('[data-node="center"]');
    if (!el || !c || getComputedStyle(el).display === 'none') return;
    const o = el.getBoundingClientRect(), r = c.getBoundingClientRect();
    const cx = r.left + r.width / 2 - o.left, cy = r.top + r.height / 2 - o.top;
    const next = [...el.querySelectorAll('[data-node]:not([data-node="center"])')].map(n => {
      const q = n.getBoundingClientRect();
      return [cx, cy, q.left + q.width / 2 - o.left, q.top + q.height / 2 - o.top].map(Math.round);
    });
    setLines(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  };
  useLayoutEffect(draw);
  useEffect(() => {
    if (!wrap.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(wrap.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="mm" ref={wrap} aria-label={t('gb.map')} role="figure">
      <svg className="mm-lines" aria-hidden="true">
        {lines.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={nodes[i]?.[3] ? 'set' : ''} />)}
      </svg>
      <div className="mm-center" data-node="center" id="gbLine">{line}</div>
      {nodes.map(([k, label, text, set]) => (
        <div key={k} className={'mm-node mm-' + k + (set ? ' set' : '')} data-node={k}>
          <span className="k">{label}</span>{text}
        </div>
      ))}
    </div>
  );
}
