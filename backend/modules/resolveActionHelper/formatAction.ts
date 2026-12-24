import { actionModules } from "../actions/actionModules/actionModules.ts";
import { buildTraitProfile, type TraitProfile } from "../actions/traitModules/traitModules.ts";
import { PATHFINDER_RULES, type HouseRules } from "../../data/houseRules.ts";
import { getStat } from "../../utility/statAccess.ts";
import { withHeightening, heighteningSteps, resolveCastRank } from "../actions/heightening.ts";
import { PURPOSES, rollD20, slotOf } from "../encounter/rng.ts";
import { attackAdjustment, attackRoll, withCriticalDamage } from "./attackRules.ts";
import { withDamageTraits } from "./damageTraits.ts";
import { rollEntry } from "./rollEntries.ts";
import { isSpell } from "./spellResistance.ts";
import { targetRolls } from "./targetRolls.ts";
import type { Check, PreparedAction } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { ActionEntry, AutomaticEntry, DiceMode, ResolvableAction, ResolveOptions } from "../../types/resolution.ts";

interface Resolving {
    action: PreparedAction;
    actor: Combatant;
    targets: Combatant[];
    diceMode: DiceMode;
    castRank: number | null;
    rng: ResolveOptions["rng"];
    houseRules: HouseRules;
}

interface Formatted {
    entries: ActionEntry[];
    newMapAttacks: number | null;
}

const SAVE_STATS = new Set<string>(["fortitude", "reflex", "will", "perception"]);

export const targetRollsSave = ({ reverseOutcome, targetStat }: Check) => reverseOutcome ?? SAVE_STATS.has(targetStat);

//PF2e: the multiple attack penalty stops growing at the third attack
const MAX_MAP_ATTACKS = 2;

function automaticEntries({ action, actor, targets, diceMode, castRank, rng }: Resolving): AutomaticEntry[] {
    const effects = (action.effects ?? action.outcomes?.success?.effects ?? []).map(e => (
        "preRollAttack" in e && e.preRollAttack && diceMode === "luck"
            ? { ...e, carry: { preRolledAttack: rollD20(rng?.for(slotOf(actor), PURPOSES.ATTACK)) } }
            : e));
    return (targets.length > 0 ? targets : [actor]).map(({ id, name }) => ({
        id, name, actionType: "automatic", effects: effects.map(e => ({ ...e })), activeActorName: actor.name, actionName: action.name ?? "?",
        ...(castRank !== null && { castRank }),
        ...(isSpell(action) && { fromSpell: true }),
    }));
}

function mapAttacksAfter({ mapAttacks = 0 }: Combatant, { mapCost }: PreparedAction, { countsAsAttack }: TraitProfile) {
    if (!countsAsAttack) return null;
    return Math.min(mapAttacks + Math.max(1, Math.trunc(mapCost ?? 1)), MAX_MAP_ATTACKS);
}

//Each kind of roll draws on its own stream, so leaving out a Demoralize does not change the attack rolls after it
const purposeOf = ({ category }: PreparedAction) => {
    if (category === "weapon") return PURPOSES.ATTACK;
    return category === "spell" ? PURPOSES.SPELL_ATTACK : PURPOSES.SKILL;
};

function rolledEntries({ action, actor, targets, diceMode, castRank, rng, houseRules }: Resolving): Formatted {
    const { check } = action;
    if (!check) throw new TypeError(`${action.name} is rolled but names no check`);

    const isSave = targetRollsSave(check);
    const profile = buildTraitProfile(action.traits, action.group);
    const rules = check.targetStat === "ac" ? houseRules : PATHFINDER_RULES;
    const withTraits = withDamageTraits(action, profile, { str: getStat(actor.stats, "str") ?? 0, mapIndex: actor.mapAttacks ?? 0 });
    const rolled = {
        action: withCriticalDamage(withTraits, rules),
        d20: attackRoll(rules),
        actor, diceMode, isSave, castRank, rng: rng ?? null,
        critThreshold: profile.critThreshold,
        incapacitation: profile.incapacitation,
        purpose: purposeOf(action),
    };
    return {
        entries: targetRolls(actor, targets, { action, check, isSave, profile })
            .map(roll => rollEntry(roll, { ...rolled, rollAdjust: attackAdjustment(profile, rules, actor, roll.target) })),
        newMapAttacks: mapAttacksAfter(actor, action, profile),
    };
}

export const formatAction = (
    diceMode: DiceMode, actor: Combatant, targets: Combatant[], { actionData, castRank: chosenRank }: ResolvableAction,
    { rng, houseRules = PATHFINDER_RULES }: ResolveOptions = {},
): Formatted => {
    const module: PreparedAction | undefined = typeof actionData === "string" ? actionModules[actionData] : actionData;
    if (!module) {
        console.error("Unregistered action:", actionData);
        return { entries: [], newMapAttacks: null };
    }
    const castRank = module.category === "spell" ? resolveCastRank(module, chosenRank, actor.level) : null;
    const action = castRank === null ? module : withHeightening(module, heighteningSteps(module, castRank));
    const resolving = { action, actor, targets, diceMode, castRank, rng, houseRules };

    switch (action.type) {
        case "automatic": return { entries: automaticEntries(resolving), newMapAttacks: null };
        case "roll": return rolledEntries(resolving);
        default:
            console.error("Unregistered actionType:", module.type);
            return { entries: [], newMapAttacks: null };
    }
};
