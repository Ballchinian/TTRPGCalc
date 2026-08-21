import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { useBattleStore } from "./battleStore";
import { useGameDataStore } from "./gameDataStore";

/*
    Ending a round is where durations tick, conditions fall off, and the actions lost to slowed and
    stunned are worked out. A fight's totals are only as trustworthy as this, because a condition
    that ticks wrong is a condition credited with the wrong number of rounds of damage.

    None of these roll initiative, so every creature here is one the turn order never reached and the
    round end sweeps up its end-of-turn work too (see endTurn.test.js for the other path).
*/

const character = (overrides = {}) => ({
    id: "c1",
    sourceID: "src-1",
    name: "Goblin",
    side: "foe",
    level: 3,
    effects: [],
    offGuardSources: [],
    mapAttacks: 0,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    resistances: [],
    weaknesses: [],
    immunities: [],
    ...overrides,
});

const settings = (overrides = {}) => ({
    diceMode: "avg",
    autoActions: true,
    autoMAP: true,
    autoDecrementConditions: true,
    ignoreHP: false,
    capOverkill: false,
    ...overrides,
});

//Puts one foe into a fresh battle, ends the round, and hands back what became of them
const endRoundWith = (char, settingOverrides = {}) => {
    useBattleStore.setState({
        parties: { heroes: [], foes: [char] },
        settings: settings(settingOverrides),
        round: 1,
        target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
        log: {},
        persistCheckResults: [],
    });
    useBattleStore.getState().endRound();
    const state = useBattleStore.getState();
    return { char: state.parties.foes[0], state };
};

const effectNames = char => char.effects.map(e => e.slug);
const realRandom = Math.random;

//Fixes the recovery flat check: 20 always recovers, 1 never does
const fixRoll = face => { Math.random = () => (face - 1) / 20 + 0.001; };

beforeEach(() => useBattleStore.setState({ persistCheckResults: [] }));
afterEach(() => { Math.random = realRandom; });

describe("the round counter and per-round resets", () => {
    test("advances the round and clears the log", () => {
        const { state } = endRoundWith(character());
        expect(state.round).toBe(2);
        expect(state.log).toEqual({});
    });

    test("hands everyone their actions back and clears the attack penalty", () => {
        const spent = character({ actionsRemaining: [false, false, false], mapAttacks: 2 });
        const { char } = endRoundWith(spent);
        expect(char.actionsRemaining).toEqual([true, true, true]);
        expect(char.mapAttacks).toBe(0);
    });
});

describe("durations", () => {
    const withEffect = effect => endRoundWith(character({ effects: [effect] })).char;

    test("a decrementing condition drops by one and survives while it has value left", () => {
        const char = withEffect({ slug: "frightened", value: 3, duration: { type: "decrement" } });
        expect(char.effects[0].value).toBe(2);
    });

    test("a decrementing condition at one falls off", () => {
        const char = withEffect({ slug: "frightened", value: 1, duration: { type: "decrement" } });
        expect(effectNames(char)).toEqual([]);
    });

    test("a counted duration loses a round and falls off when it runs out", () => {
        const twoLeft = withEffect({ slug: "slowed", value: 1, duration: { type: "rounds", remaining: 2 } });
        expect(twoLeft.effects[0].duration.remaining).toBe(1);
        const lastRound = withEffect({ slug: "slowed", value: 1, duration: { type: "rounds", remaining: 1 } });
        expect(effectNames(lastRound)).toEqual([]);
    });

    test("an end-of-round condition is always gone by the next round", () => {
        expect(effectNames(withEffect({ slug: "frightened", value: 4, duration: { type: "endOfRound" } }))).toEqual([]);
    });

    test("a condition tied to the current turn does not survive the round either", () => {
        expect(effectNames(withEffect({ slug: "devised", value: 2, duration: { type: "currentTurn" } }))).toEqual([]);
    });

    test("durations that end on someone's turn are left for that turn to handle", () => {
        const next = withEffect({ slug: "fleeing", value: 1, duration: { type: "endOfNextTurn", actorId: "a1", appliedRound: 1 } });
        expect(effectNames(next)).toEqual(["fleeing"]);
        const target = withEffect({ slug: "frightened", value: 2, duration: { type: "startOfTargetTurn", appliedRound: 1 } });
        expect(effectNames(target)).toEqual(["frightened"]);
    });

    test("a manual condition stays until someone removes it", () => {
        expect(effectNames(withEffect({ slug: "prone", value: 1, duration: { type: "manual" } }))).toEqual(["prone"]);
    });

    test("a condition with an unrecognised duration is dropped rather than left forever", () => {
        expect(effectNames(withEffect({ slug: "frightened", value: 2, duration: { type: "someday" } }))).toEqual([]);
    });

    test("nothing ticks at all when automatic tracking is off", () => {
        const char = character({ effects: [{ slug: "frightened", value: 3, duration: { type: "decrement" } }] });
        const { char: after } = endRoundWith(char, { autoDecrementConditions: false });
        expect(after.effects[0].value, "the player is tracking durations by hand").toBe(3);
    });
});

