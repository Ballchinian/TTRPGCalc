import { useMemo } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { damageSourceSlices, damagePreventedSlices, sliceTotal } from "./chartSlices";

const smallStyle = { fontSize: "0.85em" };
const tooltipStyle = {
    background: "var(--app-panel)",
    border: "1px solid rgba(255,255,255,0.2)",
    borderRadius: "4px",
    padding: "8px 10px",
    maxWidth: "280px",
};
const swatchStyle = { width: "10px", height: "10px", borderRadius: "2px", display: "inline-block" };

const KIND_LABEL = {
    damage: "damage dealt",
    conditions: "damage enabled by conditions",
    debuffs: "damage removed by conditions",
    defence: "damage absorbed",
    neutral: "no recorded source",
    hypothetical: "hypothetical",
};

function SliceTooltip({ active, payload, total }) {
    if (!active || !payload?.length) return null;
    const slice = payload[0].payload;
    const share = total > 0 ? Math.round((slice.value / total) * 100) : 0;
    return (
        <div style={tooltipStyle} className="text-white">
            <div className="fw-semibold">
                <span style={{ ...swatchStyle, background: slice.colour }} className="me-2" />
                {slice.name}
            </div>
            <div style={smallStyle}>{slice.value} dmg, {share}% - {KIND_LABEL[slice.kind]}</div>
            <div className="text-muted mt-1" style={smallStyle}>{slice.detail}</div>
        </div>
    );
}

function Donut({ title, note, slices, emptyText }) {
    const total = sliceTotal(slices);

    return (
        <div className="flex-grow-1" style={{ minWidth: "320px" }}>
            <div className="fw-semibold mb-1">{title}</div>
            <div className="text-muted mb-2" style={smallStyle}>{note}</div>

            {slices.length === 0
                ? <p className="text-muted">{emptyText}</p>
                : <>
                    <div style={{ width: "100%", height: "260px" }}>
                        <ResponsiveContainer>
                            <PieChart>
                                <Pie data={slices} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="82%" paddingAngle={1} isAnimationActive={false}>
                                    {slices.map(slice => (
                                        <Cell
                                            key={slice.key}
                                            fill={slice.colour}
                                            stroke="rgba(0,0,0,0.4)"
                                            /* the hypothetical slice is outlined, not filled solid, so it never reads as damage that landed */
                                            strokeDasharray={slice.kind === "hypothetical" ? "4 3" : undefined}
                                        />
                                    ))}
                                </Pie>
                                <Tooltip content={<SliceTooltip total={total} />} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="d-flex flex-column gap-1 mt-2" style={smallStyle}>
                        {slices.map(slice => (
                            <div key={slice.key} className="d-flex justify-content-between">
                                <span className="text-truncate">
                                    <span style={{ ...swatchStyle, background: slice.colour }} className="me-2" />
                                    {slice.name}
                                </span>
                                <span className="text-muted ms-2">
                                    {slice.value} ({total > 0 ? Math.round((slice.value / total) * 100) : 0}%)
                                </span>
                            </div>
                        ))}
                    </div>
                  </>
            }
        </div>
    );
}

/*
    The recap as two pies. Damage is red, condition-enabled damage amber and condition-prevented
    damage violet, each shaded per combatant, so a six-strong party does not merge into one wedge.
*/
function RecapCharts({ recapHistory, includeOffGuard }) {
    const sources = useMemo(() => damageSourceSlices(recapHistory, { includeOffGuard }), [recapHistory, includeOffGuard]);
    const prevented = useMemo(() => damagePreventedSlices(recapHistory), [recapHistory]);

    return (
        <div className="d-flex flex-wrap gap-5">
            <Donut
                title="Where the damage came from"
                note={
                    includeOffGuard
                        ? "Own damage against the damage each combatant's conditions handed the rolls. The dashed slice is the off-guard hypothetical, which never landed."
                        : "Own damage against the damage each combatant's conditions handed the rolls. Turn on the off-guard row to add the hypothetical."
                }
                slices={sources}
                emptyText="No damage has been dealt yet."
            />
            <Donut
                title="Damage removed from the game"
                note="What never reached anyone's HP. An action never taken, because slowed or stunned took it away, cannot be counted: nothing records a turn that did not happen."
                slices={prevented}
                emptyText="Nothing has been kept off the board yet."
            />
        </div>
    );
}

export default RecapCharts;
