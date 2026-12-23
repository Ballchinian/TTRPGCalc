import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { ACTOR_DURATIONS, DURATION_DEFS } from "../../../../data/durationDefs";
import { fullWidthFieldStyle, pillRowStyle } from "./fieldStyles";
import PillButton from "./PillButton";

//idPrefix keeps the tooltip ids apart when two pickers are open on one card
function DurationPicker({ idPrefix, durationType, remaining, hasActiveActor, onDurationType, onRemaining }) {
    return (
        <>
            <div style={pillRowStyle}>
                {DURATION_DEFS.map(def => {
                    const needsActor = ACTOR_DURATIONS.has(def.type) && !hasActiveActor;
                    const hint = needsActor ? "Requires an active actor to be selected" : def.desc;
                    return (
                        <OverlayTrigger key={def.type} placement="top" popperConfig={{ strategy: "fixed" }} overlay={<Tooltip id={`${idPrefix}-${def.type}`}>{hint}</Tooltip>}>
                            <PillButton selected={durationType === def.type} disabled={needsActor} onSelect={() => onDurationType(def.type)}>
                                {def.label}
                            </PillButton>
                        </OverlayTrigger>
                    );
                })}
            </div>
            {durationType === "rounds" && (
                <input
                    type="number" min={1} value={remaining}
                    onChange={e => onRemaining(Math.max(1, parseInt(e.target.value) || 1))}
                    onWheel={e => e.preventDefault()}
                    style={fullWidthFieldStyle}
                />
            )}
        </>
    );
}

export default DurationPicker;
