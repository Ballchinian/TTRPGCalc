/*
    What twenty thousand resolves cost, isolated from the loop around them.

    The probe's own timing includes its structuredClones, its select scan and its record keeping, and
    those are throwaway code whose cost says nothing about the real engine. This times the part that
    will still be there: resolveActionHelper with lite on, which is the hot call planMode phase 5 has
    to fit inside one request.

        node scripts/planProbe/bench.js

    It also times the same call without lite, because the difference is the whole reason the flag
    exists and nothing in the repo has ever measured it.
*/

import { resolveActionHelper } from "../../modules/resolveActionHelper/resolveActionHelper.js";
import { injectStrikeAugments } from "../../modules/classFeatures/classFeatureResolution.js";
import { fighter, moderateFoe, WEAPONS } from "./fixtures.js";

const RESOLVES = 20000;

const actor = fighter();
const foe = moderateFoe();
const weapon = injectStrikeAugments(WEAPONS.Longsword, actor, [foe]);

function time(label, options) {
    //One pass first, so the compiler has seen the shapes before the clock starts
    resolveActionHelper(structuredClone(actor), [structuredClone(foe)], { actionData: weapon }, "luck", {}, {}, options);

    const started = process.hrtime.bigint();
    for (let i = 0; i < RESOLVES; i++) {
        resolveActionHelper(
            structuredClone(actor), [structuredClone(foe)], { actionData: weapon }, "luck", {}, {},
            { ...options, round: 1, actionName: "Longsword" },
        );
    }
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`  ${label.padEnd(28)} ${ms.toFixed(0).padStart(6)} ms   ${(RESOLVES / (ms / 1000)).toFixed(0).padStart(7)} a second`);
    return ms;
}

console.log(`\n${RESOLVES} resolves of one Strike\n${"-".repeat(30)}`);
const lite = time("lite (the loop's call)", { lite: true });
const full = time("full log and stats", {});
console.log("");
console.log(`  lite is ${(full / lite).toFixed(1)}x faster, so the flag is worth its comment`);
console.log(`  a 1000 run scenario of a 20 action fight costs about ${(lite / 1000).toFixed(1)} s of resolver time`);
console.log("");
