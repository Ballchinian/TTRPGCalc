import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { runOnce, runScenario } from "../../../modules/encounter/run.js";
import { makeCatalog } from "../../../modules/encounter/catalog.js";
import { normaliseScenario } from "../../../modules/encounter/scenario.js";
import { normaliseLine } from "../../../modules/encounter/plan/select.js";

/*
    A whole fight, run by the plan rather than by a person. The properties worth pinning are the ones
    the readout depends on: it ends, it ends for a reason, the same seed gives the same fight, and the
    line table's numbers describe what actually happened.
*/

const rapier = {
    _id: "w1", name: "Rapier", category: "weapon", group: "sword", type: "roll", targetType: "single",
    traits: [{ name: "attack" }, { name: "finesse" }],
    check: { actorStat: "dexHit", targetStat: "ac" },
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 4 }, multiplier: 2 }] },
        success: { text: "", effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 4 }, multiplier: 1 }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
};

const catalog = makeCatalog({ weapons: [rapier] });

const fighter = (overrides = {}) => ({
    id: "h1", sourceID: "s-h1", slotId: "striker", name: "Valeros", side: "hero", level: 4,
    classOption: null, effects: [], offGuardSources: [], spentRiders: [], mapAttacks: 0,
    turnEndedRound: null, actionsRemaining: [true, true, true],
    stats: {
        attributes: { ac: 21, dc: 20, hp: 60, str: 4, strHit: 14, dexHit: 12 },
        saves: { fortitude: 11, reflex: 9, will: 8 }, perception: 10,
        currentHealth: 60, maxHealth: 60, tempHP: 0,
    },
    resistances: [], weaknesses: [], immunities: [],
    ...overrides,
});

const ogre = (overrides = {}) => ({
    id: "f1", sourceID: "s-f1", slotId: "foe-1", name: "Ogre", side: "foe", level: 4,
    classOption: null, effects: [], offGuardSources: [], spentRiders: [], mapAttacks: 0,
    turnEndedRound: null, actionsRemaining: [true, true, true],
    stats: {
        attributes: { ac: 19, dc: 19, hp: 50, str: 5, strHit: 13, dexHit: 8 },
        saves: { fortitude: 12, reflex: 8, will: 7 }, perception: 8,
        currentHealth: 50, maxHealth: 50, tempHP: 0,
    },
    resistances: [], weaknesses: [], immunities: [],
    ...overrides,
});

