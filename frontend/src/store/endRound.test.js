import { describe, expect, test } from "vitest";
import { useBattleStore } from "./battleStore";
import { character, effectNames, endRoundWith, settings } from "./roundFixtures";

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
