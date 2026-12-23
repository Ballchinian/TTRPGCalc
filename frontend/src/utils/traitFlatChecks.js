const checksBySlug = (effectDefs, field) => Object.fromEntries(
    (effectDefs ?? []).filter(def => def[field]).map(def => [def.name.toLowerCase(), def[field]]),
);

//PF2e: casting a spell is a manipulate action, and every weapon Strike has the attack trait
const IMPLIED_TRAITS = { spell: ["manipulate", "spell"], weapon: ["attack"] };

export const flatCheckDC = ({ dc = 0, perValue = 0 }, value) => dc + perValue * (value ?? 0);

export function getGatingFlatChecks(actor, selectedType, actionTraitNames, effectDefs) {
    const checks = checksBySlug(effectDefs, "traitFlatCheck");
    const traits = [...(actionTraitNames ?? []), ...(IMPLIED_TRAITS[selectedType] ?? [])];
    return (actor?.effects ?? [])
        .filter(({ slug }) => checks[slug] && traits.includes(checks[slug].trait))
        .map(({ slug, value }) => ({ source: slug, dc: flatCheckDC(checks[slug], value), trait: checks[slug].trait }));
}

//PF2e: when several apply at once, only the hardest is rolled
function hardestCheck(target, checks, attackerId) {
    return (target.effects ?? [])
        .filter(({ slug, against }) => checks[slug] && (!against || against.includes(attackerId)))
        .map(({ slug, value }) => ({ source: slug, dc: flatCheckDC(checks[slug], value) }))
        .reduce((hardest, check) => (!hardest || check.dc > hardest.dc ? check : hardest), null);
}

export function getTargetFlatChecks(targets, effectDefs, attackerId = null) {
    const checks = checksBySlug(effectDefs, "targetFlatCheck");
    return (targets ?? []).flatMap(({ id, side, name, effects }) => {
        const hardest = hardestCheck({ effects }, checks, attackerId);
        return hardest ? [{ id, side, name, ...hardest }] : [];
    });
}