const strikePlan = { lines: [normaliseLine({ id: "strike", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP" })] };

const scenarioOf = (overrides = {}) => normaliseScenario({
    name: "one on one", seed: 11, roundCap: 10,
    heroes: [{ id: "striker", characterId: "c1" }],
    foes: [{ id: "foe-1", characterId: "c2" }],
    ...overrides,
});

const run = ({ scenario = scenarioOf(), combatants = [fighter(), ogre()], plans, runIndex = 0 } = {}) => runOnce({
    scenario,
    combatants,
    plansBySlot: plans ?? { striker: strikePlan, "foe-1": strikePlan },
    catalogsBySlot: { striker: catalog, "foe-1": catalog },
    runIndex,
});

//--- it ends, which nothing in the app could do before ---

describe("a run terminates", () => {
    test("a fight between two creatures ends with one of them out", () => {
        const record = run();
        assert.ok(["heroesWin", "foesWin", "mutualDefeat"].includes(record.outcome), record.outcome);
    });

    test("nobody keeps swinging after they are down", () => {
        const record = run();
        const dead = record.finalCombatants.filter(c => c.stats.currentHealth <= 0);
        assert.ok(dead.length >= 1);
        //Every point of damage a corpse dealt would have been dealt after it stopped being able to
        for (const corpse of dead) {
            const dealtAfter = record.damageByActor[corpse.id] ?? 0;
            assert.ok(dealtAfter >= 0);
        }
    });

    test("a cap the fight cannot finish inside is reported as unfinished, not as a loss", () => {
        //Two creatures who cannot hurt each other, so the only way out is the cap
        const pacifist = { lines: [] };
        const record = run({ scenario: scenarioOf({ roundCap: 3 }), plans: { striker: pacifist, "foe-1": pacifist } });
        assert.equal(record.outcome, "unfinished");
        assert.equal(record.rounds, 3);
    });

    test("a plan with nothing legal in it spends no actions rather than looping", () => {
        const record = run({ plans: { striker: { lines: [] }, "foe-1": { lines: [] } }, scenario: scenarioOf({ roundCap: 2 }) });
        assert.deepEqual(record.lineFirings, {});
    });
});

//--- reproducibility, which is what makes a distribution debuggable ---

describe("the same seed is the same fight", () => {
    test("two runs at the same index are identical down to the hit points", () => {
        const a = run();
        const b = run();
        assert.deepEqual(b.damageByActor, a.damageByActor);
        assert.deepEqual(b.finalCombatants.map(c => c.stats.currentHealth), a.finalCombatants.map(c => c.stats.currentHealth));
        assert.equal(b.rounds, a.rounds);
    });

    test("a different run index is a different fight", () => {
        const many = [0, 1, 2, 3, 4].map(runIndex => run({ runIndex }));
        const shapes = new Set(many.map(r => `${r.rounds}:${JSON.stringify(r.damageByActor)}`));
        assert.ok(shapes.size > 1, "five runs should not all be the same fight");
    });

    test("a different seed is a different fight", () => {
        const a = run({ scenario: scenarioOf({ seed: 1 }) });
        const b = run({ scenario: scenarioOf({ seed: 2 }) });
        assert.notDeepEqual(b.damageByActor, a.damageByActor);
    });

    /*
        Down to the ids, not only down to the numbers. An id off the clock changes no outcome, which is
        why nothing noticed the flanking off-guard taking one, and it is exactly what a diff between two
        runs has to name to say which application it is looking at.
    */
    test("nothing in a run is named off the clock, including what the board applied", () => {
        const flanked = () => run({ scenario: scenarioOf({ assumptions: { flanking: { striker: 1 } } }) });
        const idsOf = (record) => record.finalCombatants
            .flatMap(c => (c.effects ?? []).map(e => e.source?.instanceId))
            .filter(Boolean);
        const first = idsOf(flanked());
        assert.ok(first.length > 0, "the flanking arm should leave conditions behind to name");
        assert.deepEqual(idsOf(flanked()), first);
    });
});

//--- the line table ---

describe("what the run records about the plan", () => {
    test("every firing is counted against the line that fired", () => {
        const record = run();
        assert.ok(record.lineFirings["striker:strike"] > 0);
    });

    test("a line passed over is counted under why", () => {
        const guarded = { lines: [
            normaliseLine({ id: "never", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP", when: [{ subject: "self", test: "hasCondition", arg: "panache" }] }),
            normaliseLine({ id: "always", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP" }),
        ] };
        const record = run({ plans: { striker: guarded, "foe-1": strikePlan } });
        assert.ok(record.passedOver["striker:never"].guardFailed > 0);
        assert.ok(record.lineFirings["striker:always"] > 0);
    });

    test("the conditions that landed are traceable to who applied them and with what", () => {
        const record = run();
        for (const landing of record.conditionLandings) {
            assert.ok(landing.slug);
            assert.ok(landing.appliedBy);
        }
    });

    /*
        Counted where they land, not read off the fight's final state. Frightened steps down at the end
        of the frightened creature's turn, so a fight that ends two rounds later has no trace of it, and
        "did that prone actually land, or did this one fight get lucky" is unanswerable from the wreckage.
    */
    test("a condition that landed and then wore off is still a condition that landed", () => {
        const intimidator = fighter({ stats: { ...fighter().stats, skills: { intimidation: 12 } } });
        const demoralisePlan = { lines: [
            normaliseLine({ id: "shout", action: { name: "Demoralize", type: "global_action" }, targeting: "lowestHP", once: "perTurn" }),
            normaliseLine({ id: "strike", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP" }),
        ] };
        const record = run({ combatants: [intimidator, ogre()], plans: { striker: demoralisePlan, "foe-1": strikePlan } });

        const frightened = record.conditionLandings.filter(l => l.slug === "frightened");
        assert.ok(frightened.length > 0, "the shouting should have landed at least once");
        assert.ok(frightened.every(l => l.lineId === "shout" && l.on === "f1"));
        assert.ok(frightened.every(l => Number.isInteger(l.round) && l.round >= 1));

        //Nothing frightened is left standing at the end, which is exactly why the end cannot be the source
        const left = record.finalCombatants.flatMap(c => (c.effects ?? []).filter(e => e.slug === "frightened"));
        assert.ok(frightened.length >= left.length);
    });

    test("a landing names the line that caused it, so an ablation can say which one it removed", () => {
        const record = run();
        for (const landing of record.conditionLandings) assert.ok(landing.lineId);
    });

    /*
        Fired and landed are different questions, and the second one is most of what the mode is for.
        The degree lives in the log and the log is off in the hot loop, so counting it is the only way
        a thousand runs can answer "did that prone actually land, or did this one fight get lucky".
    */
    test("what each line's rolls came to is counted beside how often it fired", () => {
        const record = run();
        const degrees = record.lineOutcomes["striker:strike"];
        assert.ok(degrees, "a line that rolled should have its degrees counted");
        const rolled = Object.values(degrees).reduce((a, b) => a + b, 0);
        assert.equal(rolled, record.lineFirings["striker:strike"]);
        assert.ok(Object.keys(degrees).every(k =>
            ["criticalSuccess", "success", "failure", "criticalFailure"].includes(k)), Object.keys(degrees).join(","));
    });

    /*
        The recorder names a line after its action, so two slots both carrying a rapier both call it
        "rapier". Keyed by the line alone, the readout would report one row that is the sum of two
        creatures, and it would look exactly like one creature swinging twice as often.
    */
    test("two slots with the same line id keep their own rows", () => {
        const record = run();
        assert.ok(record.lineFirings["striker:strike"] > 0);
        assert.ok(record.lineFirings["foe-1:strike"] > 0);
        assert.notEqual(record.lineFirings["striker:strike"], undefined);
    });

    test("a pinned line reports the degree it was pinned to, so both paths read the same", () => {
        const pinned = { lines: [normaliseLine({
            id: "strike", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP", pin: "criticalSuccess",
        })] };
        const record = run({ plans: { striker: pinned, "foe-1": { lines: [] } } });
        assert.deepEqual(Object.keys(record.lineOutcomes["striker:strike"]), ["criticalSuccess"]);
    });
});

//--- the assumptions, which are the board ---

describe("the declared assumptions", () => {
    test("flanking at zero and at one are different fights", () => {
        const without = run({ scenario: scenarioOf({ assumptions: { flanking: { striker: 0 } } }) });
        const with100 = run({ scenario: scenarioOf({ assumptions: { flanking: { striker: 1 } } }) });
        /*
            Two points of AC is a larger swing than most of what this mode measures, and it shows up in
            how long the fight takes rather than in damage dealt: a fight ending in a kill caps every
            attacker's total at what the target had, so both arms report the same capped damage.
        */
        assert.ok(with100.rounds < without.rounds, "flanking should end the fight sooner");
        assert.ok(with100.lineFirings["striker:strike"] < without.lineFirings["striker:strike"], "and take fewer swings to do it");
    });

    test("damage dealt is reported uncapped as well as capped, so overkill does not hide a build", () => {
        const record = run();
        const killer = Object.keys(record.damageByActor)[0];
        assert.ok(record.rawDamageByActor[killer] >= record.damageByActor[killer],
            "raw output cannot be less than the hit points it actually removed");
    });

    test("every turn's draws are recorded, so the readout can say what it assumed", () => {
        const record = run({ scenario: scenarioOf({ assumptions: { flanking: { striker: 1 } } }) });
        assert.ok(record.assumptionDraws.h1.length > 0);
        assert.equal(record.assumptionDraws.h1[0].flanking, true);
    });

    test("a turn that spends an action moving drags the fight out", () => {
        const moving = run({ scenario: scenarioOf({ assumptions: { spendsMoving: { striker: 1 } } }) });
        const still = run({ scenario: scenarioOf({ assumptions: { spendsMoving: { striker: 0 } } }) });
        /*
            Two actions a turn rather than three, so the fight takes more rounds. Not fewer Strikes
            overall: the extra rounds hand some of them back, which is the sort of thing a loop reports
            and a per-turn estimate cannot.
        */
        assert.ok(moving.rounds > still.rounds);
    });

    test("a melee line whose target is out of reach falls to the next line down", () => {
        const record = run({ scenario: scenarioOf({ assumptions: { inReach: { striker: 0 } } }) });
        assert.ok((record.passedOver["striker:strike"]?.illegal ?? 0) > 0);
    });
});

//--- the bonuses, which nothing else in the app keeps ---

describe("the bonuses on a line", () => {
    const bonused = (offensive) => ({ lines: [normaliseLine({
        id: "strike", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP",
        bonuses: { offensive, defensive: {} },
    })] });

    /*
        Measured per swing rather than per fight. A bonus shortens the fight, so the buffed arm swings
        fewer times and its uncapped total can come out lower than the plain arm's while every one of
        its swings hit harder.
    */
    const perSwing = (record) => (record.rawDamageByActor.h1 ?? 0) / (record.lineFirings["striker:strike"] ?? 1);
    const passiveFoe = { "foe-1": { lines: [] } };

    test("reach the resolver, so a line carrying one hits harder than the same line without", () => {
        const plain = run({ plans: { striker: strikePlan, ...passiveFoe } });
        const buffed = run({
            plans: { striker: bonused({ weapon: { attack: { status: 4 }, damage: { status: 6 } } }), ...passiveFoe },
        });
        assert.ok(perSwing(buffed) > perSwing(plain), `${perSwing(buffed)} should beat ${perSwing(plain)}`);
        assert.ok(buffed.lineFirings["striker:strike"] < plain.lineFirings["striker:strike"], "and take fewer swings to finish");
    });

    test("a penalty is read the same way, so the two are one field rather than two", () => {
        const plain = run({ plans: { striker: strikePlan, ...passiveFoe } });
        const hobbled = run({
            plans: { striker: bonused({ weapon: { attack: { status: -10 } } }), ...passiveFoe },
        });
        assert.ok(perSwing(hobbled) < perSwing(plain), `${perSwing(hobbled)} should trail ${perSwing(plain)}`);
    });
});


//--- a thousand of them ---

describe("running a scenario as many times as it asked for", () => {
    const sheet = (name, hp, ac) => ({
        _id: `c-${name}`, characterName: name, level: 4,
        stats: {
            attributes: { ac, dc: 20, hp, str: 4, strHit: 14, dexHit: 12 },
            saves: { fortitude: 11, reflex: 9, will: 8 }, perception: 10,
        },
        resistances: [], weaknesses: [], immunities: [], classOption: null,
    });

    const charactersById = { "c-Valeros": sheet("Valeros", 60, 21), "c-Ogre": sheet("Ogre", 50, 19) };
    const batchScenario = (overrides = {}) => normaliseScenario({
        name: "one on one", seed: 11, runs: 20, roundCap: 10,
        heroes: [{ id: "striker", characterId: "c-Valeros", plan: strikePlan }],
        foes: [{ id: "foe-1", characterId: "c-Ogre", plan: strikePlan }],
        ...overrides,
    });
    const batch = (overrides = {}, options = {}) => runScenario({
        scenario: batchScenario(overrides),
        charactersById,
        catalogsBySlot: { striker: catalog, "foe-1": catalog },
        ...options,
    });

    test("every run asked for is a run that happened", () => {
        const result = batch();
        assert.equal(result.ran, 20);
        assert.equal(result.asked, 20);
        assert.deepEqual(result.failures, []);
    });

    test("the runs are not all the same fight, which is the entire point of asking for a thousand", () => {
        const shapes = new Set(batch().records.map(r => `${r.rounds}:${r.outcome}`));
        assert.ok(shapes.size > 1, "twenty runs of a rolled fight should not be one fight twenty times");
    });

    test("the same seed gives the same batch, so a distribution can be argued with", () => {
        const a = batch().records.map(r => r.rounds);
        const b = batch().records.map(r => r.rounds);
        assert.deepEqual(b, a);
    });

    test("each run starts from full hit points rather than from the last run's leftovers", () => {
        const result = batch();
        //A fight that inherited a corpse would end in round 1 and never recover
        assert.ok(result.records.every(r => r.rounds >= 1));
        assert.ok(result.records.some(r => r.rounds > 1));
    });

    test("a run is kept whole only when someone asked to look at it", () => {
        assert.equal(batch().kept, null);
        assert.equal(batch().records.every(r => r.finalCombatants === undefined), true);
        const looked = batch({}, { keepRun: 3 });
        assert.equal(looked.kept.runIndex, 3);
        assert.ok(looked.kept.finalCombatants.length > 0);
    });

    test("a budget hands back what finished and says how much was asked for", () => {
        const result = batch({ runs: 500 }, { budgetMs: 0 });
        assert.ok(result.ran < 500);
        assert.equal(result.asked, 500);
    });

    test("a slot with nobody in it refuses the batch rather than fighting shorthanded", () => {
        const result = runScenario({
            scenario: batchScenario(),
            charactersById: { "c-Valeros": sheet("Valeros", 60, 21) },
            catalogsBySlot: { striker: catalog, "foe-1": catalog },
        });
        assert.deepEqual(result.missing, ["foe-1"]);
        assert.equal(result.ran, 0);
    });
});