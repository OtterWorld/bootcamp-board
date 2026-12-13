// The expedition map: one person's skills as a graph with fog of war. Left to right:
// skills by area (rows) and level (columns), then probes (questions being explored), then goals.
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo, useState } from 'react';
import { PATHS } from '../library/paths';
import { AREAS, SKILL, SKILLS } from '../library/skills';
import { NAMES } from '../model/constants';
import { recommended, routeProgress, skillStates, type SkillState } from '../model/progress';
import type { BoardData, PersonId } from '../model/types';
import { style } from '../ui/common';
import { colorOf, useApp } from '../ui/ctx';

type MapData = { label: string; sub: string; cls: string; ref: string; kind: 'skill' | 'goal' | 'probe' | 'lane' };
type MapNode = Node<MapData, 'm'>;

function MapNodeView({ data }: NodeProps<MapNode>) {
  return (
    <div className={'mnode ' + data.cls} title={data.kind === 'skill' ? data.label + ' · ' + data.sub : data.label}>
      {data.kind !== 'lane' && <Handle type="target" position={Position.Left} style={{ opacity: 0 }} isConnectable={false} />}
      <span className="k">{data.sub}</span>
      <span className="n">{data.label}</span>
      {data.kind !== 'lane' && <Handle type="source" position={Position.Right} style={{ opacity: 0 }} isConnectable={false} />}
    </div>
  );
}
const nodeTypes = { m: MapNodeView };

const STATE_SUB: Record<SkillState, string> = { owned: 'proven', active: 'in progress', scouted: 'scouted', next: 'next up', fog: 'in the fog' };
const COL_W = 210, ROW_H = 62, LEFT = 170;

