/*
    The probe's smoke test. It exists because the numbers the probe prints are only worth reading if
    the real machinery underneath them is actually firing, and a rider that silently resolves to no
    damage looks exactly like a class that is worse than the other one.

        node scripts/planProbe/verify.js

    Every line here is a thing the probe's conclusions depend on. Deleted with the rest of phase 0.
*/

import { resolveActionHelper } from "../../modules/resolveActionHelper/resolveActionHelper.js";
import { injectGrants, injectStrikeRider, injectStrikeAugments } from "../../modules/classFeatures/classFeatureResolution.js";
import { actionModules } from "../../modules/actions/actionModules/actionModules.js";
import { swashbuckler, fighter, moderateFoe, WEAPONS } from "./fixtures.js";

const foe = moderateFoe();
const withPanache = () => ({ ...swashbuckler(), effects: [{ slug: "panache", value: 1, duration: { type: "manual" } }] });

const avgStrike = (label, actor, weapon, optionId) => {
    let data = weapon;
    if (optionId) data = injectStrikeRider(data, actor, { optionId });
    data = injectStrikeAugments(data, actor, [foe]);
    const res = resolveActionHelper(
        structuredClone(actor), [structuredClone(foe)], { actionData: data }, "avg", {}, {}, { round: 1, actionName: weapon.name },
    );
    const dealt = foe.stats.currentHealth - res.updatedTargetCharacters[0].stats.currentHealth;
    const parts = (data.outcomes.success.effects ?? []).map(e =>
        `${e.number?.numRolled}d${e.number?.diceRolled}+${e.number?.modifier}${e._augment ? ` (${e._augment.label})` : ""}`);
    console.log(`  ${label.padEnd(24)} ${String(dealt).padStart(3)} avg   ${parts.join(" + ")}`);
    return dealt;
};

console.log("\nStrike damage, averaged against the moderate creature");
const plain = avgStrike("rapier, no rider", swashbuckler(), WEAPONS.Rapier, null);
const precise = avgStrike("rapier, Precise Strike", withPanache(), WEAPONS.Rapier, "preciseStrike");
const finisher = avgStrike("rapier, Finisher", withPanache(), WEAPONS.Rapier, "finisher");
avgStrike("longsword, no rider", fighter(), WEAPONS.Longsword, null);
avgStrike("longsword, Vicious Swing", fighter(), WEAPONS.Longsword, "powerAttack");

console.log("\nThe riders are landing");
console.log(`  Precise Strike beats the plain Strike: ${precise > plain ? "yes" : "NO, the rider is not reaching the damage"}`);
console.log(`  the Finisher beats Precise Strike:     ${finisher > precise ? "yes" : "NO, the rider is not reaching the damage"}`);

console.log("\nDemoralize");
const demoralize = injectGrants(actionModules.Demoralize, "Demoralize", swashbuckler());
const demoralized = resolveActionHelper(
    structuredClone(swashbuckler()), [structuredClone(foe)], { actionData: demoralize }, "avg", {}, {}, { round: 1, actionName: "Demoralize" },
);
console.log(`  lands on the foe:      ${JSON.stringify(demoralized.updatedTargetCharacters[0].effects.map(e => `${e.slug} ${e.value} (${e.duration?.type})`))}`);
console.log(`  grants the braggart:   ${JSON.stringify(demoralized.updatedActiveActor.effects.map(e => e.slug))}`);

//A braggart's Demoralize should grant panache; a fighter's should not
const fighterDemoralize = injectGrants(actionModules.Demoralize, "Demoralize", fighter());
const fighterOut = resolveActionHelper(
    structuredClone(fighter()), [structuredClone(foe)], { actionData: fighterDemoralize }, "avg", {}, {}, { round: 1, actionName: "Demoralize" },
);
console.log(`  grants the fighter:    ${JSON.stringify(fighterOut.updatedActiveActor.effects.map(e => e.slug))}`);

console.log("\nFrightened costs the foe its attack");
const foeSwing = (target) => {
    const hero = swashbuckler();
    const res = resolveActionHelper(
        structuredClone(target), [structuredClone(hero)], { actionData: WEAPONS.Claw }, "avg", {}, {}, { round: 1, actionName: "Claw" },
    );
    return hero.stats.currentHealth - res.updatedTargetCharacters[0].stats.currentHealth;
};
const calm = foeSwing(foe);
const scared = foeSwing({ ...foe, effects: [{ slug: "frightened", value: 1, duration: { type: "decrement" } }] });
console.log(`  unfrightened ${calm} avg, frightened 1 ${scared} avg: ${scared < calm ? "the penalty is reaching the roll" : "NO, frightened is not being read"}`);

console.log("\nFlanking, priced as off-guard's AC penalty");
const flanked = resolveActionHelper(
    structuredClone(swashbuckler()), [structuredClone(foe)],
    { actionData: WEAPONS.Rapier }, "avg", {}, { [foe.sourceID]: { ac: { circumstance: -2 } } }, { round: 1, actionName: "Rapier" },
);
const flankedDealt = foe.stats.currentHealth - flanked.updatedTargetCharacters[0].stats.currentHealth;
console.log(`  no flank ${plain} avg, flanking ${flankedDealt} avg: ${flankedDealt > plain ? "the bonus is reaching the roll" : "NO, the defensive bonus is not being read"}`);

console.log("\nMAP");
const second = resolveActionHelper(
    structuredClone({ ...swashbuckler(), mapAttacks: 1 }), [structuredClone(foe)],
    { actionData: WEAPONS.Rapier }, "avg", {}, {}, { round: 1, actionName: "Rapier" },
);
const secondDealt = foe.stats.currentHealth - second.updatedTargetCharacters[0].stats.currentHealth;
console.log(`  first swing ${plain} avg, second ${secondDealt} avg: ${secondDealt < plain ? "the penalty is charged" : "NO, MAP is not being charged"}`);
console.log("");
