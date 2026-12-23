import { useState } from "react";
import { Button, Collapse, OverlayTrigger, Tooltip } from "react-bootstrap";
import { useHotkey } from "../../../hooks/useHotkey";
import { useRewindStore } from "../../../store/rewindStore";

const smallStyle = { fontSize: "0.75em" };
const stepStyle = { ...smallStyle, cursor: "pointer", userSelect: "none" };

const RewindStep = ({ step, onPick }) => (
    <div
        role="button"
        tabIndex={0}
        className="text-info d-flex justify-content-between"
        style={stepStyle}
        onClick={onPick}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") onPick(); }}
    >
        <span className="text-truncate">↩ {step.label}</span>
        <span className="text-muted ms-2">r{step.round}</span>
    </div>
);

const RewindList = ({ steps, onPick }) => (
    <div className="border border-secondary rounded mt-1 p-2">
        <div className="text-muted mb-1" style={smallStyle}>
            Puts the battle back to just before the step, and drops it.
        </div>
        {steps.map(step => <RewindStep key={step.id} step={step} onPick={() => onPick(step.id)} />)}
        <div className="text-muted mt-2" style={smallStyle}>
            Kept for this visit only, and edits made by hand on a card are not included.
        </div>
    </div>
);

function RewindPanel() {
    const [open, setOpen] = useState(false);
    const steps = useRewindStore(state => state.steps);
    const stepBack = useRewindStore(state => state.stepBack);
    const rewindTo = useRewindStore(state => state.rewindTo);

    const newestFirst = [...steps].reverse();
    const last = newestFirst[0] ?? null;
    useHotkey("u", stepBack, !!last);

    const hint = last
        ? `Undo "${last.label}" (round ${last.round}) and everything it changed. Shortcut: U`
        : "Nothing to step back to yet. Resolved actions and round ends are recorded here.";

    return (
        <div className="mb-2">
            <div className="d-flex gap-1">
                <OverlayTrigger overlay={<Tooltip>{hint}</Tooltip>}>
                    <span className="flex-grow-1 d-flex">
                        <Button variant="outline-light" size="sm" className="w-100" onClick={stepBack} disabled={!last}>
                            ◀ Step back
                        </Button>
                    </span>
                </OverlayTrigger>
                <Button
                    variant="outline-secondary" size="sm" onClick={() => setOpen(o => !o)} disabled={!last}
                    title="Show every step that can be rewound to"
                >
                    {steps.length}
                </Button>
            </div>
            <Collapse in={open && !!last}>
                <div>
                    <RewindList steps={newestFirst} onPick={id => { rewindTo(id); setOpen(false); }} />
                </div>
            </Collapse>
        </div>
    );
}

export default RewindPanel;
