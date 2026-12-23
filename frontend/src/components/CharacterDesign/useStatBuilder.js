import { useEffect, useRef } from "react";
import { buildStats, statValue, withBuilt, withStat } from "./builtStats";

export function useStatBuilder(form, change) {
    const { level, characterStats, derivedStats } = form;
    const typedValues = useRef({});
    const built = buildStats(form);
    const isStale = level !== "" && withBuilt(characterStats, built, derivedStats) !== characterStats;

    useEffect(() => {
        if (isStale) change(f => ({ characterStats: withBuilt(f.characterStats, built, f.derivedStats) }));
    });

    const setStat = (stat, value) => change(f => ({ characterStats: withStat(f.characterStats, stat, value) }));

    const setManual = (stat, manual) => {
        if (!manual) typedValues.current[stat] = statValue(characterStats, stat);
        else if (typedValues.current[stat] !== undefined) setStat(stat, typedValues.current[stat]);
        change(f => {
            const others = f.derivedStats.filter(s => s !== stat);
            return { derivedStats: manual ? others : [...others, stat] };
        });
    };

    return {
        built, setStat, setManual,
        setRank: (key, rank) => change(f => ({ proficiencies: { ...f.proficiencies, [key]: rank } })),
    };
}
