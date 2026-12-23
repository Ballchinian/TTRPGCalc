import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { CRIT_SPEC_DEFS } from "../../../../data/critSpecDefs";
import { useBattleStore } from "../../../../store/battleStore";

const checkboxStyle = { width: "16px", height: "16px", cursor: "pointer", flexShrink: 0, display: "block" };

function CritSpecToggle({ actor, group }) {
    const updateCharacterInList = useBattleStore(state => state.updateCharacterInList);
    const description = CRIT_SPEC_DEFS[group]?.description;
    const toggle = (critSpec) => {
        if (actor) updateCharacterInList(actor.side, actor.id, c => ({ ...c, critSpec }));
    };
    const tooltip = (
        <Tooltip id="crit-spec-tooltip">
            {description
                ? <><strong>{group} crit spec:</strong><br />{description}</>
                : "No weapon group set - crit spec effect must be applied manually."}
        </Tooltip>
    );

    return (
        <div className="d-flex align-items-center justify-content-between mb-3 px-1">
            <OverlayTrigger trigger={["hover", "focus"]} placement="top" overlay={tooltip}>
                <span style={{ cursor: "help" }}>Crit Spec</span>
            </OverlayTrigger>
            <input
                type="checkbox" id="crit-spec-toggle" style={checkboxStyle}
                checked={actor?.critSpec ?? false} onChange={e => toggle(e.target.checked)}
            />
        </div>
    );
}

export default CritSpecToggle;
