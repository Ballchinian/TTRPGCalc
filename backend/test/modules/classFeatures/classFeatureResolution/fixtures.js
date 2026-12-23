export const actor = (overrides = {}) => ({
    id: "a1",
    name: "Valeros",
    side: "hero",
    mapAttacks: 0,
    effects: [],
    classOption: null,
    stats: { attributes: { str: 4, strHit: 14, dexHit: 12 }, currentHealth: 40, maxHealth: 40 },
    ...overrides,
});

export const targetChar = (effects = [], overrides = {}) => ({ id: "t1", name: "Goblin", side: "foe", effects, ...overrides });

export const rapier = (overrides = {}) => ({
    name: "Rapier",
    category: "weapon",
    group: "sword",
    traits: [{ name: "attack" }, { name: "finesse" }],
    outcomes: {
        criticalSuccess: { effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 0 }, multiplier: 2 }] },
        success: { effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 0 }, multiplier: 1 }] },
        failure: { effects: [] },
        criticalFailure: { effects: [] },
    },
    ...overrides,
});

export const greatsword = () => rapier({ name: "Greatsword", traits: [{ name: "attack" }] });
export const longbow = () => rapier({ name: "Longbow", group: "bow", traits: [{ name: "attack" }, { name: "ranged" }] });
export const ridersOn = (module, key) => (module.outcomes[key]?.effects ?? []).filter(e => e._classRider);
export const riderFrom = (module, key, source) => ridersOn(module, key).find(e => e._augment?.source === source);

export const swashbuckler = (overrides = {}) => actor({
    effects: [{ slug: "panache", value: 1, duration: { type: "manual" } }],
    classOption: { feature: "swashbuckler", style: "gymnast", config: { preciseStrike: 2, finisherDice: { numRolled: 2, diceRolled: 6 } } },
    ...overrides,
});
