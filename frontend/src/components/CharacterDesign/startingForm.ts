import { DERIVED_STAT_NAMES } from "../../utils/proficiency";
import { UNTRAINED_STATS } from "./builtStats";
import { DEFAULT_CHARACTER_STATS, classOptionFields, loadBuilder, mergeStats, type BuilderFields, type CharacterForm } from "./characterForm";
import type { ImportedCharacter } from "../../utils/importedCharacter";

const BLANK: Omit<CharacterForm, keyof BuilderFields> = {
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

function formFromImport({
    characterName, level, flatStats, builder, resistances, weaknesses, immunities, classOption,
}: ImportedCharacter): CharacterForm {
    return {
        ...BLANK,
        characterName: characterName ?? "",
        level: level ?? 1,
        characterStats: mergeStats(UNTRAINED_STATS, flatStats ?? {}),
        resistances: resistances ?? [],
        weaknesses: weaknesses ?? [],
        immunities: immunities ?? [],
        ...classOptionFields(classOption),
        ...loadBuilder(builder),
    };
}

export function startingForm({ isNew, imported }: { isNew: boolean; imported?: ImportedCharacter }): CharacterForm {
    if (isNew && imported) return formFromImport(imported);
    return { ...BLANK, ...loadBuilder(), derivedStats: isNew ? DERIVED_STAT_NAMES : [] };
}
