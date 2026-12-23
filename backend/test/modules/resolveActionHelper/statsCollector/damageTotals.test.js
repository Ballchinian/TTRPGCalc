import { test } from "node:test";
import assert from "node:assert/strict";
import { collectStats } from "../../../../modules/resolveActionHelper/statsCollector.ts";
import { DAMAGE_6D6, rollEntry, targetChar, actorChar } from "./fixtures.js";

test("collectStats: reports what resistance, immunity and temporary HP each kept off", () => {
    const entry = rollEntry({
        effects: [{
            ...DAMAGE_6D6,
            _rawDamage: 16,
            _tempHPAbsorbed: 3,
            _damageModifiers: [{ kind: "resistance", value: 5, delta: -5 }],
        }],
    });
    const { damagePrevented } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.deepEqual(damagePrevented, { resistance: 5, immunity: 0, tempHP: 3, weakness: 0 });
});

test("collectStats: immunity is counted apart from resistance", () => {
    //Immunity zeroes an instance rather than trimming it, so the two are not the same measurement
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _damageModifiers: [{ kind: "immunity", delta: -21 }] }],
    });
    const { damagePrevented } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(damagePrevented.immunity, 21);
    assert.equal(damagePrevented.resistance, 0);
});

test("collectStats: a weakness is recorded as damage added, not damage prevented", () => {
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _damageModifiers: [{ kind: "weakness", value: 5, delta: 5 }] }],
    });
    const { damagePrevented } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(damagePrevented.weakness, 5);
    assert.equal(damagePrevented.resistance, 0);
});

test("collectStats: prevention accumulates when one target appears in several entries", () => {
    const withResistance = amount => rollEntry({
        effects: [{ ...DAMAGE_6D6, _damageModifiers: [{ kind: "resistance", value: amount, delta: -amount }] }],
    });
    const { damagePrevented } = collectStats([withResistance(5), withResistance(4)], "avg", [targetChar()], actorChar()).t1;
    assert.equal(damagePrevented.resistance, 9);
});

test("collectStats: raw damage and healing total across every entry, roll or not", () => {
    const entries = [
        rollEntry({ rawDamage: 12 }),
        { id: "t1", name: "Goblin", actionType: "automatic", effects: [], rawDamage: 3, rawHealing: 8 },
    ];
    const stats = collectStats(entries, "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rawDamage, 15);
    assert.equal(stats.rawHealing, 8);
});

test("collectStats: an automatic action gets no roll outcome but is still counted", () => {
    const entries = [{ id: "t1", name: "Goblin", actionType: "automatic", effects: [], rawDamage: 6 }];
    const stats = collectStats(entries, "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rollOutcome, null);
    assert.equal(stats.rawDamage, 6);
});

test("collectStats: a self-buff rider is attributed to the feature that granted it", () => {
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _rawDamage: 4, _augment: { label: "Rage", source: "rage" } }],
    });
    const [augment] = collectStats([entry], "avg", [targetChar()], actorChar()).t1.actorAugmentImpacts;
    assert.deepEqual(augment, { label: "Rage", source: "rage", damage: 4 });
});

test("collectStats: a rider that dealt nothing is not listed", () => {
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _rawDamage: 0, _augment: { label: "Rage", source: "rage" } }],
    });
    assert.deepEqual(collectStats([entry], "avg", [targetChar()], actorChar()).t1.actorAugmentImpacts, []);
});
