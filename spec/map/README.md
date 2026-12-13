# Map (expedition map and topic trees)

Status: v2 built: rendering fixes and topic trees (first topic: users and access in apps).

## 1. Purpose
One picture of where a person stands: what is proven, what is being explored, and what is
still in the fog, with goals and probes next to the skills they train or explore. And, for a
topic you want to know more about ("users and access in apps"), the tree of everything it
takes to get there, from first steps to the deepest skill, with who on the team has proven what.

## 2. Concepts
- **My route** (the map so far): one person's route skills, what they touched, and what those
  build on; probes and goals to the right.
- **Topic**: a named destination, like *Users and access in apps*. It lists its end skills;
  its **tree** is those skills plus everything they build on, all the way down
  (`src/library/topics.ts`).
- **Ready** (topic tree only): every skill it builds on is proven by this person. Unlike the
  route's *next*, nothing is assumed known: the tree is honest about the whole way.
- Edges: *builds on* (skill → skill), *scouts* (skill → probe, dashed), *trains* (skill →
  goal, arrow), *became* (probe → goal).

## 3. Data
None of its own; drawn from the board and the library (React Flow, `src/views/MapView.tsx`).
Topics are code, like skills and routes. Drafts are not drawn.

## 4. Lifecycle
None.

## 5. Measures
- My route: skill states and suggested next, as in the skills spec; route progress
  (proven / route length).
- Topic tree: per skill the focus person's state (proven, in progress, scouted, ready, fog),
  and three dots, one per member: filled = proven, ring = in progress. Tree progress =
  proven / skills in the tree.

## 6. Screens
- Map tab, one person at a time (the person filter, then "I am"). A switch: **My route** /
  **Topic tree**; the topic tree has a topic picker (one topic for now). The choice is kept
  while the tab is open, not saved.
- **Layout** (both views): a skill always sits to the right of what it builds on (columns are
  steps along "builds on", not levels; the level stays in the node's small line), so every
  edge runs left to right. Rows group skills by area in My route; the topic tree groups by
  column only. Each node has a fixed size: the small line is one line ("L2 · ready"), the
  name at most two lines. No two nodes overlap.
- **Zoom**: the map opens fitted to its width, at most 100% and never below 55%, starting at
  the top; pinch or the zoom buttons zoom, the scroll wheel and dragging move. The zoom
  buttons show their icons.
- "Whole library" (My route only) shows every skill.
- Clicking a skill opens the skill drawer; a goal or probe opens its editor. The map code
  loads only when the tab opens.
- An empty board shows the same map with every skill in fog or suggested, and no goal or
  probe column.

## 7. Persistence
Nothing stored.

## 8. Acceptance
1. With a verified goal and a probe, My route shows proven, suggested, goal and probe nodes
   and edges.
2. On an empty board, at 1280 and at 500 px wide, the map draws edges, no two nodes overlap,
   and every edge goes left to right; the same with "Whole library".
3. The zoom buttons' icons have a visible size.
4. Topic tree "Users and access in apps": 15 skills (the 8 identity skills and what they build
   on), no overlaps, edges left to right; a skill the focus person proved shows as proven and
   gives that person's dot; a skill whose needs are all proven shows as ready.
5. Clicking a topic-tree skill opens its drawer.

## 9. Later
Saved layouts; dragging nodes; more topics (one at a time, written with the person who
wants it); builder blocks for topic skills.
