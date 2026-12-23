import { Tooltip } from "react-bootstrap";
import { ACTOR_DURATIONS, DURATION_DEFS } from "../../../../data/durationDefs";
import { useBattleStore } from "../../../../store/battleStore";
import Tip from "../../../utility/Tip";
import { fullWidthFieldStyle, pillRowStyle } from "./fieldStyles";
import PillButton from "../../../utility/PillButton";

function DurationPicker({ idPrefix, durationType, remaining, onDurationType, onRemaining }) {
    const hasActiveActor = useBattleStore(state => !!state.target.activeActor);
    return (
        <>
            <div style={pillRowStyle}>
                {DURATION_DEFS.map(def => {
                    const needsActor = ACTOR_DURATIONS.has(def.type) && !hasActiveActor;
                    const hint = needsActor ? "Requires an active actor to be selected" : def.desc;
                    return (
                        <Tip key={def.type} popperConfig={{ strategy: "fixed" }} overlay={<Tooltip id={`${idPrefix}-${def.type}`}>{hint}</Tooltip>}>
                            <PillButton selected={durationType === def.type} disabled={needsActor} onSelect={() => onDurationType(def.type)}>
                                {def.label}
                            </PillButton>
                        </Tip>
                    );
                })}
            </div>
            {durationType === "rounds" && (
                <input
                    type="number" min={1} value={remaining} aria-label="Rounds"
                    onChange={e => onRemaining(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    onWheel={e => e.preventDefault()}
                    style={fullWidthFieldStyle}
                />
            )}
        </>
    );
}

export default DurationPicker;
