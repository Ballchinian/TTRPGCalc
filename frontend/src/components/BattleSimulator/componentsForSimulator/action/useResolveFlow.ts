import { useState } from "react";
import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";
import { logNote } from "../../../../utils/logNote";
import { getGatingFlatChecks, getTargetFlatChecks } from "../../../../utils/traitFlatChecks";
import { attackChoices } from "./attackChoices";
import { useTurnResolver } from "./useTurnResolver";
import type { FlatCheck, TargetFlatCheck } from "../../../../utils/traitFlatChecks";
import type { AttackAnswers, AttackChoices } from "./attackChoices";
import type { SelectedAction } from "./useSelectedAction";

type Question =
    | { kind: "gate"; checks: FlatCheck[] }
    | { kind: "visibility"; checks: TargetFlatCheck[] }
    | { kind: "options"; choices: AttackChoices };

export type ResolveFlow = ReturnType<typeof useResolveFlow>;

function loseAction({ actor, name }: SelectedAction, message: string) {
    logNote(`${actor?.name ?? "Actor"} -> ${name}`, message);
    useBattleStore.getState().setError(message);
}

export function useResolveFlow(selected: SelectedAction, castRank: number | null) {
    const { actor, weapon, type, traits, targetType } = selected;
    const { resolving, resolve } = useTurnResolver(castRank);
    const [question, setQuestion] = useState<Question | null>(null);
    const targets = useBattleStore(state => state.target.selectedTargetCharacters) ?? [];
    const getCharByRef = useBattleStore(state => state.getCharByRef);
    const globalEffects = useGameDataStore(state => state.globalEffects);
    const cancel = () => setQuestion(null);

    const finish = (choices?: AttackAnswers) => { cancel(); resolve(choices); };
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
        if ((targetType === "single" || targetType === "aoe") && targets.length === 0) {
            useBattleStore.getState().setError("Please select targets for this action.");
            return;
        }
        const checks = getGatingFlatChecks(actor, type, traits, globalEffects);
        if (checks.length > 0) setQuestion({ kind: "gate", checks });
        else askVisibility();
    };

    const failGate = (checks: FlatCheck[]) => {
        cancel();
        const dc = Math.max(...checks.map(c => c.dc));
        loseAction(selected, `Action lost - failed the DC ${dc} flat check from ${checks.map(c => c.source).join(", ")}.`);
    };
    const passVisibility = (missedIds: string[]) => {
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
