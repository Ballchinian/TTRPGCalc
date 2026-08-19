# Recap: approaches tried and dropped

## Hand-rolled SVG donuts instead of a charting dependency

The pies needed a per-slice fill, a per-slice hover explaining where the slice came from, and a
dashed outline for the hypothetical slice. All three are reachable with arc paths and a Bootstrap
`OverlayTrigger` per path, for about 150 lines and no new dependency, which was the alternative
considered before `recharts` went in.

Dropped because the hover is the part that carries the chart. The note this work came from asks for
each slice to explain which combatant it belongs to and whether it is damage or a condition, and a
tooltip anchored to an arc path has to solve pointer tracking and edge flipping by hand. `recharts`
gives that, plus resizing, for one dependency, and the slice maths stays ours: `chartSlices.js` is
pure and tested on its own, so swapping the renderer later touches only `RecapCharts.jsx`.

## Building the source pie out of the per-actor totals

The obvious source split was the contribution table's columns: `dealt` for the red slices and
`enabledOthers` for the amber ones. That double counts. A condition's gain is already inside the
damage the attacker dealt, so the two columns overlap and the pie came out larger than the fight.
`damageSourceSlices` therefore subtracts every credited gain from the attacker's own slice, and the
test that matters is the one asserting the slices add back up to the damage dealt.

## A `recapCharts.js` next to `RecapCharts.jsx`

Renamed to `chartSlices.js`. The two names differ only in case, so on Windows the component's own
import resolved to the data module and the build failed on a missing default export.
