import { useMemo, useState } from "react";
import { Button, ButtonGroup } from "react-bootstrap";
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
    neutral: "credited to nobody",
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

    `counterfactuals` are the hypotheses the fight produced, one of which can be added as a dashed
    slice. Only one at a time: each is the same rolls rerun under a different missing debuff, so two
    together would put the same damage on the chart twice.
*/
function RecapCharts({ recapHistory, counterfactuals = [], showHypothetical }) {
    const [chosen, setChosen] = useState(null);
    const offered = showHypothetical ? counterfactuals.filter(c => c.damageGain > 0) : [];
    const hypothetical = offered.some(c => c.key === chosen) ? chosen : (offered[0]?.key ?? null);

    const sources = useMemo(() => damageSourceSlices(recapHistory, { hypothetical }), [recapHistory, hypothetical]);
    const prevented = useMemo(() => damagePreventedSlices(recapHistory), [recapHistory]);

    return (
        <>
            {offered.length > 1 && (
                <div className="d-flex gap-2 flex-wrap align-items-center mb-3">
                    <small className="text-muted">Hypothetical slice:</small>
                    <ButtonGroup size="sm">
                        {offered.map(c => (
                            <Button
                                key={c.key}
                                variant={hypothetical === c.key ? "secondary" : "outline-secondary"}
                                onClick={() => setChosen(c.key)}
                            >
                                {c.label}
                            </Button>
                        ))}
                    </ButtonGroup>
                </div>
            )}

            <div className="d-flex flex-wrap gap-5">
                <Donut
                    title="Where the damage came from"
                    note={
                        hypothetical
                            ? "Own damage against the damage each combatant's conditions handed the rolls. The dashed slice is a debuff the fight never had."
                            : "Own damage against the damage each combatant's conditions handed the rolls. Turn on the hypotheticals row to add a debuff the fight never had."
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
        </>
    );
}

export default RecapCharts;
