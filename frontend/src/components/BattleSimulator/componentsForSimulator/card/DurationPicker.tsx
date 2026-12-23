import { ACTOR_DURATIONS, DURATION_DEFS } from "../../../../data/durationDefs";
import { useBattleStore } from "../../../../store/battleStore";
import Tip from "../../../utility/Tip";
import PillButton from "../../../utility/PillButton";
import type { DurationChoice } from "./conditionDuration";

interface DurationPickerProps extends DurationChoice {
    onDurationType: (type: DurationChoice["durationType"]) => void;
    onRemaining: (rounds: number) => void;
}

function DurationPicker({ durationType, remaining, onDurationType, onRemaining }: DurationPickerProps) {
    const hasActiveActor = useBattleStore(state => !!state.target.activeActor);
    return (
        <>
            <div className="d-flex flex-wrap gap-1 mb-1">
                {DURATION_DEFS.map(def => {
                    const needsActor = ACTOR_DURATIONS.has(def.type) && !hasActiveActor;
                    const hint = needsActor ? "Requires an active actor to be selected" : def.desc;
                    return (
                        <Tip key={def.type} popperConfig={{ strategy: "fixed" }} text={hint}>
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
                    className="small-field w-100 mb-1"
                />
            )}
        </>
    );
}

export default DurationPicker;
