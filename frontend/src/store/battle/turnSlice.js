/*
    The turn rules are the engine's own, imported from the server's copy so the store and the worth
    comparison cannot disagree about when a condition steps down. Vite bundles the import across the two
    build roots.
*/
import {
    endTurn as engineEndTurn, endRound as engineEndRound, takeObviousAction as engineTakeObviousAction,
} from "../../../../backend/modules/encounter/turn.js";
import { canAfford, refillPool, spendResource } from "../../utils/resources";
import { combatantsOf, partiesFrom } from "./combatants";

export const createTurnSlice = (set, get) => ({
    /*
        Only "Next turn" ends a turn, so without an initiative order endRound does this work instead.
        Switching the active actor by hand does not end a turn: that is a card click, and a
        click should not be able to deal damage.
    */
    endTurn: (id) => set(state => {
        const { combatants, flatChecks } = engineEndTurn({
            combatants: combatantsOf(state.parties),
            round: state.round,
            actorId: id,
            settings: state.settings,
        });
        return {
            parties: partiesFrom(combatants, state.parties.heroes.length),
            persistCheckResults: flatChecks,
        };
    }),

    /*
        Round-level bookkeeping: actions come back, the attack penalty and the once-per-turn
        riders reset, and the durations counted in rounds tick. The end-of-turn work belongs
        to endTurn, and only lands here for a creature the initiative order never reached
        (no order rolled, or a turn skipped by clicking straight past it).
    */
    endRound: () => set(state => {
        const { combatants, round, flatChecks } = engineEndRound({
            combatants: combatantsOf(state.parties),
            round: state.round,
            settings: state.settings,
        });
        return {
            round,
            log: {},
            error: "",
            pendingAction: null,
            parties: partiesFrom(combatants, state.parties.heroes.length),
            persistCheckResults: flatChecks,
        };
    }),

    resetRound: () => set({ round: 1 }),

    clearPersistChecks: () => set({ persistCheckResults: [] }),

    canSpendActions: (ref, cost) => {
        const char = get().getCharByRef(ref);
        if (!char) return false;
        return char.actionsRemaining.filter(Boolean).length >= cost;
    },

    spendActions: ({ side, id }, cost) => {
        get().updateCharacterInList(side, id, c => {
            const next = [...c.actionsRemaining];
            for (let i = 0; i < cost; i++) {
                const idx = next.lastIndexOf(true);
                if (idx !== -1) next[idx] = false;
            }
            return { ...c, actionsRemaining: next };
        });
        //Advances the initiative once a turn is out of actions, but never past the last combatant:
        //ending the round ticks durations, which must not happen in the middle of resolving an action
        const { initiative } = get();
        const cur = initiative.order[initiative.turnIndex];
        if (cur && cur.side === side && cur.id === id && initiative.turnIndex + 1 < initiative.order.length) {
            const char = get().getCharByRef({ side, id });
            if (char && char.actionsRemaining.filter(Boolean).length === 0) {
                get().endTurn(id);
                get().setCurrentTurn(initiative.turnIndex + 1);
            }
        }
    },

    /*
        Conditions bought on the promise of doing nothing obvious. Create a Diversion's
        hidden lasts "until you do anything other than Step, Hide or Sneak", and none of
        those three is an action this app resolves, so anything it does resolve ends them.
        Takes the instance ids the actor held before the action rather than reading the flag
        fresh, so the action that applies one is not also the action that ends it.
    */
    takeObviousAction: ({ side, id }, instanceIds) => {
        if (!instanceIds?.length) return;
        const { combatants } = engineTakeObviousAction({
            combatants: combatantsOf(get().parties), actorId: id, instanceIds,
        });
        const updated = combatants.find(c => c.id === id);
        //Through updateCharacterInList rather than parties directly, so a selected target stays in step
        if (updated) get().updateCharacterInList(side, id, () => updated);
    },

    //True when the actor can pay for the cast, which an untracked pool always is
    canAffordCast: (ref, cost) => {
        const char = get().getCharByRef(ref);
        return !cost || !char || canAfford(char.resources, cost);
    },

    spendCast: (ref, cost) => {
        if (!ref || !cost) return;
        get().updateCharacterInList(ref.side, ref.id, c => ({ ...c, resources: spendResource(c.resources, cost) }));
    },

    //Back to a full night's rest, for rerunning the same fight without rebuilding the character
    refillResources: (side, id) => get().updateCharacterInList(side, id, c => ({ ...c, resources: refillPool(c.resources) })),
});
