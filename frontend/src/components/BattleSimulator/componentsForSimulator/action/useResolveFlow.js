import { useState } from "react";
import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";
import { logNote } from "../../../../utils/logNote";
import { getGatingFlatChecks, getTargetFlatChecks } from "../../../../utils/traitFlatChecks";
import { attackChoices } from "./attackChoices";
import { useTurnResolver } from "./useTurnResolver";

function loseAction({ actor, name }, message) {
    logNote(`${actor?.name ?? "Actor"} -> ${name}`, message);
    useBattleStore.getState().setError(message);
}

export function useResolveFlow(selected, castRank) {
    const { actor, weapon, type, traits, targetType } = selected;
    const { resolving, resolve } = useTurnResolver(castRank);
    const [question, setQuestion] = useState(null);
    const targets = useBattleStore(state => state.target.selectedTargetCharacters) ?? [];
    const getCharByRef = useBattleStore(state => state.getCharByRef);
    const globalEffects = useGameDataStore(state => state.globalEffects);
    const cancel = () => setQuestion(null);

    const finish = (choices) => { cancel(); resolve(choices); };
    const askOptions = () => {
        const choices = attackChoices(weapon, actor);
        if (choices) setQuestion({ kind: "options", choices });
        else finish();
    };
    const askVisibility = () => {
        const checks = getTargetFlatChecks(targets.map(t => getCharByRef(t) ?? t), globalEffects, actor?.id);
        if (checks.length > 0) setQuestion({ kind: "visibility", checks });
        else askOptions();
    };
    const start = () => {
        if (["single", "aoe"].includes(targetType) && targets.length === 0) {
            useBattleStore.getState().setError("Please select targets for this action.");
            return;
        }
        const checks = getGatingFlatChecks(actor, type, traits, globalEffects);
        if (checks.length > 0) setQuestion({ kind: "gate", checks });
        else askVisibility();
    };

    const failGate = () => {
        cancel();
        const dc = Math.max(...question.checks.map(c => c.dc));
        loseAction(selected, `Action lost - failed the DC ${dc} flat check from ${question.checks.map(c => c.source).join(", ")}.`);
    };
    const passVisibility = (missedIds) => {
        cancel();
        if (missedIds.length === targets.length) {
            loseAction(selected, "Action lost - every target was missed by the concealment flat check.");
            return;
        }
        if (missedIds.length > 0) useBattleStore.getState().dropTargets(missedIds);
        askOptions();
    };

    return { resolving, question, cancel, start, finish, passGate: askVisibility, failGate, passVisibility };
}
