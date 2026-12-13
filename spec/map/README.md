# Map (expedition map)

## 1. Purpose
One picture of where a person stands: what is proven, what is being explored, and what is
still in the fog, with goals and probes next to the skills they train or explore.

## 2. Concepts
Nodes: skills (rows by area, columns by level), probes, goals. Edges: *builds on*
(skill → skill), *scouts* (skill → probe, dashed), *trains* (skill → goal, arrow),
*became* (probe → goal).

## 3. Data
None of its own; drawn from the board and the library (React Flow, `src/views/MapView.tsx`).
Drafts are not drawn.

## 4. Lifecycle
None.

## 5. Measures
Skill states and suggested next, as in the skills spec; route progress (proven / route length).

## 6. Screens
Map tab, one person at a time (the person filter, then "I am"); "Whole library" shows every
skill. Clicking a skill opens the skill drawer; a goal or probe opens its editor. The map code
loads only when the tab opens.

## 7. Persistence
Nothing stored.

## 8. Acceptance
With a verified goal and a probe, the map shows proven, suggested, goal and probe nodes and edges.

## 9. Later
Saved layouts; dragging nodes.
