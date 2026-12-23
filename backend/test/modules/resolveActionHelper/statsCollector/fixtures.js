import likelihoodTable from "../../../../utility/likelihoodTable.ts";
import { MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE } from "../../../../data/outcomeDefs.ts";

/*
    The attribution layer: given a resolved action, how much of what happened is owed to the
    conditions in play. It answers by re-running the roll with the condition's contribution taken
    back out and reading the difference, so the tests below always state both the actual figure and
    the counterfactual it is measured against.

    Fixtures use a 6d6 damage effect (average 21) and an attack at +14, so the arithmetic in each
    assertion can be followed by hand.
*/

export const DAMAGE_6D6 = { type: "damage", damageType: "fire", number: { numRolled: 6, diceRolled: 6, modifier: 0 } };

export const chanceFor = (dc, mod, isSave = false) =>
    likelihoodTable(dc, mod, isSave ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE).chanceOfOutcome;

//A resolved roll against a target, as formatAction and resolveActionHelper leave it
export const rollEntry = (overrides = {}) => {
    const base = {
        id: "t1",
        name: "Goblin",
        actionType: "roll",
        actionName: "Fireball",
        activeActorName: "Ezren",
        reverseOutcome: false,
        targetDC: { name: "ac", value: 22, breakdown: [] },
        rollModifier: { name: "strHit", value: 14, breakdown: [] },
        effects: [DAMAGE_6D6],
    };
    const entry = { ...base, ...overrides };
    /*
        An attack deals its damage on the two degrees it lands on; a save deals it on all four, at the
        tier multiplier. The counterfactuals read the 1x degree off this table - success for an attack,
        failure for a save - so a save entry built with an attack's table has no dice to price.
    */
    if (!entry.outcomeEffects) {
        entry.outcomeEffects = entry.reverseOutcome
            ? {
                criticalSuccess: { effects: [DAMAGE_6D6] },
                success: { effects: [DAMAGE_6D6] },
                failure: { effects: [DAMAGE_6D6] },
                criticalFailure: { effects: [DAMAGE_6D6] },
            }
            : {
                criticalSuccess: { effects: [DAMAGE_6D6] },
                success: { effects: [DAMAGE_6D6] },
                failure: { effects: [] },
                criticalFailure: { effects: [] },
            };
    }
    //Default the odds to whatever the entry's own DC and modifier imply
    if (!entry.chanceOfOutcome) {
        entry.chanceOfOutcome = chanceFor(entry.targetDC.value, entry.rollModifier.value, entry.reverseOutcome);
    }
    return entry;
};

export const conditionSource = (overrides = {}) => ({
    instanceId: "frightened-abc",
    appliedBy: { id: "a1", name: "Ezren", side: "hero" },
    appliedRound: 2,
    appliedByAction: "Fear",
    ...overrides,
});

export const targetChar = (effects = [], overrides = {}) => ({
    id: "t1",
    name: "Goblin",
    side: "foe",
    effects,
    resistances: [],
    weaknesses: [],
    immunities: [],
    stats: { currentHealth: 60, maxHealth: 60 },
    ...overrides,
});

export const actorChar = (effects = []) => ({ id: "a1", name: "Ezren", side: "hero", effects });

//A frightened 2 sitting on the target, with the AC penalty it caused already folded into the DC
export const frightenedOnTarget = () => ({
    entry: rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
    }),
    chars: [targetChar([{ slug: "frightened", value: 2, duration: { type: "decrement" }, source: conditionSource() }])],
});
