import assert from "node:assert/strict";
import { library } from "../../../modules/library/library.ts";
import { resolveActionHelper } from "../../../modules/resolveActionHelper/resolveActionHelper.ts";
import { actor, target } from "../resolveActionHelper/resolveActionHelper/fixtures.js";

const DEGREES = ["criticalSuccess", "success", "failure", "criticalFailure"];

const named = (list, name) => {
    const entry = list.find(e => e.name === name);
    assert.ok(entry, `the library has no ${name}`);
    return entry;
};

export const spell = name => named(library.spells, name);
export const weapon = name => named(library.weapons, name);

//Enough health that no spell here can empty it or fill it
export const sturdy = (overrides = {}) => {
    const base = target();
    return { ...base, stats: { ...base.stats, currentHealth: 500, maxHealth: 1000 }, ...overrides };
};

export const play = (actionData, { mode = "choose", level = 1, castRank, targets = [sturdy()], rng = null } = {}) =>
    resolveActionHelper({ ...actor(), level }, targets, { actionData, castRank }, mode, {}, {}, { round: 1, rng });

const damageIn = effects => effects.filter(e => e.type === "damage");

export const averagesOf = ({ resolvedOutcomes }) =>
    DEGREES.map(degree => damageIn(resolvedOutcomes[degree] ?? []).reduce((sum, e) => sum + e.exactValue, 0));

export const averages = (entry, options) => averagesOf(play(entry, options).pendingOutcomes[0]);

export const damageTypes = (entry) => {
    const { resolvedOutcomes } = play(entry).pendingOutcomes[0];
    return [...new Set(damageIn(Object.values(resolvedOutcomes).flat()).map(e => e.damageType.toLowerCase()))];
};

//A share of 0 rolls every damage die as a one, and 0.999 rolls its highest face
export const loaded = (d20, share = 0) => ({ for: () => ({ d20: () => d20, next: () => share }) });
