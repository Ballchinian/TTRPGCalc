//Computes the trait-gated flat checks a condition forces on the actor's action (e.g. grabbed forces a
//DC 5 flat check on manipulate actions, or the action is lost). The interaction is declared on the
//condition module (traitFlatCheck, surfaced via globalEffects) and matched against the action's traits.
//Spells are treated as manipulate actions (casting is manipulate) in addition to any explicit traits.

/*
    Two traits are implied rather than listed on the action: "spell" for anything cast, so stupefied
    can disrupt it, and "attack" for weapons, whose attack trait is required and so never worth
    storing. Without these a dazzled fighter would swing with no flat check at all.
*/
function traitsForAction(selectedType, actionTraitNames) {
    const traits = new Set(actionTraitNames ?? []);
    if (selectedType === "spell") { traits.add("manipulate"); traits.add("spell"); }
    if (selectedType === "weapon") traits.add("attack");
    return traits;
}

//DC of a condition's flat check. perValue scales it with the condition level (stupefied is 5 + value).
export function flatCheckDC(traitFlatCheck, value) {
    const base = traitFlatCheck.dc ?? 0;
    return base + (traitFlatCheck.perValue ?? 0) * (value ?? 0);
}

export function getGatingFlatChecks(actor, selectedType, actionTraitNames, effectDefs) {
    if (!actor?.effects?.length) return [];
    const defBySlug = {};
    (effectDefs ?? []).forEach(e => { if (e.traitFlatCheck) defBySlug[e.name.toLowerCase()] = e.traitFlatCheck; });

    const traits = traitsForAction(selectedType, actionTraitNames);

    const checks = [];
    actor.effects.forEach(e => {
        const fc = defBySlug[e.slug];
        if (fc && traits.has(fc.trait)) checks.push({ source: e.slug, dc: flatCheckDC(fc, e.value), trait: fc.trait });
    });
    return checks;
}
