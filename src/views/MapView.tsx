// The map (spec/map): one person's skills as a graph with fog of war, or the tree of a topic.
// A skill always sits right of what it builds on (columns are steps along "builds on"), every
// node has a fixed size, and the view opens fitted to its width, starting at the top.
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo, useRef, useState } from 'react';
import { areaText, pathText, t, topicText, useLang } from '../i18n';
import { PATHS } from '../library/paths';
import { AREAS, SKILL, SKILLS, skillName } from '../library/skills';
import { TOPICS, treeOf, type Topic } from '../library/topics';
import { NAMES, PIDS } from '../model/constants';
import { recommended, routeProgress, skillStates, type SkillState } from '../model/progress';
import type { BoardData, PersonId } from '../model/types';
import { style } from '../ui/common';
import { colorOf, useApp } from '../ui/ctx';

type Dot = { c: string; s: 'owned' | 'active' | '' ; name: string };
type MapData = { label: string; sub: string; cls: string; ref: string; kind: 'skill' | 'goal' | 'probe' | 'lane'; dots?: Dot[] };
type MapNode = Node<MapData, 'm'>;

function MapNodeView({ data }: NodeProps<MapNode>) {
  return (
    <div className={'mnode ' + data.cls} title={data.kind === 'skill' ? data.label + ' · ' + data.sub : data.label}>
      {data.kind !== 'lane' && <Handle type="target" position={Position.Left} style={{ opacity: 0 }} isConnectable={false} />}
      {data.dots && <span className="dots">{data.dots.map(d => <i key={d.c} className={d.s} style={{ borderColor: d.c, background: d.s === 'owned' ? d.c : undefined }} title={d.name} />)}</span>}
      <span className="k">{data.sub}</span>
      <span className="n">{data.label}</span>
      {data.kind !== 'lane' && <Handle type="source" position={Position.Right} style={{ opacity: 0 }} isConnectable={false} />}
    </div>
  );
}
const nodeTypes = { m: MapNodeView };
// Node sizes match .mnode in styles.css (fixed, so nothing can overlap).
const NODE_W = 170, NODE_H = 50, COL_W = NODE_W + 30, ROW_H = NODE_H + 10, LANE_GAP = 30, LEFT = 160, GOAL_W = 190, PROBE_W = 180;

/** Sizes and handle spots known up front: React Flow then draws nodes and edges at once instead of
 *  hiding them until it has measured every node (which blanked the map on each board change). */
function sized(nodes: MapNode[]): MapNode[] {
  return nodes.map(n => {
    if (n.data.kind === 'lane') return { ...n, width: LEFT - 20, height: 40 };
    const w = n.data.kind === 'goal' ? GOAL_W : n.data.kind === 'probe' ? PROBE_W : NODE_W;
    return { ...n, width: w, height: NODE_H, handles: [
      { type: 'target', position: Position.Left, x: 0, y: NODE_H / 2, width: 1, height: 1 },
      { type: 'source', position: Position.Right, x: w - 1, y: NODE_H / 2, width: 1, height: 1 },
    ] };
  });
}

/** Column of each skill: 0 when it builds on nothing shown, else one right of its rightmost need. */
function columns(show: Set<string>): Map<string, number> {
  const col = new Map<string, number>();
  const of = (id: string, seen: Set<string>): number => {
    const known = col.get(id);
    if (known !== undefined) return known;
    if (seen.has(id)) return 0;                       // a loop in the library: stop, don't hang
    seen.add(id);
    const needs = (SKILL.get(id)?.needs ?? []).filter(n => show.has(n));
    const c = needs.length ? 1 + Math.max(...needs.map(n => of(n, seen))) : 0;
    col.set(id, c);
    return c;
  };
  show.forEach(id => of(id, new Set()));
  return col;
}
const byLibrary = (a: string, b: string) => SKILLS.findIndex(s => s.id === a) - SKILLS.findIndex(s => s.id === b);

function needEdges(nodes: MapNode[], show: Set<string>, states: Map<string, SkillState>): Edge[] {
  const edges: Edge[] = [];
  for (const n of nodes) {
    if (n.data.kind !== 'skill') continue;
    for (const need of SKILL.get(n.data.ref)?.needs ?? []) {
      if (!show.has(need)) continue;
      const owned = states.get(need) === 'owned';
      edges.push({ id: 'n:' + need + '>' + n.data.ref, source: 's:' + need, target: n.id, type: 'smoothstep',
        style: { stroke: owned ? '#3fc1b0' : '#36605c', strokeWidth: 1.2, opacity: owned ? 0.9 : 0.55 } });
    }
  }
  return edges;
}

