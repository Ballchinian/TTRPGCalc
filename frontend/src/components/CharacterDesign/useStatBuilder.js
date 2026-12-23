import { useEffect, useRef, useState } from "react";
import { ABILITIES, DERIVED_STATS, defaultArmour, deriveStats, emptyProficiencies } from "../../utils/proficiency";

/*
    The builder. proficiencies and the two armour numbers are what it is told; derivedStats is
    which stats it owns, so a sheet that predates it (an empty list) keeps every number exactly
    as it was typed. A new sheet starts with the builder owning everything, since there is
    nothing to preserve and typing six modifiers beats typing twenty-five totals.
*/
export function useStatBuilder({ isNew, level, characterStats, setCharacterStats }) {
    const [proficiencies, setProficiencies] = useState(emptyProficiencies);
    const [dcAbility, setDcAbility] = useState("cha");
    const [armour, setArmour] = useState(defaultArmour);
    const [derivedStats, setDerivedStats] = useState(() => (isNew ? Object.keys(DERIVED_STATS) : []));

    const setRank = (key, rank) => setProficiencies(prev => ({ ...prev, [key]: rank }));
    const setStat = (stat, value) => setCharacterStats(prev => (stat in prev.skills
        ? { ...prev, skills: { ...prev.skills, [stat]: value } }
        : { ...prev, [stat]: value }));

    const applyBuilder = (build) => {
        setProficiencies(build.proficiencies);
        setDcAbility(build.dcAbility);
        setArmour(build.armour);
        setDerivedStats(build.derivedStats);
    };

    /*
        Moving a stat between built and typed. Handing one to the builder puts its typed value aside
        first and takes it back out when the stat is pinned again, so a sheet that was filled in by
        hand survives a curious click on the toggle: the alternative is that the build overwrites
        the number and pinning it again only pins whatever the build just said.
    */
    const pinnedValuesRef = useRef({});
    const setManual = (stat, manual) => {
        if (manual) {
            const kept = pinnedValuesRef.current[stat];
            if (kept !== undefined) setStat(stat, kept);
        } else {
            pinnedValuesRef.current[stat] = characterStats.skills[stat] ?? characterStats[stat];
        }
        setDerivedStats(prev => (
            manual ? prev.filter(s => s !== stat) : (prev.includes(stat) ? prev : [...prev, stat])
        ));
    };

    const abilities = Object.fromEntries(ABILITIES.map(a => [a, Number(characterStats[a]) || 0]));
    const built = deriveStats({ level: Number(level) || 0, abilities, proficiencies, dcAbility, armour });

    /*
        The build's numbers, laid over the stats it owns. They go into the same fields a typed stat
        uses, so the payload, the validation and the engine never have to know which is which.
        Keyed on a serialised copy of what the build is made of rather than on the stats themselves:
        the effect writes stats, and returning `prev` untouched when nothing moved is what keeps
        that from looping and what keeps an unedited sheet out of the auto-save.
    */
    const buildInputs = JSON.stringify({ level, abilities, proficiencies, dcAbility, armour, derivedStats });
    useEffect(() => {
        //A half-typed level would rebuild everything as though the character were level 0
        if (level === "" || derivedStats.length === 0) return;
        setCharacterStats(prev => {
            let changed = false;
            const next = { ...prev, skills: { ...prev.skills } };
            derivedStats.forEach(name => {
                const value = built[name];
                if (!Number.isFinite(value)) return;
                const target = name in next.skills ? next.skills : next;
                if (target[name] !== value) { target[name] = value; changed = true; }
            });
            return changed ? next : prev;
        });
    }, [buildInputs]); // eslint-disable-line react-hooks/exhaustive-deps

    return {
        proficiencies, setRank, dcAbility, setDcAbility, armour, setArmour, derivedStats,
        built, setStat, setManual, applyBuilder,
    };
}
