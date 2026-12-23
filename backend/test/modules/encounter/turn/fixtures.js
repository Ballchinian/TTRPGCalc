import { endTurn, endRound } from "../../../../modules/encounter/turn.ts";

export const character = (overrides = {}) => ({
    id: "c1", sourceID: "src-1", name: "Goblin", side: "foe", level: 3,
    effects: [], offGuardSources: [], mapAttacks: 0, spentRiders: [], turnEndedRound: null,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    resistances: [], weaknesses: [], immunities: [],
    ...overrides,
});

export const hero = (overrides = {}) => character({ id: "h1", name: "Valeros", side: "hero", ...overrides });
export const foe = (overrides = {}) => character({ id: "f1", ...overrides });

export const burning = (value = 5, dc) => ({
    slug: "persistent fire", value, damageType: "fire",
    duration: { type: "flatCheck", ...(dc ? { dc } : {}) },
});

export const scared = (value = 3) => ({ slug: "frightened", value, duration: { type: "decrement" } });
export const fixedRng = (face) => ({ for: () => ({ d20: () => face, next: () => (face - 1) / 20, int: () => face }) });
export const ALWAYS_FAILS = fixedRng(1);
export const ALWAYS_RECOVERS = fixedRng(20);
export const find = (combatants, id) => combatants.find(c => c.id === id);
export const hpOf = (combatants, id) => find(combatants, id).stats.currentHealth;

export const turnEnd = (combatants, opts = {}) =>
    endTurn({ combatants, round: 1, actorId: "h1", rng: ALWAYS_FAILS, ...opts });

export const roundEnd = (combatants, opts = {}) =>
    endRound({ combatants, round: 1, rng: ALWAYS_FAILS, ...opts });
