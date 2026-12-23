import { TRAIT_CATALOG, WEAPON_TRAITS } from "../../../data/traitCatalog";
import { capitalise } from "../../../utils/capitalise";
import parseDmgDie from "../../../utils/parseDmgDie";

export function traitOptions(traitDefs, context) {
    const known = Object.entries(traitDefs ?? {}).map(([name, { label, render }]) => ({
        name, label: label ?? capitalise(name), fields: render?.fields ?? [],
    }));
    const markers = TRAIT_CATALOG
        .filter(name => !known.some(k => k.name === name))
        .map(name => ({ name, label: capitalise(name), fields: [] }));
    const isLate = ({ name }) => WEAPON_TRAITS.has(name) !== (context === "weapon");
    return [...known, ...markers].sort((a, b) => isLate(a) - isLate(b) || a.label.localeCompare(b.label));
}

export function fieldProblems(fields, values) {
    const problems = {};
    for (const { key, validateAs } of fields) {
        const value = values[key];
        if (value == null || value === "") problems[key] = "Required";
        else if (validateAs === "dmgDie" && parseDmgDie(value).errors) problems[key] = parseDmgDie(value).errors.dmgDieNumbers;
    }
    return problems;
}

export function customTraitProblem(name, existing) {
    if (!name) return "Enter a trait name";
    return existing.some(t => t.name === name) ? "That trait is already added" : null;
}
