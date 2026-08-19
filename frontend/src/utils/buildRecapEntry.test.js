import { describe, test, expect } from "vitest";
import { buildRecapEntry, aggregateTargets } from "./buildRecapEntry";

/*
    The recap entry is what every later reading of a battle is built on: the compare table, the
    condition breakdown and the damage-prevented figures all sum these fields. The maths here is
    deliberately simple (differences of health, sums of impacts), so these tests are mostly about
    the edges: overkill, wasted actions, and conditions with no recorded applier.
*/

const before = (overrides = {}) => ({
    id: "t1",
    name: "Goblin",
    side: "foe",
    effects: [],
    stats: { currentHealth: 40, maxHealth: 40 },
    ...overrides,
});

const after = (currentHealth, overrides = {}) => ({
    id: "t1",
    name: "Goblin",
    side: "foe",
    effects: [],
    stats: { currentHealth, maxHealth: 40 },
    ...overrides,
});

//buildRecapEntry(actor, actionName, actorEffects, targetsBefore, updatedTargets, actionStats, chosenOutcomes, augments, capOverkill)
const build = (targetsBefore, updatedTargets, actionStats = {}, opts = {}) =>
    buildRecapEntry(
        opts.actor ?? { id: "a1", name: opts.actorName ?? "Ezren", side: "hero" },
        opts.actionName ?? "Fireball",
        opts.actorEffects ?? [],
        targetsBefore,
        updatedTargets,
        actionStats,
        opts.chosenOutcomes ?? {},
        opts.augments ?? {},
        opts.capOverkill ?? false,
    );

const impact = (overrides = {}) => ({
    conditionName: "frightened",
    damageGain: 6,
    instanceId: "frightened-1",
    appliedBy: { id: "a1", name: "Ezren", side: "hero" },
    appliedRound: 2,
    appliedByAction: "Fear",
    onName: "Goblin",
    ...overrides,
});

describe("damage and healing off the health change", () => {
    test("counts the health a target actually lost", () => {
        const entry = build([before()], [after(28)]);
        expect(entry.targets[0].damageTaken).toBe(12);
        expect(entry.totalDamage).toBe(12);
        expect(entry.targets[0].healingReceived).toBe(0);
    });

    test("counts healing as the health gained, not as negative damage", () => {
        const hurt = before({ stats: { currentHealth: 10, maxHealth: 40 } });
        const entry = build([hurt], [after(25)]);
        expect(entry.targets[0].healingReceived).toBe(15);
        expect(entry.targets[0].damageTaken).toBe(0);
        expect(entry.totalDamage).toBe(0);
    });

    test("totals damage across every target of the action", () => {
        const second = before({ id: "t2", name: "Kobold" });
        const entry = build([before(), second], [after(30), { ...after(35), id: "t2", name: "Kobold" }]);
        expect(entry.totalDamage).toBe(15);
        expect(entry.targets.map(t => t.name)).toEqual(["Goblin", "Kobold"]);
    });

    test("marks a target that was dropped by this action", () => {
        const entry = build([before()], [after(0)]);
        expect(entry.targets[0].wasKilled).toBe(true);
    });

    test("does not mark a target that was already down", () => {
        const dead = before({ stats: { currentHealth: 0, maxHealth: 40 } });
        const entry = build([dead], [after(0)]);
        expect(entry.targets[0].wasKilled).toBe(false);
    });
});

describe("overkill", () => {
    /*
        Health floors at 0 in a normal battle, so the cap only bites in the theoretical modes where
        health is allowed to run negative. Those are exactly the modes used for comparing builds.
    */
    test("counts only the health that was there to remove when the cap is on", () => {
        const nearlyDead = before({ stats: { currentHealth: 8, maxHealth: 40 } });
        const entry = build([nearlyDead], [after(-17)], {}, { capOverkill: true });
        expect(entry.targets[0].damageTaken).toBe(8);
    });

    test("counts the whole theoretical hit when the cap is off", () => {
        const nearlyDead = before({ stats: { currentHealth: 8, maxHealth: 40 } });
        const entry = build([nearlyDead], [after(-17)], {}, { capOverkill: false });
        expect(entry.targets[0].damageTaken).toBe(25);
    });

    test("the cap does nothing when the hit fitted inside the target's health", () => {
        const entry = build([before()], [after(28)], {}, { capOverkill: true });
        expect(entry.targets[0].damageTaken).toBe(12);
    });
});

