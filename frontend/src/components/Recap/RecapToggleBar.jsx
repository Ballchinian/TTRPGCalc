import { useState } from "react";
import { Button, Collapse, OverlayTrigger, Tooltip } from "react-bootstrap";
import { TOGGLE_GROUPS, RECAP_PRESETS, matchingPreset } from "../../data/recapViews";

const pillStyle = { cursor: "pointer", userSelect: "none" };
const groupStyle = { minWidth: "220px" };

/*
    Picks what the recap shows. The presets are the intended path: each one names a question, so the
    row says what is being read rather than leaving nine flags to be worked out from hover text. The
    individual toggles are still there, one click away, and the preset falls back to "Custom" as soon
    as one of them is moved.
*/
function RecapToggleBar({ toggles, onToggle, onPreset }) {
    const [open, setOpen] = useState(false);
    const activePreset = matchingPreset(toggles);
    const active = RECAP_PRESETS.find(p => p.id === activePreset) ?? null;

    return (
        <div className="mb-3">
            <div className="d-flex gap-2 flex-wrap align-items-center">
                <small className="text-muted">Reading:</small>
                {RECAP_PRESETS.map(preset => (
                    <OverlayTrigger key={preset.id} placement="bottom" overlay={<Tooltip id={`preset-${preset.id}`}>{preset.desc}</Tooltip>}>
                        <Button
                            size="sm"
                            variant={activePreset === preset.id ? "info" : "outline-info"}
                            onClick={() => onPreset(preset.toggles)}
                        >
                            {preset.label}
                        </Button>
                    </OverlayTrigger>
                ))}
                {!active && <span className="badge rounded-pill bg-secondary">Custom</span>}
                <Button size="sm" variant="outline-secondary" className="ms-auto" onClick={() => setOpen(o => !o)}>
                    {open ? "Hide rows" : "Choose rows"}
                </Button>
            </div>

            <div className="text-muted mt-1" style={{ fontSize: "0.8em" }}>
                {active ? active.desc : "Rows chosen by hand."}
            </div>

            <Collapse in={open}>
                <div>
                    <div className="d-flex flex-wrap gap-4 mt-3 pt-3 border-top border-secondary">
                        {TOGGLE_GROUPS.map(group => (
                            <div key={group.id} style={groupStyle}>
                                <div className="fw-semibold" style={{ fontSize: "0.85em" }}>{group.label}</div>
                                <div className="text-muted mb-2" style={{ fontSize: "0.75em" }}>{group.hint}</div>
                                <div className="d-flex gap-1 flex-wrap">
                                    {group.toggles.map(def => (
                                        <OverlayTrigger key={def.key} placement="top" overlay={<Tooltip id={`tt-${def.key}`}>{def.desc}</Tooltip>}>
                                            <span
                                                role="button"
                                                tabIndex={0}
                                                className={`badge rounded-pill ${toggles[def.key] ? "bg-secondary" : "bg-light text-secondary border"}`}
                                                style={pillStyle}
                                                onClick={() => onToggle(def.key)}
                                                onKeyDown={e => { if (e.key === "Enter" || e.key === " ") onToggle(def.key); }}
                                            >
                                                {def.label}
                                            </span>
                                        </OverlayTrigger>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </Collapse>
        </div>
    );
}

export default RecapToggleBar;
