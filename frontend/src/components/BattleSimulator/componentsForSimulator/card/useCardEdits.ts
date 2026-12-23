import { OFF_GUARD } from "../../../../data/effectNames";
import { useBattleStore } from "../../../../store/battleStore";
import { setManualOffGuard } from "./offGuard";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";
import type { ChangeCombatant } from "../../../../store/battle/battleState";

const isOffGuard = (c: Combatant) => (c.effects || []).some(e => e.slug === OFF_GUARD);

function togglePip(c: Combatant, index: number): Combatant {
    const actions = [...(c.actionsRemaining || [true, true, true])];
    const moved = actions[index] ? actions.lastIndexOf(true) : actions.indexOf(false);
    if (moved !== -1) actions[moved] = !actions[moved];
    return { ...c, actionsRemaining: actions };
}

export function useCardEdits({ side, id, offGuardSources }: Combatant) {
    const { updateCharacterInList, refillResources, deleteCharacterFromList, setError } = useBattleStore.getState();
    const round = () => useBattleStore.getState().round ?? 1;
    const update = (change: ChangeCombatant) => updateCharacterInList(side, id, change);

    return {
        setHealth: (typed: string) => {
            const health = parseInt(typed, 10);
            if (Number.isNaN(health)) return;
            update(c => ({
                ...c, stats: { ...c.stats, currentHealth: Math.min(c.stats?.maxHealth ?? 0, Math.max(0, health)) },
            }));
        },
        toggleOffGuard: () => update(c => setManualOffGuard(c, isOffGuard(c) ? "remove" : "add", round())),
        clearOffGuard: () => {
            const grantedBy = (offGuardSources || []).filter(src => src !== "manual" && src !== OFF_GUARD);
            if (grantedBy.length > 0) {
                setError(`Off-guard is coming from ${grantedBy.join(", ")} - remove that to clear it (or use the box below).`);
                return;
            }
            update(c => setManualOffGuard(c, "remove", round()));
        },
        toggleAction: (index: number) => update(c => togglePip(c, index)),
        refill: () => refillResources(side, id),
        remove: () => deleteCharacterFromList(side, id),
    };
}
