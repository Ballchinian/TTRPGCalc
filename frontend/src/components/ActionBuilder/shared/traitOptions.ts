import { TRAIT_CATALOG, WEAPON_TRAITS } from "../../../data/traitCatalog";
import { capitalise } from "../../../utils/capitalise";
import parseDmgDie from "../../../utils/parseDmgDie";
import type { TraitField } from "../../../../../backend/modules/actions/traitModules/traitModules.ts";
import type { Trait } from "../../../../../backend/types/action.ts";
import type { TraitDef } from "../../../store/gameDataStore";
import type { FormErrors } from "./useActionBuilder";
import type { ItemCategory } from "./useSavedActions";

export interface TraitOption {
    name: string;
    label: string;
    fields: TraitField[];
}

export type TraitValues = Partial<Record<string, string | number>>;

export function traitOptions(traitDefs: Record<string, TraitDef>, context: ItemCategory): TraitOption[] {
    const known = Object.entries(traitDefs ?? {}).map(([name, { label, render }]) => ({
        name, label: label ?? capitalise(name), fields: render?.fields ?? [],
    }));
    const markers = TRAIT_CATALOG
        .filter(name => !known.some(k => k.name === name))
        .map(name => ({ name, label: capitalise(name), fields: [] }));
    const isLate = ({ name }: TraitOption) => Number(WEAPON_TRAITS.has(name) !== (context === "weapon"));
    return [...known, ...markers].sort((a, b) => isLate(a) - isLate(b) || a.label.localeCompare(b.label));
}

export function fieldProblems(fields: Pick<TraitField, "key" | "validateAs">[], values: TraitValues) {
    const problems: FormErrors = {};
    for (const { key, validateAs } of fields) {
        const value = values[key];
        if (value == null || value === "") problems[key] = "Required";
        else if (validateAs === "dmgDie") problems[key] = parseDmgDie(String(value)).errors?.dmgDieNumbers;
    }
    return problems;
}

export function customTraitProblem(name: string, existing: Trait[]) {
    if (!name) return "Enter a trait name";
    return existing.some(t => t.name === name) ? "That trait is already added" : null;
}
