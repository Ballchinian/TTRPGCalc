import PillButton from "../../../utility/PillButton";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";

interface UnseenByPickerProps {
    observers: Combatant[];
    against?: string[];
    onChange: (ids: string[]) => void;
}

function UnseenByPicker({ observers, against = [], onChange }: UnseenByPickerProps) {
    const toggle = (id: string) => onChange(against.includes(id) ? against.filter(x => x !== id) : [...against, id]);
    return (
        <>
            <div style={{ marginBottom: "4px", color: "white" }}>Unseen by</div>
            <div style={{ fontSize: "11px", color: "#aaa", marginBottom: "4px" }}>
                {against.length > 0
                    ? "Only these creatures roll the flat check, and only they are off-guard to this one."
                    : "Nobody named: hidden from everyone, and everyone it attacks is off-guard to it."}
            </div>
            <div className="d-flex flex-wrap gap-1 mb-1">
                {observers.map(o => (
                    <PillButton key={o.id} selected={against.includes(o.id)} onSelect={() => toggle(o.id)}>{o.name}</PillButton>
                ))}
            </div>
        </>
    );
}

export default UnseenByPicker;
