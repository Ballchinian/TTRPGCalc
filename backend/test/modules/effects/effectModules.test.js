import { test } from "node:test";
import assert from "node:assert/strict";
import { effectModules, offGuardEffects } from "../../../modules/effects/effectModules/effectModules.ts";
import STAT_EXPANSIONS from "../../../modules/effects/statExpansions.ts";
import applyStatChanges from "../../../modules/resolveActionHelper/statResolution.ts";
import { conditionResolution } from "../../../modules/resolveActionHelper/actionResolution.ts";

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
    const realStats = new Set([
        "ac", "dc", "hp", "str", "strHit", "dexHit", "speed", "perception",
        ...STAT_EXPANSIONS.checks, ...STAT_EXPANSIONS.dcs, ...STAT_EXPANSIONS.skills,
    ]);
    for (const [key, mod] of Object.entries(effectModules)) {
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
    assert.equal(effectModules.concealed.targetFlatCheck.dc, 5);
    assert.equal(effectModules.hidden.targetFlatCheck.dc, 11);
    assert.equal(effectModules.undetected.targetFlatCheck.dc, 11);
    assert.equal(effectModules.dazzled.traitFlatCheck.dc, 5);
    assert.equal(effectModules.blinded.traitFlatCheck.dc, 11);
    assert.equal(effectModules.concealed.traitFlatCheck, undefined);
});

test("effectModules: cover is a circumstance bonus whose value is the bonus itself", () => {
    //PF2e: greater cover is +4, and no degree of cover is higher
    assert.equal(effectModules.cover.maxLevel, 4);
    assert.equal(effectModules.cover.statModifier.operation, "add");
    assert.equal(effectModules.cover.statModifier.bonusType, "circumstance");
    assert.equal(effectModules.cover.statModifier.fixedValue, undefined, "the value is the bonus, so nothing may override it");
});

test("effectModules: rage leaves the barbarian's AC alone", () => {
    //Player Core 2 lists extra melee damage, temporary HP and a limit on concentrate actions, and no penalty
    const raging = { stats: { attributes: { ac: 18 } }, effects: [{ slug: "rage", value: 2 }] };
    assert.equal(applyStatChanges({}, raging).stats.attributes.ac, 18);
});

test("offGuardEffects: lists the conditions that carry off-guard with them", () => {
    for (const name of ["confused", "paralyzed", "unconscious", "dying", "prone", "grabbed", "restrained"]) {
        assert.ok(offGuardEffects.includes(name), `${name} should feed off-guard`);
    }
    assert.ok(!offGuardEffects.includes("blinded"), "blinded hides the world from you, it does not expose you");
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
    //PF2e: dying 4 is death
    const [dying] = conditionResolution([char], { type: "addCondition", condition: "dying", adjustBy: 6 });
    assert.equal(dying.effects.find(e => e.slug === "dying").value, 4);
    const [blinded] = conditionResolution([char], { type: "addCondition", condition: "blinded", adjustBy: 3 });
    assert.equal(blinded.effects.find(e => e.slug === "blinded").value, 1);
});

test("effectModules: only frightened wears off by itself", () => {
    const wearsOff = PF2E_CONDITIONS.filter(name => effectModules[name].defaultDuration.type === "decrement");
    assert.deepEqual(wearsOff, ["frightened"]);
});
