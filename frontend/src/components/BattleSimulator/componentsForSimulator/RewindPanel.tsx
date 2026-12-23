import { useState, type CSSProperties } from "react";
import { Button, Collapse } from "react-bootstrap";
import { useHotkey } from "../../../hooks/useHotkey";
import { useRewindStore, type RewindStep as Step } from "../../../store/rewindStore";
import PlainButton from "../../utility/PlainButton";
import Tip from "../../utility/Tip";

const smallStyle: CSSProperties = { fontSize: "0.75em" };

const RewindStep = ({ step, onPick }: { step: Step; onPick: () => void }) => (
    <PlainButton className="text-info d-flex justify-content-between w-100" style={smallStyle} onClick={onPick}>
        <span className="text-truncate">↩ {step.label}</span>
        <span className="text-muted ms-2">r{step.round}</span>
    </PlainButton>
);

const RewindList = ({ steps, onPick }: { steps: Step[]; onPick: (id: number) => void }) => (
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
                <Tip text={hint}>
                    <span className="flex-grow-1 d-flex">
                        <Button variant="outline-light" size="sm" className="w-100" onClick={stepBack} disabled={!last}>
                            ◀ Step back
                        </Button>
                    </span>
                </Tip>
                <Button
                    variant="outline-secondary" size="sm" onClick={() => setOpen(o => !o)} disabled={!last}
                    title="Show every step that can be rewound to" aria-expanded={open && !!last}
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