describe("persistent damage", () => {
    const burning = (value, extra = {}) => character({
        effects: [{ slug: "persistent fire", value, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }],
        ...extra,
    });

    test("lands at the end of the round", () => {
        fixRoll(1);
        expect(endRoundWith(burning(5)).char.stats.currentHealth).toBe(35);
    });

    test("is reduced by resistance to its damage type", () => {
        fixRoll(1);
        const resistant = burning(5, { resistances: [{ damageType: "fire", value: 2 }] });
        expect(endRoundWith(resistant).char.stats.currentHealth).toBe(37);
    });

    test("is raised by weakness to its damage type", () => {
        fixRoll(1);
        const weak = burning(5, { weaknesses: [{ damageType: "fire", value: 3 }] });
        expect(endRoundWith(weak).char.stats.currentHealth).toBe(32);
    });

    test("adds weakness before subtracting resistance, clamping only at the end", () => {
        //Matches applyDamageModifiers on the server; subtracting and clamping first would read 4 here
        fixRoll(1);
        const both = burning(3, {
            resistances: [{ damageType: "fire", value: 5 }],
            weaknesses: [{ damageType: "fire", value: 4 }],
        });
        expect(endRoundWith(both).char.stats.currentHealth).toBe(38);
    });

    test("does nothing to an immune target", () => {
        fixRoll(1);
        const immune = burning(5, { immunities: ["fire"] });
        expect(endRoundWith(immune).char.stats.currentHealth).toBe(40);
    });

    test("is absorbed by temporary HP before it reaches health", () => {
        fixRoll(1);
        const shielded = burning(5);
        shielded.stats.tempHP = 3;
        const { char } = endRoundWith(shielded);
        expect(char.stats.tempHP).toBe(0);
        expect(char.stats.currentHealth).toBe(38);
    });

    test("two damage types both land in the same round", () => {
        fixRoll(1);
        const doubleBurn = character({
            effects: [
                { slug: "persistent fire", value: 4, damageType: "fire", duration: { type: "flatCheck", dc: 15 } },
                { slug: "persistent bleed", value: 3, damageType: "bleed", duration: { type: "flatCheck", dc: 15 } },
            ],
        });
        expect(endRoundWith(doubleBurn).char.stats.currentHealth).toBe(33);
    });

    test("health floors at zero", () => {
        fixRoll(1);
        const dying = burning(50);
        dying.stats.currentHealth = 8;
        expect(endRoundWith(dying).char.stats.currentHealth).toBe(0);
    });

    test("none of it happens when automatic tracking is off", () => {
        const { char } = endRoundWith(burning(5), { autoDecrementConditions: false });
        expect(char.stats.currentHealth).toBe(40);
    });
});

