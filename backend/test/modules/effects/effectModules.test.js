import { test } from "node:test";
import assert from "node:assert/strict";
import { effectModules, offGuardEffects } from "../../../modules/effects/effectModules/effectModules.ts";
import STAT_EXPANSIONS from "../../../modules/effects/statExpansions.ts";
import { conditionResolution } from "../../../modules/resolveActionHelper/actionResolution.js";

/*
    The registry is the app's list of what a caster can actually do to a creature. A condition that is
    missing cannot be applied at all, and one declared with a stat name nothing expands to is worse:
    it applies, reads as working, and moves no number.
*/

//Every formal PF2e condition the simulator claims to cover
const PF2E_CONDITIONS = [
    "blinded", "clumsy", "confused", "controlled", "dazzled", "deafened", "doomed", "drained",
    "dying", "encumbered", "enfeebled", "fascinated", "fleeing", "frightened", "grabbed",
    "immobilized", "off-guard", "paralyzed", "prone", "quickened", "restrained", "sickened",
    "slowed", "stunned", "stupefied", "unconscious", "wounded",
];

test("effectModules: registers every PF2e condition the simulator claims to cover", () => {
    const missing = PF2E_CONDITIONS.filter(name => !effectModules[name]);
    assert.deepEqual(missing, []);
});

test("effectModules: each entry is keyed by its own name", () => {
    for (const [key, mod] of Object.entries(effectModules)) {
        assert.equal(mod.name, key, `${key} is registered under a key that is not its name`);
    }
});

test("effectModules: every affected stat expands to something, or is a real stat name", () => {
    //A typo here is silent: resolveEffects writes to a stat nothing reads
    const realStats = new Set([
        "ac", "dc", "hp", "str", "strHit", "dexHit", "speed", "perception",
        ...STAT_EXPANSIONS.checks, ...STAT_EXPANSIONS.dcs, ...STAT_EXPANSIONS.skills,
    ]);
    for (const [key, mod] of Object.entries(effectModules)) {
        //Both forms: one modifier under statModifier, or several under statModifiers
        const modifiers = mod.statModifiers ?? (mod.statModifier ? [mod.statModifier] : []);
        for (const stat of modifiers.flatMap(m => m.affectedStats ?? [])) {
            assert.ok(
                STAT_EXPANSIONS[stat] || realStats.has(stat),
                `${key} names "${stat}", which is neither an expansion key nor a stat`,
            );
        }
    }
});

test("effectModules: a module declares its modifiers one way or the other, never both", () => {
    //statResolution reads statModifiers when present, so a module with both would silently drop one
    for (const [key, mod] of Object.entries(effectModules)) {
        assert.ok(!(mod.statModifier && mod.statModifiers), `${key} declares statModifier and statModifiers`);
    }
});

test("effectModules: every condition declares a description and a default duration", () => {
    for (const [key, mod] of Object.entries(effectModules)) {
        assert.ok(mod.description?.length > 0, `${key} has no description`);
        assert.ok(mod.defaultDuration?.type, `${key} has no default duration`);
    }
});

test("effectModules: the visibility conditions gate whoever targets them, not what they can do", () => {
    //concealed is DC 5 and the two unseen ones are DC 11; a swap here silently changes every miss chance
    assert.equal(effectModules.concealed.targetFlatCheck.dc, 5);
    assert.equal(effectModules.hidden.targetFlatCheck.dc, 11);
    assert.equal(effectModules.undetected.targetFlatCheck.dc, 11);
    //dazzled and blinded work the other way round: they gate the afflicted creature's own attacks
    assert.equal(effectModules.dazzled.traitFlatCheck.dc, 5);
    assert.equal(effectModules.blinded.traitFlatCheck.dc, 11);
    assert.equal(effectModules.concealed.traitFlatCheck, undefined);
});

test("effectModules: cover is a circumstance bonus whose value is the bonus itself", () => {
    //Greater cover is +4, so a value above that would be a degree of cover PF2e does not have
    assert.equal(effectModules.cover.maxLevel, 4);
    assert.equal(effectModules.cover.statModifier.operation, "add");
    assert.equal(effectModules.cover.statModifier.bonusType, "circumstance");
    assert.equal(effectModules.cover.statModifier.fixedValue, undefined, "the value is the bonus, so nothing may override it");
});

test("effectModules: rage costs the barbarian a point of AC", () => {
    //fixedValue is what keeps the penalty at 1: the stored value is the rage damage, often 2 or more
    assert.deepEqual(effectModules.rage.statModifier, {
        bonusType: "status", affectedStats: ["ac"], operation: "subtract", fixedValue: 1,
    });
});

test("offGuardEffects: lists the conditions that carry off-guard with them", () => {
    for (const name of ["confused", "paralyzed", "unconscious", "dying", "prone", "grabbed", "restrained"]) {
        assert.ok(offGuardEffects.includes(name), `${name} should feed off-guard`);
    }
    assert.ok(!offGuardEffects.includes("blinded"), "blinded hides the world from you, it does not expose you");
    //Being hidden makes the other creature off-guard to you, which is the opposite of this list
    assert.ok(!offGuardEffects.includes("hidden"), "hidden protects the creature that has it");
    assert.ok(!offGuardEffects.includes("undetected"));
});

test("conditionResolution: a mental immunity blocks the mind-affecting conditions", () => {
    const char = { id: 1, effects: [], immunities: ["mental"], stats: { currentHealth: 50 } };
    for (const condition of ["stupefied", "confused", "fascinated", "controlled"]) {
        const [out] = conditionResolution([char], { type: "addCondition", condition, adjustBy: 2 });
        assert.ok(!out.effects.some(e => e.slug === condition), `${condition} should be blocked by mental immunity`);
    }
});

test("conditionResolution: a valued condition is clamped to the level its module allows", () => {
    const char = { id: 1, effects: [], immunities: [], stats: { currentHealth: 50 } };
    //dying 4 is death, so nothing can apply dying 6
    const [dying] = conditionResolution([char], { type: "addCondition", condition: "dying", adjustBy: 6 });
    assert.equal(dying.effects.find(e => e.slug === "dying").value, 4);
    //binary conditions hold a level of 1 however hard they are applied
    const [blinded] = conditionResolution([char], { type: "addCondition", condition: "blinded", adjustBy: 3 });
    assert.equal(blinded.effects.find(e => e.slug === "blinded").value, 1);
});
