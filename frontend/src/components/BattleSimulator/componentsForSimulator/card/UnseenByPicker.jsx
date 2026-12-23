import { pillRowStyle } from "./fieldStyles";
import PillButton from "./PillButton";

/*
    Visibility conditions are about a pair of creatures, not one: they force a flat check on whoever
    targets this creature, and make that creature off-guard to it. Ticking the observers narrows both
    halves to those creatures; ticking none leaves it hidden from the room, which is the plain reading.
*/
function UnseenByPicker({ observers, against = [], onChange }) {
    const toggle = (id) => onChange(current => (current.includes(id) ? current.filter(x => x !== id) : [...current, id]));
    return (
        <>
            <div style={{ marginBottom: "4px", color: "white" }}>Unseen by</div>
            <div style={{ fontSize: "11px", color: "#aaa", marginBottom: "4px" }}>
                {against.length > 0
                    ? "Only these creatures roll the flat check, and only they are off-guard to this one."
                    : "Nobody named: hidden from everyone, and everyone it attacks is off-guard to it."}
            </div>
            <div style={pillRowStyle}>
                {observers.map(o => (
                    <PillButton key={o.id} selected={against.includes(o.id)} onSelect={() => toggle(o.id)}>{o.name}</PillButton>
                ))}
            </div>
        </>
    );
}

export default UnseenByPicker;