describe("the recovery flat check", () => {
    const burning = () => character({
        effects: [{ slug: "persistent fire", value: 5, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }],
    });

    test("a passing check clears the condition, after its damage has landed", () => {
        fixRoll(20);
        const { char } = endRoundWith(burning());
        expect(char.stats.currentHealth, "the damage still happened this round").toBe(35);
        expect(effectNames(char)).toEqual([]);
    });

    test("a failing check leaves it burning", () => {
        fixRoll(1);
        const { char } = endRoundWith(burning());
        expect(effectNames(char)).toEqual(["persistent fire"]);
    });

    test("reports the check so the player can see what happened", () => {
        fixRoll(20);
        const { state } = endRoundWith(burning());
        expect(state.persistCheckResults).toHaveLength(1);
        expect(state.persistCheckResults[0]).toMatchObject({
            charName: "Goblin",
            effectName: "persistent fire",
            amount: 5,
            damageType: "fire",
            dc: 15,
            roll: 20,
            recovered: true,
        });
    });

    test("respects a custom recovery DC", () => {
        //A roll of 12 passes a DC 10 check but not the usual DC 15
        fixRoll(12);
        const easy = character({
            effects: [{ slug: "persistent fire", value: 5, damageType: "fire", duration: { type: "flatCheck", dc: 10 } }],
        });
        expect(effectNames(endRoundWith(easy).char)).toEqual([]);

        fixRoll(12);
        const standard = character({
            effects: [{ slug: "persistent fire", value: 5, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }],
        });
        expect(effectNames(endRoundWith(standard).char)).toEqual(["persistent fire"]);
    });
});

