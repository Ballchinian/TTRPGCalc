import { useState } from "react";
import { Button, Collapse, OverlayTrigger, Tooltip } from "react-bootstrap";
import { useRewindStore } from "../../../store/rewindStore";
import { useHotkey } from "../../../hooks/useHotkey";

const smallStyle = { fontSize: "0.75em" };
const stepStyle = { ...smallStyle, cursor: "pointer", userSelect: "none" };

/*
    Stepping back through resolved actions and round ends. The list is newest first, and picking one
    puts the battle back to just before it ran, which is also how a fight is branched: rewind to the
    round the experiment starts from, resolve it differently, and save that into its own slot.
*/
function RewindPanel() {
    const [open, setOpen] = useState(false);
    const steps = useRewindStore(state => state.steps);
    const stepBack = useRewindStore(state => state.stepBack);
    const rewindTo = useRewindStore(state => state.rewindTo);

    const newestFirst = [...steps].reverse();
    const last = newestFirst[0] ?? null;

    useHotkey("u", stepBack, !!last);

    return (
        <div className="mb-2">
            <div className="d-flex gap-1">
                <OverlayTrigger overlay={
                    <Tooltip>
                        {last
                            ? `Undo "${last.label}" (round ${last.round}) and everything it changed. Shortcut: U`
                            : "Nothing to step back to yet. Resolved actions and round ends are recorded here."}
                    </Tooltip>
                }>
                    <span className="flex-grow-1 d-flex">
                        <Button variant="outline-light" size="sm" className="w-100" onClick={stepBack} disabled={!last}>
                            ◀ Step back
                        </Button>
                    </span>
                </OverlayTrigger>
                <Button
                    variant="outline-secondary" size="sm"
                    onClick={() => setOpen(o => !o)}
                    disabled={steps.length === 0}
                    title="Show every step that can be rewound to"
                >
                    {steps.length}
                </Button>
            </div>

            <Collapse in={open && steps.length > 0}>
                <div>
                    <div className="border border-secondary rounded mt-1 p-2">
                        <div className="text-muted mb-1" style={smallStyle}>
                            Puts the battle back to just before the step, and drops it.
                        </div>
                        {newestFirst.map(step => (
                            <div
                                key={step.id}
                                role="button"
                                tabIndex={0}
                                className="text-info d-flex justify-content-between"
                                style={stepStyle}
                                onClick={() => { rewindTo(step.id); setOpen(false); }}
                                onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { rewindTo(step.id); setOpen(false); } }}
                            >
                                <span className="text-truncate">↩ {step.label}</span>
                                <span className="text-muted ms-2">r{step.round}</span>
                            </div>
                        ))}
                        <div className="text-muted mt-2" style={smallStyle}>
                            Kept for this visit only, and edits made by hand on a card are not included.
                        </div>
                    </div>
                </div>
            </Collapse>
        </div>
    );
}

export default RewindPanel;
