const sumOf = (items, read) => items.reduce((total, item) => total + read(item), 0);

function totalsBy(items, keyOf, damageOf) {
    const totals = {};
    items.forEach(item => { totals[keyOf(item)] = (totals[keyOf(item)] ?? 0) + damageOf(item); });
    return Object.entries(totals)
        .map(([name, damage]) => ({ name, damage }))
        .sort((a, b) => b.damage - a.damage);
}

export function summarizeFight(rounds) {
    const actions = rounds.flat();
    const effects = actions.flatMap(a => a.effects);
    const dealtBy = (side) => sumOf(actions.filter(a => a.actor.side === side), a => a.damage);

    return {
        rounds: rounds.length,
        actions: actions.length,
        totalDamage: sumOf(actions, a => a.damage),
        heroDamage: dealtBy("hero"),
        foeDamage: dealtBy("foe"),
        kills: actions.filter(a => a.killed).length,
        addedByConditions: sumOf(effects, e => e.damage),
        ifOffGuard: sumOf(actions, a => a.ifOffGuard),
        preventedByResistance: sumOf(actions, a => a.resisted),
        preventedByDebuffs: sumOf(effects, e => Math.max(0, -e.damage)),
        byCondition: totalsBy(effects, e => e.condition, e => e.damage),
        byActor: totalsBy(actions, a => a.actor.name, a => a.damage),
    };
}
