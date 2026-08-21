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

/*
    Flat checks the targets force on whoever is shooting at them: concealed is DC 5, hidden and
    undetected DC 11. Unlike the gating checks above this is per target, and a failure costs that
    target rather than the whole action, so each one is rolled and reported separately.

    A visibility condition can name who it hides the creature from (`against`), in which case only
    those creatures roll for it. Naming nobody hides it from everyone, which is what ticking the
    condition on its own means.
*/
export function getTargetFlatChecks(targets, effectDefs, attackerId = null) {
    const defBySlug = {};
    (effectDefs ?? []).forEach(e => { if (e.targetFlatCheck) defBySlug[e.name.toLowerCase()] = e.targetFlatCheck; });
    if (Object.keys(defBySlug).length === 0) return [];

    return (targets ?? []).flatMap(t => {
        //Several can apply at once (concealed in fog and hidden in it); only the hardest is rolled
        const worst = (t.effects ?? []).reduce((best, e) => {
            const fc = defBySlug[e.slug];
            if (!fc) return best;
            if (e.against && !e.against.includes(attackerId)) return best;
            const dc = flatCheckDC(fc, e.value);
            return !best || dc > best.dc ? { source: e.slug, dc } : best;
        }, null);
        return worst ? [{ id: t.id, side: t.side, name: t.name, source: worst.source, dc: worst.dc }] : [];
    });
}