describe("luck delta", () => {
    const rolled = (rawDamage, avgDamage) => ({ t1: { rawDamage, rollOutcome: { avgDamage } } });

    test("reports how far a roll landed above the expected damage", () => {
        const entry = build([before()], [after(22)], rolled(18, 12));
        expect(entry.targets[0].luckDelta).toBe(6);
        expect(entry.totalLuckDelta).toBe(6);
    });

    test("reports a roll below expectation as a negative delta", () => {
        const entry = build([before()], [after(35)], rolled(5, 12));
        expect(entry.targets[0].luckDelta).toBe(-7);
    });

    test("measures the uncapped roll, so overkill does not read as bad luck", () => {
        //A 30-point hit on a target with 8 health is still a 30-point roll
        const nearlyDead = before({ stats: { currentHealth: 8, maxHealth: 40 } });
        const entry = build([nearlyDead], [after(0)], rolled(30, 12), { capOverkill: true });
        expect(entry.targets[0].damageTaken).toBe(8);
        expect(entry.targets[0].luckDelta).toBe(18);
    });

    test("an attack on an already-dead target carries no luck at all", () => {
        const dead = before({ stats: { currentHealth: 0, maxHealth: 40 } });
        const entry = build([dead], [after(0)], { t1: { rawDamage: 0, rollOutcome: { avgDamage: 12 } } });
        expect(entry.targets[0].luckDelta).toBeNull();
        expect(entry.totalLuckDelta).toBeNull();
    });

    test("is left null in the modes that do not roll", () => {
        const entry = build([before()], [after(28)], { t1: { rollOutcome: {} } });
        expect(entry.targets[0].luckDelta).toBeNull();
    });

    test("healing has its own delta, and a heal wasted on a full target carries none", () => {
        const hurt = before({ stats: { currentHealth: 10, maxHealth: 40 } });
        const healed = build([hurt], [after(28)], { t1: { rawHealing: 18, rollOutcome: { avgHealing: 12 } } });
        expect(healed.targets[0].healingLuckDelta).toBe(6);

        const full = before({ stats: { currentHealth: 40, maxHealth: 40 } });
        const wasted = build([full], [after(40)], { t1: { rawHealing: 0, rollOutcome: { avgHealing: 12 } } });
        expect(wasted.targets[0].healingLuckDelta).toBeNull();
    });
});

describe("conditions applied", () => {
    test("records a newly applied condition with its origin", () => {
        const updated = after(40, {
            effects: [{ slug: "frightened", value: 2, source: { instanceId: "f-1", appliedBy: { id: "a1", name: "Ezren", side: "hero" }, appliedRound: 2, appliedByAction: "Fear" } }],
        });
        const [applied] = build([before()], [updated]).conditionsApplied;
        expect(applied).toMatchObject({
            targetName: "Goblin",
            conditionName: "frightened",
            level: 2,
            instanceId: "f-1",
            appliedRound: 2,
            appliedByAction: "Fear",
        });
        expect(applied.appliedBy.name).toBe("Ezren");
    });

    test("records a condition whose level was raised", () => {
        //The stored key is name and value together, so a raise reads as a new application
        const start = before({ effects: [{ slug: "frightened", value: 1 }] });
        const updated = after(40, { effects: [{ slug: "frightened", value: 3, source: { instanceId: "f-2" } }] });
        const applied = build([start], [updated]).conditionsApplied;
        expect(applied).toHaveLength(1);
        expect(applied[0].level).toBe(3);
    });

    test("says nothing about a condition that was already there unchanged", () => {
        const start = before({ effects: [{ slug: "frightened", value: 2 }] });
        const updated = after(40, { effects: [{ slug: "frightened", value: 2 }] });
        expect(build([start], [updated]).conditionsApplied).toEqual([]);
    });

    test("records a condition even when it never modified a roll", () => {
        //The origin still needs recording, or the condition cannot be traced back later
        const updated = after(40, { effects: [{ slug: "slowed", value: 1, source: { instanceId: "s-1", appliedByAction: "Slow" } }] });
        const [applied] = build([before()], [updated]).conditionsApplied;
        expect(applied.conditionName).toBe("slowed");
        expect(applied.appliedByAction).toBe("Slow");
    });
});