describe("actions lost to slowed and stunned", () => {
    const withCondition = effects => endRoundWith(character({ effects })).char;

    test("slowed costs its value in actions and does not wear off", () => {
        const char = withCondition([{ slug: "slowed", value: 1, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([true, true, false]);
        expect(char.effects.find(e => e.slug === "slowed").value).toBe(1);
    });

    test("stunned costs its value in actions and is spent doing so", () => {
        const char = withCondition([{ slug: "stunned", value: 2, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([true, false, false]);
        expect(effectNames(char), "stunned 2 is fully paid off by losing 2 actions").toEqual([]);
    });

    test("stunned larger than a turn is only partly paid off", () => {
        const char = withCondition([{ slug: "stunned", value: 5, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([false, false, false]);
        expect(char.effects.find(e => e.slug === "stunned").value, "3 of the 5 were paid this round").toBe(2);
    });

    test("slowed and stunned do not stack, the higher value is what is lost", () => {
        //PF2e: lose the higher of the two, then stunned reduces by the actions lost
        const char = withCondition([
            { slug: "slowed", value: 1, duration: { type: "manual" } },
            { slug: "stunned", value: 2, duration: { type: "manual" } },
        ]);
        expect(char.actionsRemaining, "2 lost, not 3").toEqual([true, false, false]);
        expect(effectNames(char), "stunned is spent, slowed remains").toEqual(["slowed"]);
    });

    test("slowed higher than stunned still only reduces stunned by what was lost", () => {
        const char = withCondition([
            { slug: "slowed", value: 3, duration: { type: "manual" } },
            { slug: "stunned", value: 1, duration: { type: "manual" } },
        ]);
        expect(char.actionsRemaining).toEqual([false, false, false]);
        expect(effectNames(char)).toEqual(["slowed"]);
    });

    test("a creature with neither keeps all three actions", () => {
        expect(withCondition([]).actionsRemaining).toEqual([true, true, true]);
    });

    test("quickened hands out a fourth action", () => {
        useGameDataStore.setState({ globalEffects: [{ name: "quickened", extraActions: 1 }] });
        const char = withCondition([{ slug: "quickened", value: 1, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([true, true, true, true]);
    });

    test("quickened is granted before slowed takes an action away", () => {
        //The other order leaves this creature on two actions rather than the three PF2e gives it
        useGameDataStore.setState({ globalEffects: [{ name: "quickened", extraActions: 1 }] });
        const char = withCondition([
            { slug: "quickened", value: 1, duration: { type: "manual" } },
            { slug: "slowed", value: 1, duration: { type: "manual" } },
        ]);
        expect(char.actionsRemaining.filter(Boolean)).toHaveLength(3);
    });

    test("a quickened creature that loses the condition drops back to three", () => {
        useGameDataStore.setState({ globalEffects: [{ name: "quickened", extraActions: 1 }] });
        const char = withCondition([{ slug: "quickened", value: 1, duration: { type: "endOfRound" } }]);
        expect(char.actionsRemaining).toEqual([true, true, true]);
    });
});

describe("sustained conditions", () => {
    test("a sustained condition survives the end of the round like an end-of-next-turn one", () => {
        //It ends on the caster's turn, where they get the chance to push it on, not at the round break
        const char = endRoundWith(character({
            effects: [{ slug: "frightened", value: 2, duration: { type: "sustained", actorId: "a1", appliedRound: 1 } }],
        })).char;
        expect(effectNames(char)).toEqual(["frightened"]);
        expect(char.effects[0].duration.type).toBe("sustained");
    });
});

describe("off-guard sources", () => {
    test("off-guard survives while any condition still grants it", () => {
        //prone is manual and stays, so the off-guard it feeds has to stay too
        const char = character({
            effects: [
                { slug: "prone", value: 1, duration: { type: "manual" } },
                { slug: "off-guard", value: 1, duration: { type: "manual" } },
            ],
            offGuardSources: ["prone"],
        });
        const after = endRoundWith(char).char;
        expect(effectNames(after).sort()).toEqual(["off-guard", "prone"]);
        expect(after.offGuardSources).toEqual(["prone"]);
    });

    test("off-guard clears once the last condition granting it has expired", () => {
        const char = character({
            effects: [
                { slug: "grabbed", value: 1, duration: { type: "endOfRound" } },
                { slug: "off-guard", value: 1, duration: { type: "manual" } },
            ],
            offGuardSources: ["grabbed"],
        });
        const after = endRoundWith(char).char;
        expect(effectNames(after)).toEqual([]);
        expect(after.offGuardSources).toEqual([]);
    });

    test("off-guard stays while one of several sources is left", () => {
        const char = character({
            effects: [
                { slug: "grabbed", value: 1, duration: { type: "endOfRound" } },
                { slug: "prone", value: 1, duration: { type: "manual" } },
                { slug: "off-guard", value: 1, duration: { type: "manual" } },
            ],
            offGuardSources: ["grabbed", "prone"],
        });
        const after = endRoundWith(char).char;
        expect(after.offGuardSources).toEqual(["prone"]);
        expect(effectNames(after)).toContain("off-guard");
    });

    test("a hand-toggled off-guard is left alone, having no condition behind it", () => {
        const char = character({
            effects: [{ slug: "off-guard", value: 1, duration: { type: "manual" } }],
            offGuardSources: ["manual"],
        });
        const after = endRoundWith(char).char;
        expect(after.offGuardSources).toEqual(["manual"]);
        expect(effectNames(after)).toEqual(["off-guard"]);
    });
});

describe("both parties tick together", () => {
    test("heroes and foes are processed in the same round end", () => {
        useBattleStore.setState({
            parties: {
                heroes: [character({ id: "h1", name: "Valeros", side: "hero", effects: [{ slug: "frightened", value: 2, duration: { type: "decrement" } }] })],
                foes: [character({ id: "f1", name: "Goblin", side: "foe", effects: [{ slug: "frightened", value: 1, duration: { type: "decrement" } }] })],
            },
            settings: settings(),
            round: 4,
            target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
            log: {},
            persistCheckResults: [],
        });
        useBattleStore.getState().endRound();
        const { parties, round } = useBattleStore.getState();
        expect(round).toBe(5);
        expect(parties.heroes[0].effects[0].value).toBe(1);
        expect(parties.foes[0].effects).toEqual([]);
    });
});
