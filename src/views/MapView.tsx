// The expedition map (spec/map): one person's skills as a graph with fog of war. Left to right:
// skills by area (rows) and level (columns), then probes (questions being explored), then goals.
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo, useState } from 'react';
import { areaText, pathText, t, useLang } from '../i18n';
import { PATHS } from '../library/paths';
import { AREAS, SKILL, SKILLS, skillName } from '../library/skills';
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
const COL_W = 210, ROW_H = 62, LEFT = 170;

function build(b: BoardData, pid: PersonId, all: boolean): { nodes: MapNode[]; edges: Edge[] } {
  const states = skillStates(b, pid);
  const rec = new Set(recommended(states, pid));
  const goals = [...b.goals.values()].filter(g => g.owner === pid && g.status !== 'dropped' && g.status !== 'draft');
  const probes = [...b.probes.values()].filter(q => q.owner === pid);

  // Which skills to show: the route, whatever this person touched, and what those build on.
  const show = new Set<string>(all ? SKILLS.map(s => s.id) : PATHS[pid].route);
  states.forEach((_, id) => show.add(id));
  for (const id of [...show]) SKILL.get(id)?.needs.forEach(n => show.add(n));

  const nodes: MapNode[] = [], edges: Edge[] = [];
  let y = 0;
  for (const [area, areaName, blurb] of AREAS) {
    const cells: string[][] = [[], [], []];
    SKILLS.filter(s => s.area === area && show.has(s.id)).forEach(s => cells[s.level - 1]!.push(s.id));
    const rows = Math.max(...cells.map(c => c.length));
    if (!rows) continue;
    nodes.push({ id: 'lane-' + area, type: 'm', position: { x: 0, y: y + 4 }, draggable: false, selectable: false,
      data: { label: areaText(area, areaName, blurb)[0], sub: '', cls: 'lane', ref: '', kind: 'lane' } });
    cells.forEach((ids, lv) => ids.forEach((id, i) => {
      const s = SKILL.get(id)!, st: SkillState = states.get(id) ?? 'fog';
      nodes.push({ id: 's:' + id, type: 'm', position: { x: LEFT + lv * COL_W, y: y + i * ROW_H }, data: {
        label: skillName(id), sub: 'L' + s.level + ' · ' + (rec.has(id) ? t('state.suggested') : t('state.' + st)),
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
      label: q.question, sub: q.open ? t('map.probeOpen', { h: q.hours }) : t('map.probeClosed'), cls: 'probe', ref: q.id, kind: 'probe' } });
    q.skills.filter(k => show.has(k)).forEach(k => edges.push({ id: 'sc:' + k + '>' + q.id, source: 's:' + k, target: 'q:' + q.id,
      type: 'smoothstep', style: { stroke: '#e8c547', strokeDasharray: '5 4', opacity: 0.8 } }));
  });
  goals.forEach((g, i) => {
    nodes.push({ id: 'g:' + g.id, type: 'm', position: { x: gx, y: i * 76 }, data: {
      label: g.title, sub: t('map.goal', { status: t('status.' + g.status) }), cls: 'goal' + (g.status === 'done' ? ' done' : ''), ref: g.id, kind: 'goal' } });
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
  const lang = useLang();
  const [all, setAll] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { nodes, edges } = useMemo(() => build(b, focus, all), [b, focus, all, lang]);
  const states = useMemo(() => skillStates(b, focus), [b, focus]);
  const rec = recommended(states, focus);
  const prog = routeProgress(states, focus);

  return (
    <section id="mapView">
      <div className="mapbar">
        <div>
          <h2 style={style(colorOf(focus))}>{t('map.heading', { name: NAMES[focus] })}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>
            {pathText(focus, PATHS[focus]).headline} · {t('map.progress', { owned: prog.owned, total: prog.total })}
            {filter === 'all' && <> · <button className="linkish" onClick={() => setFilter(focus)}>{t('map.pin', { name: NAMES[focus] })}</button></>}
          </p>
        </div>
        <label className="chk small"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> {t('map.whole')}</label>
      </div>
      <div className="legend">
        <span><i className="sw" style={{ background: colorOf(focus) }} />{t('state.owned')}</span>
        <span><i className="sw" style={{ border: '2px solid ' + colorOf(focus) }} />{t('state.active')}</span>
        <span><i className="sw" style={{ border: '1px dashed var(--warn)' }} />{t('state.scouted')}</span>
        <span><i className="sw" style={{ border: '1px solid var(--teal)', boxShadow: '0 0 0 2px var(--teal)' }} />{t('state.suggested')}</span>
        <span><i className="sw" style={{ opacity: 0.35, background: 'var(--pan)' }} />{t('state.fog')}</span>
        <span>{t('map.edges')}</span>
      </div>
      {rec.length > 0 && (
        <p className="small" id="mapNext">{t('map.next')} {rec.map((id, i) => (
          <span key={id}>{i ? ', ' : ''}<button className="linkish" onClick={() => openSkill(id)}>{skillName(id)}</button></span>))}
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