describe("condition attribution", () => {
    test("totals each condition's contribution by name", () => {
        const stats = { t1: { perConditionImpacts: [impact(), impact({ conditionName: "off-guard", instanceId: "og-1", damageGain: 4 })] } };
        expect(build([before()], [after(30)], stats).conditionBreakdown).toEqual({ frightened: 6, "off-guard": 4 });
    });

    test("keeps two applications of the same condition separable by instance", () => {
        /*
            Two casters each landing frightened is the case the whole provenance chain exists for:
            by name they are one row, by instance they stay two.
        */
        const stats = {
            t1: {
                perConditionImpacts: [
                    impact({ instanceId: "f-ezren", appliedBy: { id: "a1", name: "Ezren", side: "hero" }, damageGain: 6 }),
                    impact({ instanceId: "f-lem", appliedBy: { id: "a2", name: "Lem", side: "hero" }, damageGain: 4 }),
                ],
            },
        };
        const entry = build([before()], [after(30)], stats);
        expect(entry.conditionBreakdown).toEqual({ frightened: 10 });
        expect(Object.keys(entry.conditionInstances)).toHaveLength(2);
        expect(entry.conditionInstances["f-ezren"]).toMatchObject({ conditionName: "frightened", damageGain: 6, onName: "Goblin" });
        expect(entry.conditionInstances["f-lem"].appliedBy.name).toBe("Lem");
    });

    test("sums repeat impacts of one instance across the action", () => {
        //One condition affecting several targets of the same spell is still one application
        const stats = {
            t1: { perConditionImpacts: [impact({ damageGain: 6 })] },
            t2: { perConditionImpacts: [impact({ damageGain: 5, onName: "Kobold" })] },
        };
        const second = before({ id: "t2", name: "Kobold" });
        const entry = build([before(), second], [after(30), { ...after(30), id: "t2", name: "Kobold" }], stats);
        expect(entry.conditionInstances["frightened-1"].damageGain).toBe(11);
    });

    test("an impact with no instance id falls back to its name rather than being dropped", () => {
        //Recaps saved before provenance existed still have to total correctly
        const stats = { t1: { perConditionImpacts: [impact({ instanceId: null, appliedBy: null })] } };
        const entry = build([before()], [after(30)], stats);
        expect(entry.conditionInstances["unattributed:frightened"].damageGain).toBe(6);
        expect(entry.conditionBreakdown.frightened).toBe(6);
    });
});

describe("damage that never reached health", () => {
    test("splits prevention by what stopped it", () => {
        const stats = { t1: { damagePrevented: { resistance: 5, immunity: 0, tempHP: 3, weakness: 2 } } };
        const entry = build([before()], [after(30)], stats);
        expect(entry.targets[0].damagePrevented).toMatchObject({ resistance: 5, immunity: 0, tempHP: 3 });
        expect(entry.targets[0].damageAddedByWeakness).toBe(2);
        expect(entry.totalDamageAddedByWeakness).toBe(2);
    });

    test("counts damage a debuff cost the attacker as prevented", () => {
        //A condition working against the attacker removed damage from the fight just as a resistance would
        const stats = {
            t1: {
                damagePrevented: { resistance: 0, immunity: 0, tempHP: 0, weakness: 0 },
                perConditionImpacts: [impact({ damageGain: -7, conditionName: "clumsy" })],
            },
        };
        const entry = build([before()], [after(30)], stats);
        expect(entry.targets[0].damagePrevented.debuffs).toBe(7);
        expect(entry.totalDamagePrevented.debuffs).toBe(7);
    });

    test("a debuff that added damage is not counted as prevention", () => {
        const stats = { t1: { perConditionImpacts: [impact({ damageGain: 6 })] } };
        expect(build([before()], [after(30)], stats).totalDamagePrevented.debuffs).toBe(0);
    });

    test("totals prevention across every target", () => {
        const stats = {
            t1: { damagePrevented: { resistance: 5, immunity: 0, tempHP: 0, weakness: 0 } },
            t2: { damagePrevented: { resistance: 2, immunity: 9, tempHP: 4, weakness: 0 } },
        };
        const second = before({ id: "t2", name: "Kobold" });
        const entry = build([before(), second], [after(30), { ...after(30), id: "t2", name: "Kobold" }], stats);
        expect(entry.totalDamagePrevented).toEqual({ resistance: 7, immunity: 9, tempHP: 4, debuffs: 0 });
    });

    test("reads a target with no prevention recorded as zero, not as missing", () => {
        const entry = build([before()], [after(30)]);
        expect(entry.totalDamagePrevented).toEqual({ resistance: 0, immunity: 0, tempHP: 0, debuffs: 0 });
        expect(entry.targets[0].damageAddedByWeakness).toBe(0);
    });
});

