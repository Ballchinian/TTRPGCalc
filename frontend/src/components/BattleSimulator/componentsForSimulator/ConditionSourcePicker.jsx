import { useBattleStore } from "../../../store/battleStore";
import { NEUTRAL_ORIGINS, UNRECORDED_ORIGIN } from "../../../data/conditionOrigins";

/*
    Who or what a hand-applied condition should be credited to.

    The app never sees the board, so flanking, cover and an ally's Aid are invisible to it. Asking
    here is the only way the recap can tell damage a player enabled from damage the positioning did,
    and the difference is the whole point of the contribution reading.
*/

const ACTOR_PREFIX = "actor:";

const selectStyle = {
    width: "100%", background: "#222", color: "white",
    border: "1px solid #555", borderRadius: "4px", padding: "2px", fontSize: "11px",
};

//Turns a picked value into the provenance buildConditionSource expects
export function provenanceFromChoice(choice, everyone = [], round = 1, actionName = null) {
    if (choice?.startsWith(ACTOR_PREFIX)) {
        const actor = everyone.find(c => c.id === choice.slice(ACTOR_PREFIX.length));
        if (actor) return { actor: { id: actor.id, name: actor.name, side: actor.side }, round, actionName };
    }
    return { round, origin: choice ?? UNRECORDED_ORIGIN };
}

function ConditionSourcePicker({ value, onChange, disabled = false, title }) {
    const parties = useBattleStore(state => state.parties);
    const everyone = [...parties.heroes, ...parties.foes];

    return (
        <select
            value={value}
            disabled={disabled}
            title={title}
            style={{ ...selectStyle, opacity: disabled ? 0.5 : 1 }}
            onClick={e => e.stopPropagation()}
            onChange={e => { e.stopPropagation(); onChange(e.target.value); }}
        >
            <option value={UNRECORDED_ORIGIN}>Source not recorded</option>
            <optgroup label="Nobody's turn">
                {NEUTRAL_ORIGINS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </optgroup>
            {everyone.length > 0 && (
                <optgroup label="Applied by">
                    {everyone.map(c => <option key={c.id} value={`${ACTOR_PREFIX}${c.id}`}>{c.name}</option>)}
                </optgroup>
            )}
        </select>
    );
}

export default ConditionSourcePicker;
