import { DERIVED_STATS } from "../../utils/proficiency";
import { UNTRAINED_STATS } from "./builtStats";
import { DEFAULT_CHARACTER_STATS, classOptionFields, loadBuilder, mergeStats } from "./characterForm";

const BLANK = {
    characterName: "",
    level: 1,
    imgUrl: "",
    characterStats: DEFAULT_CHARACTER_STATS,
    resistances: [],
    weaknesses: [],
    immunities: [],
    classFeature: "",
    classStyle: "",
    classConfig: {},
    resources: { focusPoints: 0, spellSlots: [] },
};

function formFromImport({ characterName, level, flatStats, builder, resistances, weaknesses, immunities, resources, classOption }) {
    return {
        ...BLANK,
        characterName: characterName ?? "",
        level: level ?? 1,
        characterStats: mergeStats(UNTRAINED_STATS, flatStats ?? {}),
        resistances: resistances ?? [],
        weaknesses: weaknesses ?? [],
        immunities: immunities ?? [],
        resources: resources ?? BLANK.resources,
        ...classOptionFields(classOption),
        ...loadBuilder(builder),
    };
}

export function startingForm({ isNew, imported }) {
    if (isNew && imported) return formFromImport(imported);
    return { ...BLANK, ...loadBuilder(), derivedStats: isNew ? Object.keys(DERIVED_STATS) : [] };
}