describe("counterfactuals and self-buff riders", () => {
    const cfStats = (impacts) => ({ t1: { counterfactualImpacts: impacts } });

    test("totals each hypothesis separately across the action", () => {
        const entry = build([before()], [after(30)], cfStats([
            { key: "offGuard", label: "if off-guard", damageGain: 4 },
            { key: "offGuard", label: "if off-guard", damageGain: 3 },
            { key: "frightened1", label: "if frightened 1", damageGain: 2 },
        ]));
        expect(entry.counterfactualTotals.offGuard.damageGain).toBe(7);
        expect(entry.counterfactualTotals.frightened1.damageGain).toBe(2);
        //Off-guard keeps its own named total: the compare table and the source chart quote it directly
        expect(entry.totalOffGuardGain).toBe(7);
    });

    test("reports nothing rather than zero when off-guard would not have helped", () => {
        expect(build([before()], [after(30)], cfStats([])).totalOffGuardGain).toBeNull();
    });

    test("reads a stored recap written before the hypothesis list as the one hypothesis it recorded", () => {
        //Off-guard rows from an older recap, which carry no key of their own
        const totals = aggregateTargets([{ offGuardImpacts: [{ damageGain: 5 }] }]);
        expect(totals.counterfactualTotals.offGuard).toEqual({ key: "offGuard", label: "if off-guard", damageGain: 5 });
        expect(totals.totalOffGuardGain).toBe(5);
    });

    test("takes rider damage from the stats in auto modes and from the argument in choose mode", () => {
        const fromStats = { t1: { actorAugmentImpacts: [{ label: "Rage", source: "rage", damage: 4 }] } };
        expect(build([before()], [after(30)], fromStats).targets[0].augmentImpacts).toEqual([{ label: "Rage", source: "rage", damage: 4 }]);

        const chosen = { t1: [{ label: "Precise Strike", source: "panache", damage: 6 }] };
        const entry = build([before()], [after(30)], fromStats, { augments: chosen });
        expect(entry.targets[0].augmentImpacts).toEqual([{ label: "Precise Strike", source: "panache", damage: 6 }]);
    });
});

describe("the outcome shown against each target", () => {
    test("uses the rolled outcome when there is one", () => {
        const stats = { t1: { rollOutcome: { outcomeKey: "criticalSuccess", diceResult: 19, mapPenalty: 5, offGuardBenefit: 2, thresholds: { cf: -2, f: 7, s: 8, cs: 18 } } } };
        const target = build([before()], [after(20)], stats).targets[0];
        expect(target.outcomeKey).toBe("criticalSuccess");
        expect(target.diceResult).toBe(19);
        expect(target.mapPenalty).toBe(5);
        expect(target.offGuardBenefit).toBe(2);
        expect(target.thresholds).toEqual({ cf: -2, f: 7, s: 8, cs: 18 });
    });

    test("prefers the outcome the player picked in choose mode", () => {
        const stats = { t1: { rollOutcome: { outcomeKey: "success" } } };
        const entry = build([before()], [after(20)], stats, { chosenOutcomes: { t1: "criticalSuccess" } });
        expect(entry.targets[0].outcomeKey).toBe("criticalSuccess");
    });

    test("carries the actor and action forward for the recap heading", () => {
        const entry = build([before()], [after(30)], {}, { actor: { id: "lem-1", name: "Lem", side: "hero" }, actionName: "Bon Mot", actorEffects: [{ slug: "panache" }] });
        expect(entry.actorName).toBe("Lem");
        //The id is what attribution reads; the name beside it is only ever displayed
        expect(entry.actorId).toBe("lem-1");
        expect(entry.actorSide).toBe("hero");
        expect(entry.actionName).toBe("Bon Mot");
        expect(entry.actorEffects).toEqual([{ slug: "panache" }]);
        expect(entry.critSpecImpacts).toEqual([]);
    });
});
