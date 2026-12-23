import { useEffect, useRef } from "react";
import { buildStats, statValue, withBuilt, withStat } from "./builtStats";
import type { CharacterForm, SheetStatName, TypedNumber } from "./characterForm";
import type { DerivedStatName, ProficiencyKey, ProficiencyRank } from "../../utils/proficiency";

export type ChangeForm = (patch: Partial<CharacterForm> | ((form: CharacterForm) => Partial<CharacterForm>)) => void;

export function useStatBuilder(form: CharacterForm, change: ChangeForm) {
    const { level, characterStats, derivedStats } = form;
    const typedValues = useRef<Partial<Record<DerivedStatName, TypedNumber>>>({});
    const built = buildStats(form);
    const isStale = level !== "" && withBuilt(characterStats, built, derivedStats) !== characterStats;

    useEffect(() => {
        if (isStale) change(f => ({ characterStats: withBuilt(f.characterStats, built, f.derivedStats) }));
    });

    const setStat = (stat: SheetStatName, value: TypedNumber) => change(f => ({ characterStats: withStat(f.characterStats, stat, value) }));

    const setManual = (stat: DerivedStatName, manual: boolean) => {
        const typed = typedValues.current[stat];
        if (!manual) typedValues.current[stat] = statValue(characterStats, stat);
        else if (typed !== undefined) setStat(stat, typed);
        change(f => {
            const others = f.derivedStats.filter(s => s !== stat);
            return { derivedStats: manual ? others : [...others, stat] };
        });
    };

    return {
        built, setStat, setManual,
        setRank: (key: ProficiencyKey, rank: ProficiencyRank) => change(f => ({ proficiencies: { ...f.proficiencies, [key]: rank } })),
    };
}
