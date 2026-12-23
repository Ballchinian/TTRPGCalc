import { useBattleStore } from "../../../store/battleStore";
import type { Combatant } from "../../../../../backend/types/combatant.ts";
import type { Provenance } from "../../../../../backend/types/condition.ts";

const PICKER_HINT = "\"Is it worth it?\" steps a condition counted in rounds down on this creature's turn.";

export function provenanceFromChoice(actorId: string, everyone: Combatant[], round: number): Provenance {
    const actor = everyone.find(c => c.id === actorId);
    return actor ? { actor: { id: actor.id, name: actor.name, side: actor.side }, round } : { round };
}

function ConditionSourcePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
    const parties = useBattleStore(state => state.parties);
    const everyone = [...parties.heroes, ...parties.foes];

    return (
        <select
            value={value}
            aria-label="Applied by"
            title={PICKER_HINT}
            className="small-field w-100"
            style={{ fontSize: "11px" }}
            onChange={e => onChange(e.target.value)}
        >
            <option value="">Nobody in particular</option>
            {everyone.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
    );
}

export default ConditionSourcePicker;