function build(b: BoardData, pid: PersonId, all: boolean): { nodes: MapNode[]; edges: Edge[] } {
  const states = skillStates(b, pid);
  const rec = new Set(recommended(states, pid));
  const goals = [...b.goals.values()].filter(g => g.owner === pid && g.status !== 'dropped');
  const probes = [...b.probes.values()].filter(q => q.owner === pid);

  // Which skills to show: the route, whatever this person touched, and what those need.
  const show = new Set<string>(all ? SKILLS.map(s => s.id) : PATHS[pid].route);
  states.forEach((_, id) => show.add(id));
  for (const id of [...show]) SKILL.get(id)?.needs.forEach(n => show.add(n));

  const nodes: MapNode[] = [], edges: Edge[] = [];
  let y = 0;
  for (const [area, areaName] of AREAS) {
    const cells: string[][] = [[], [], []];
    SKILLS.filter(s => s.area === area && show.has(s.id)).forEach(s => cells[s.level - 1]!.push(s.id));
    const rows = Math.max(...cells.map(c => c.length));
    if (!rows) continue;
    nodes.push({ id: 'lane-' + area, type: 'm', position: { x: 0, y: y + 4 }, draggable: false, selectable: false,
      data: { label: areaName, sub: '', cls: 'lane', ref: '', kind: 'lane' } });
    cells.forEach((ids, lv) => ids.forEach((id, i) => {
      const s = SKILL.get(id)!, st = states.get(id) ?? 'fog';
      nodes.push({ id: 's:' + id, type: 'm', position: { x: LEFT + lv * COL_W, y: y + i * ROW_H }, data: {
        label: s.name, sub: 'L' + s.level + ' · ' + (rec.has(id) ? 'suggested next' : STATE_SUB[st]),
        cls: st + (rec.has(id) ? ' rec' : ''), ref: id, kind: 'skill' } });
    }));
    y += rows * ROW_H + 34;
  }
  for (const n of nodes) {
    if (n.data.kind !== 'skill') continue;
    for (const need of SKILL.get(n.data.ref)?.needs ?? []) {
      if (!show.has(need)) continue;
      const owned = states.get(need) === 'owned';
      edges.push({ id: 'n:' + need + '>' + n.data.ref, source: 's:' + need, target: n.id, type: 'smoothstep',
        style: { stroke: owned ? '#3fc1b0' : '#36605c', strokeWidth: 1.2, opacity: owned ? 0.9 : 0.55 } });
    }
  }
  const px = LEFT + 3 * COL_W + 50, gx = px + 240;
  probes.forEach((q, i) => {
    nodes.push({ id: 'q:' + q.id, type: 'm', position: { x: px, y: i * 76 }, data: {
      label: q.question, sub: q.open ? 'probe · ' + q.hours + ' h' : 'probe · closed', cls: 'probe', ref: q.id, kind: 'probe' } });
    q.skills.filter(k => show.has(k)).forEach(k => edges.push({ id: 'sc:' + k + '>' + q.id, source: 's:' + k, target: 'q:' + q.id,
      type: 'smoothstep', style: { stroke: '#e8c547', strokeDasharray: '5 4', opacity: 0.8 } }));
  });
  goals.forEach((g, i) => {
    nodes.push({ id: 'g:' + g.id, type: 'm', position: { x: gx, y: i * 76 }, data: {
      label: g.title, sub: 'goal · ' + (g.status === 'proof' ? 'proof pending' : g.status), cls: 'goal' + (g.status === 'done' ? ' done' : ''), ref: g.id, kind: 'goal' } });
    g.skills.filter(k => show.has(k)).forEach(k => edges.push({ id: 'tr:' + k + '>' + g.id, source: 's:' + k, target: 'g:' + g.id,
      type: 'smoothstep', animated: g.status === 'active', markerEnd: { type: MarkerType.ArrowClosed, color: '#ff6b4a' },
      style: { stroke: g.status === 'done' ? '#3fc1b0' : '#ff6b4a', opacity: 0.85 } }));
    if (g.fromProbe && probes.some(q => q.id === g.fromProbe))
      edges.push({ id: 'sp:' + g.fromProbe + '>' + g.id, source: 'q:' + g.fromProbe, target: 'g:' + g.id, type: 'smoothstep',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#e8c547' }, style: { stroke: '#e8c547', strokeWidth: 2 } });
  });
  return { nodes, edges };
}

export function MapView() {
  const { b, focus, filter, setFilter, openSkill, edit } = useApp();
  const [all, setAll] = useState(false);
  const { nodes, edges } = useMemo(() => build(b, focus, all), [b, focus, all]);
  const states = useMemo(() => skillStates(b, focus), [b, focus]);
  const rec = recommended(states, focus);
  const prog = routeProgress(states, focus);

  return (
    <section id="mapView">
      <div className="mapbar">
        <div>
          <h2 style={style(colorOf(focus))}><span style={{ color: 'var(--c)' }}>{NAMES[focus]}</span>'s expedition map</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>
            {PATHS[focus].headline} · {prog.owned} of {prog.total} route skills proven
            {filter === 'all' && <> · <button className="linkish" onClick={() => setFilter(focus)}>pin {NAMES[focus]}</button> or pick a person above</>}
          </p>
        </div>
        <label className="chk small"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Whole library</label>
      </div>
      <div className="legend">
        <span><i className="sw" style={{ background: colorOf(focus) }} />proven</span>
        <span><i className="sw" style={{ border: '2px solid ' + colorOf(focus) }} />in progress</span>
        <span><i className="sw" style={{ border: '1px dashed var(--warn)' }} />scouted by a probe</span>
        <span><i className="sw" style={{ border: '1px solid var(--teal)', boxShadow: '0 0 0 2px var(--teal)' }} />suggested next</span>
        <span><i className="sw" style={{ opacity: 0.35, background: 'var(--pan)' }} />fog: not reached yet</span>
        <span>── needs · <span style={{ color: 'var(--warn)' }}>- - scouts</span> · <span style={{ color: 'var(--acc)' }}>→ trains</span></span>
      </div>
      {rec.length > 0 && (
        <p className="small" id="mapNext">Suggested next: {rec.map((id, i) => (
          <span key={id}>{i ? ', ' : ''}<button className="linkish" onClick={() => openSkill(id)}>{SKILL.get(id)?.name}</button></span>))}
        </p>
      )}
      <div className="mapwrap" style={style(colorOf(focus))}>
        <ReactFlow<MapNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.08 }}
          minZoom={0.2} maxZoom={1.6} nodesDraggable={false} nodesConnectable={false} edgesFocusable={false}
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
