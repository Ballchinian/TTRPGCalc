import { useState } from "react";
import { combatantsOf } from "../../../../store/battle/combatants";
import { initiativeEntry } from "../../../../store/battle/initiativeSlice";
import { useBattleStore } from "../../../../store/battleStore";
import PromptPanel from "../PromptPanel";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";
import type { DiceMode } from "../../../../data/diceModes";
import type { InitiativeEntry } from "../../../../store/battle/battleState";

const Picked = ({ entries }: { entries: InitiativeEntry[] }) => (
    <div style={{ fontSize: "0.8rem", marginBottom: "8px" }}>
        {entries.map((p, i) => <div key={p.id} style={{ color: "var(--app-soft)" }}>{i + 1}. {p.name}</div>)}
    </div>
);

function InitiativePicker({ onClose }: { onClose: () => void }) {
    const parties = useBattleStore(s => s.parties);
    const rollInitiative = useBattleStore(s => s.rollInitiative);
    const setInitiativeOrder = useBattleStore(s => s.setInitiativeOrder);
    const [picked, setPicked] = useState<InitiativeEntry[]>([]);

    const everyone = combatantsOf(parties);
    const unpicked = everyone.filter(c => !picked.some(p => p.id === c.id));

    const roll = (mode: DiceMode) => { onClose(); rollInitiative(mode); };
    const pick = (c: Combatant) => {
        const next = [...picked, initiativeEntry(c)];
        setPicked(next);
        if (next.length < everyone.length) return;
        setInitiativeOrder(next);
        onClose();
    };

    return (
        <PromptPanel
            role="group" aria-label="Choose initiative order" title="Choose initiative order"
            layer={1055} borderColor="rgba(120,160,220,0.5)" titleColor="rgba(150,190,240,0.95)"
            subtitle={`Pick each combatant in turn order (${picked.length}/${everyone.length}). Or switch method:`}
        >
            <div className="d-flex gap-2 mb-2">
                <button type="button" className="btn btn-sm btn-outline-info" onClick={() => roll("avg")}>Use Avg order</button>
                <button type="button" className="btn btn-sm btn-outline-info" onClick={() => roll("luck")}>Use Luck order</button>
            </div>
            {picked.length > 0 && <Picked entries={picked} />}
            <div className="d-flex flex-wrap gap-2">
                {unpicked.map(c => (
                    <button key={c.id} type="button" className="btn btn-sm btn-outline-light" onClick={() => pick(c)}>
                        {c.name} <span style={{ opacity: 0.5 }}>({(c.stats?.perception ?? -1) >= 0 ? "+" : ""}{c.stats?.perception ?? 0})</span>
                    </button>
                ))}
            </div>
            <div className="mt-2">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClose}>Cancel</button>
            </div>
        </PromptPanel>
    );
}

export default InitiativePicker;
