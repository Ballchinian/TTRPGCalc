import { CRIT_SPEC_DEFS } from "../../../../data/critSpecDefs";
import { useBattleStore } from "../../../../store/battleStore";
import Hint from "../../../utility/Hint";

const checkboxStyle = { width: "24px", height: "24px", cursor: "pointer", flexShrink: 0, display: "block" };

function CritSpecToggle({ actor, group }) {
    const updateCharacterInList = useBattleStore(state => state.updateCharacterInList);
    const description = CRIT_SPEC_DEFS[group]?.description;
    const toggle = (critSpec) => {
        if (actor) updateCharacterInList(actor.side, actor.id, c => ({ ...c, critSpec }));
    };
    const hint = description
        ? <><strong>{group} crit spec:</strong><br />{description}</>
        : "No weapon group set - crit spec effect must be applied manually.";

    return (
        <div className="d-flex align-items-center justify-content-between mb-3 px-1">
            <Hint text={hint}>Crit Spec</Hint>
            <input
                type="checkbox" id="crit-spec-toggle" aria-label="Crit Spec" style={checkboxStyle}
                checked={actor?.critSpec ?? false} onChange={e => toggle(e.target.checked)}
            />
        </div>
    );
}

export default CritSpecToggle;