function buildRoute(b: BoardData, pid: PersonId, all: boolean): { nodes: MapNode[]; edges: Edge[] } {
  const states = skillStates(b, pid);
  const rec = new Set(recommended(states, pid));
  const goals = [...b.goals.values()].filter(g => g.owner === pid && g.status !== 'dropped' && g.status !== 'draft');
  const probes = [...b.probes.values()].filter(q => q.owner === pid);

  // Which skills to show: the route, whatever this person touched, and what those build on.
  const show = new Set<string>(all ? SKILLS.map(s => s.id) : PATHS[pid].route);
  states.forEach((_, id) => show.add(id));
  for (const id of [...show]) SKILL.get(id)?.needs.forEach(n => show.add(n));
  const col = columns(show);
  const ncols = Math.max(0, ...col.values()) + 1;

  const nodes: MapNode[] = [];
  let y = 0;
  for (const [area, areaName, blurb] of AREAS) {
    const cells: string[][] = Array.from({ length: ncols }, () => []);
    SKILLS.filter(s => s.area === area && show.has(s.id)).forEach(s => cells[col.get(s.id)!]!.push(s.id));
    const rows = Math.max(...cells.map(c => c.length));
    if (!rows) continue;
    nodes.push({ id: 'lane-' + area, type: 'm', position: { x: 0, y }, draggable: false, selectable: false,
      data: { label: areaText(area, areaName, blurb)[0], sub: '', cls: 'lane', ref: '', kind: 'lane' } });
    cells.forEach((ids, c) => ids.forEach((id, i) => {
      const s = SKILL.get(id)!, st: SkillState = states.get(id) ?? 'fog';
      nodes.push({ id: 's:' + id, type: 'm', position: { x: LEFT + c * COL_W, y: y + i * ROW_H }, data: {
        label: skillName(id), sub: 'L' + s.level + ' · ' + t('map.st.' + (rec.has(id) ? 'rec' : st)),
        cls: st + (rec.has(id) ? ' rec' : ''), ref: id, kind: 'skill' } });
    }));
    y += rows * ROW_H + LANE_GAP;
  }
  const edges = needEdges(nodes, show, states);
  const px = LEFT + ncols * COL_W + 30, gx = px + (probes.length ? PROBE_W + 50 : 0);
  probes.forEach((q, i) => {
    nodes.push({ id: 'q:' + q.id, type: 'm', position: { x: px, y: i * ROW_H }, data: {
      label: q.question, sub: q.open ? t('map.probeOpen', { h: q.hours }) : t('map.probeClosed'), cls: 'probe', ref: q.id, kind: 'probe' } });
    q.skills.filter(k => show.has(k)).forEach(k => edges.push({ id: 'sc:' + k + '>' + q.id, source: 's:' + k, target: 'q:' + q.id,
      type: 'smoothstep', style: { stroke: '#e8c547', strokeDasharray: '5 4', opacity: 0.8 } }));
  });
  goals.forEach((g, i) => {
    nodes.push({ id: 'g:' + g.id, type: 'm', position: { x: gx, y: i * ROW_H }, data: {
      label: g.title, sub: t('map.goal', { status: t('status.' + g.status) }), cls: 'goal' + (g.status === 'done' ? ' done' : ''), ref: g.id, kind: 'goal' } });
    g.skills.filter(k => show.has(k)).forEach(k => edges.push({ id: 'tr:' + k + '>' + g.id, source: 's:' + k, target: 'g:' + g.id,
      type: 'smoothstep', animated: g.status === 'active', markerEnd: { type: MarkerType.ArrowClosed, color: '#ff6b4a' },
      style: { stroke: g.status === 'done' ? '#3fc1b0' : '#ff6b4a', opacity: 0.85 } }));
    if (g.fromProbe && probes.some(q => q.id === g.fromProbe))
      edges.push({ id: 'sp:' + g.fromProbe + '>' + g.id, source: 'q:' + g.fromProbe, target: 'g:' + g.id, type: 'smoothstep',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#e8c547' }, style: { stroke: '#e8c547', strokeWidth: 2 } });
  });
  return { nodes: sized(nodes), edges };
}

/** Topic tree states for one person: proven, in progress and scouted as usual; otherwise ready
 *  when everything it builds on is proven by this person, else fog. Nothing is assumed known. */
export function treeStates(b: BoardData, pid: PersonId, tree: Set<string>): Map<string, SkillState | 'ready'> {
  const st = skillStates(b, pid), out = new Map<string, SkillState | 'ready'>();
  for (const id of tree) {
    const s = st.get(id);
    if (s && s !== 'next') out.set(id, s);
    else out.set(id, (SKILL.get(id)?.needs ?? []).every(n => st.get(n) === 'owned') ? 'ready' : 'fog');
  }
  return out;
}

function buildTree(b: BoardData, pid: PersonId, topic: Topic): { nodes: MapNode[]; edges: Edge[] } {
  const tree = treeOf(topic), mine = treeStates(b, pid, tree);
  const team = PIDS.map(p => ({ p, st: skillStates(b, p) }));
  const col = columns(tree);
  const cols: string[][] = [];
  [...tree].sort(byLibrary).forEach(id => (cols[col.get(id)!] ??= []).push(id));
  const tall = Math.max(...cols.map(c => c.length));
  // Fewer crossings: order each column by the average height of what it is linked to
  // (left to right by needs, back by what builds on it, then left to right again).
  const yOf = () => { const y = new Map<string, number>(); cols.forEach(ids => ids.forEach((id, i) => y.set(id, (tall - ids.length) / 2 + i))); return y; };
  const kids = (id: string) => [...tree].filter(k => SKILL.get(k)!.needs.includes(id));
  const order = (c: number, links: (id: string) => string[]) => {
    const y = yOf(), avg = (id: string) => { const ys = links(id).map(l => y.get(l)!).filter(v => v !== undefined); return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : y.get(id)!; };
    cols[c]!.sort((a, b) => avg(a) - avg(b));
  };
  for (let c = 1; c < cols.length; c++) order(c, id => SKILL.get(id)!.needs.filter(n => tree.has(n)));
  for (let c = cols.length - 2; c >= 0; c--) order(c, kids);
  for (let c = 1; c < cols.length; c++) order(c, id => SKILL.get(id)!.needs.filter(n => tree.has(n)));
  const nodes: MapNode[] = [];
  cols.forEach((ids, c) => {
    const top = (tall - ids.length) * ROW_H / 2;     // columns centred on the tallest one
    ids.forEach((id, i) => {
      const s = SKILL.get(id)!, st = mine.get(id)!;
      nodes.push({ id: 's:' + id, type: 'm', position: { x: c * COL_W, y: top + i * ROW_H }, data: {
        label: skillName(id), sub: 'L' + s.level + ' · ' + t('map.st.' + st),
        cls: (st === 'ready' ? 'next rec' : st) + ' tree', ref: id, kind: 'skill',
        dots: team.map(({ p, st }) => ({ c: colorOf(p), name: NAMES[p], s: st.get(id) === 'owned' ? 'owned' : st.get(id) === 'active' ? 'active' : '' })) } });
    });
  });
  const owned = new Map([...mine].filter(([, s]) => s === 'owned').map(([id]) => [id, 'owned' as SkillState]));
  return { nodes: sized(nodes), edges: needEdges(nodes, tree, owned) };
}

/** Graph height, from the fixed node sizes. */
const heightOf = (nodes: MapNode[]) => Math.max(0, ...nodes.map(n => n.position.y + NODE_H));
/** Graph width, from the fixed node sizes. */
const widthOf = (nodes: MapNode[]) => Math.max(0, ...nodes.map(n => n.position.x + (n.data.kind === 'goal' ? GOAL_W : n.data.kind === 'probe' ? PROBE_W : NODE_W)));

export function MapView() {
  const { b, focus, filter, setFilter, openSkill, edit } = useApp();
  const lang = useLang();
  const [mode, setMode] = useState<'route' | 'tree'>('route');
  const [topicId, setTopicId] = useState(TOPICS[0]!.id);
  const [all, setAll] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const topic = TOPICS.find(x => x.id === topicId) ?? TOPICS[0]!;
  const { nodes, edges } = useMemo(() => mode === 'tree' ? buildTree(b, focus, topic) : buildRoute(b, focus, all),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b, focus, all, mode, topic, lang]);
  const states = useMemo(() => skillStates(b, focus), [b, focus]);
  const rec = recommended(states, focus);
  const prog = routeProgress(states, focus);
  const tree = useMemo(() => treeOf(topic), [topic]);
  const tstates = useMemo(() => treeStates(b, focus, tree), [b, focus, tree]);
  const ready = [...tree].sort(byLibrary).filter(id => tstates.get(id) === 'ready');
  const towned = [...tstates.values()].filter(s => s === 'owned').length;
  const [tname, tblurb] = topicText(topic.id, topic.name, topic.blurb);

  // Fitted to the width (55% to 100%), starting at the top; set again whenever the graph changes.
  const fit = (rf: ReactFlowInstance<MapNode>) => {
    const w = wrap.current?.clientWidth ?? 800, gw = widthOf(nodes) + 40;
    const zoom = Math.min(1, Math.max(0.55, w / gw));
    void rf.setViewport({ x: Math.max(20, (w - (gw - 40) * zoom) / 2), y: 20, zoom });
  };
  const key = [mode, topic.id, all, focus].join(':');

  return (
    <section id="mapView">
      <div className="mapbar">
        <div>
          <h2 style={style(colorOf(focus))}>{mode === 'tree' ? t('map.treeHeading', { topic: tname, name: NAMES[focus] }) : t('map.heading', { name: NAMES[focus] })}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>
            {mode === 'tree' ? <>{tblurb} · {t('map.treeProgress', { owned: towned, total: tree.size, name: NAMES[focus] })}</>
              : <>{pathText(focus, PATHS[focus]).headline} · {t('map.progress', { owned: prog.owned, total: prog.total })}</>}
            {filter === 'all' && <> · <button className="linkish" onClick={() => setFilter(focus)}>{t('map.pin', { name: NAMES[focus] })}</button></>}
          </p>
        </div>
        <div className="row">
          <div className="seg" role="group" aria-label={t('map.view')}>
            <button id="mapRoute" aria-pressed={mode === 'route'} onClick={() => setMode('route')}>{t('map.route')}</button>
            <button id="mapTree" aria-pressed={mode === 'tree'} onClick={() => setMode('tree')}>{t('map.tree')}</button>
          </div>
          {mode === 'tree'
            ? <select id="mapTopic" aria-label={t('map.topic')} value={topic.id} onChange={e => setTopicId(e.target.value)}>
                {TOPICS.map(x => <option key={x.id} value={x.id}>{topicText(x.id, x.name, x.blurb)[0]}</option>)}
              </select>
            : <label className="chk small"><input type="checkbox" id="mapAll" checked={all} onChange={e => setAll(e.target.checked)} /> {t('map.whole')}</label>}
        </div>
      </div>
      <div className="legend">
        <span><i className="sw" style={{ background: colorOf(focus) }} />{t('state.owned')}</span>
        <span><i className="sw" style={{ border: '2px solid ' + colorOf(focus) }} />{t('state.active')}</span>
        <span><i className="sw" style={{ border: '1px dashed var(--warn)' }} />{t('state.scouted')}</span>
        <span><i className="sw" style={{ border: '1px solid var(--teal)', boxShadow: '0 0 0 2px var(--teal)' }} />{mode === 'tree' ? t('state.ready') : t('state.suggested')}</span>
        <span><i className="sw" style={{ opacity: 0.35, background: 'var(--pan)' }} />{t('state.fog')}</span>
        <span>{mode === 'tree' ? t('map.treeEdges') : t('map.edges')}</span>
        {mode === 'tree' && <span id="mapDots">{t('map.dots', { a: NAMES.p1, b: NAMES.p2, c: NAMES.p3 })}</span>}
      </div>
      {mode === 'route' && rec.length > 0 && (
        <p className="small" id="mapNext">{t('map.next')} {rec.map((id, i) => (
          <span key={id}>{i ? ', ' : ''}<button className="linkish" onClick={() => openSkill(id)}>{skillName(id)}</button></span>))}
        </p>
      )}
      {mode === 'tree' && ready.length > 0 && (
        <p className="small" id="mapReady">{t('map.ready', { name: NAMES[focus] })} {ready.map((id, i) => (
          <span key={id}>{i ? ', ' : ''}<button className="linkish" onClick={() => openSkill(id)}>{skillName(id)}</button></span>))}
        </p>
      )}
      <div className="mapwrap" ref={wrap} style={{ ...style(colorOf(focus)), ...(mode === 'tree' ? { height: `min(72vh, ${heightOf(nodes) + 70}px)`, minHeight: 240 } : {}) }}>
        <ReactFlow<MapNode> key={key} nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={fit}
          minZoom={0.3} maxZoom={1.6} nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} panOnScroll
          onNodeClick={(_, n) => {
            if (n.data.kind === 'skill') openSkill(n.data.ref);
            else if (n.data.kind === 'goal') { const g = b.goals.get(n.data.ref); if (g) edit({ kind: 'goal', item: g }); }
            else if (n.data.kind === 'probe') { const q = b.probes.get(n.data.ref); if (q) edit({ kind: 'probe', item: q }); }
          }}>
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#1d3436" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </section>
  );
}
