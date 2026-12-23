import { useBattleStore } from "../../../store/battleStore";

const PICKER_HINT = "\"Is it worth it?\" steps a condition counted in rounds down on this creature's turn.";

const selectStyle = {
    width: "100%", background: "#222", color: "white",
    border: "1px solid #555", borderRadius: "4px", padding: "2px", fontSize: "11px",
};

export function provenanceFromChoice(actorId, everyone, round) {
    const actor = everyone.find(c => c.id === actorId);
    return actor ? { actor: { id: actor.id, name: actor.name, side: actor.side }, round } : { round };
}

function ConditionSourcePicker({ value, onChange }) {
    const parties = useBattleStore(state => state.parties);
    const everyone = [...parties.heroes, ...parties.foes];

    return (
        <select
            value={value}
            aria-label="Applied by"
            title={PICKER_HINT}
            style={selectStyle}
            onClick={e => e.stopPropagation()}
            onChange={e => { e.stopPropagation(); onChange(e.target.value); }}
        >
            <option value="">Nobody in particular</option>
            {everyone.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
    );
}

export default ConditionSourcePicker;
