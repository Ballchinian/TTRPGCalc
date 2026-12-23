import { effectModules } from "../effects/effectModules/effectModules.js";
import { resolveDiceAmount } from "../../utility/diceUtils.js";
import { buildConditionSource, resolveConditionSource } from "../../utility/conditionSource.js";

/*
    A damage instance's category is immunity-checked alongside its type: a creature immune to
    precision damage takes none of a sneak attack, a precision hunter's edge or a Precise Strike,
    whatever physical type those instances happen to carry. Categories are not resisted, only
    ignored outright, which is how PF2e writes them.
*/
const immuneTo = (char, name) => !!name && (char.immunities ?? []).some(i => i.toLowerCase() === name.toLowerCase());

//PF2e priority: immunity beats resistance, weakness stacks on top of resistance
export function applyDamageModifiers(rawDamage, damageType, char, category = null) {
    if (rawDamage <= 0) return rawDamage;
    if (immuneTo(char, category)) return 0;
    if (!damageType) return rawDamage;
    const type = damageType.toLowerCase();
    if (immuneTo(char, type)) return 0;
    const res = (char.resistances ?? []).find(r => r.damageType.toLowerCase() === type);
    const wk = (char.weaknesses ?? []).find(w => w.damageType.toLowerCase() === type);
    //PF2e applies weakness then resistance, clamping the total at 0 only at the end
    let damage = rawDamage;
    if (wk) damage += wk.value;
    if (res) damage -= res.value;
    return Math.max(0, damage);
}

//Returns modifier entries that were applied, for display in the damage type chip
export function getDamageModInfo(rawDamage, damageType, char, category = null) {
    if (rawDamage <= 0) return [];
    if (immuneTo(char, category)) return [{ kind: "immunity", delta: -rawDamage }];
    if (!damageType) return [];
    const type = damageType.toLowerCase();
    if (immuneTo(char, type)) {
        return [{ kind: "immunity", delta: -rawDamage }];
    }
    const res = (char.resistances ?? []).find(r => r.damageType.toLowerCase() === type);
    const wk = (char.weaknesses ?? []).find(w => w.damageType.toLowerCase() === type);
    const mods = [];
    if (res) mods.push({ kind: "resistance", value: res.value, delta: -Math.min(rawDamage, res.value) });
    if (wk) mods.push({ kind: "weakness", value: wk.value, delta: wk.value });
    return mods;
}

/*
    PF2e resists a damage instance, not a damage effect. A Strike that lands its weapon dice, a deadly
    or fatal die and a crit spec's bonus deals one instance of that damage type, and the target's
    resistance comes off the total once - not once per die the engine happens to model separately.
    The effects still arrive one at a time, so this hands out each instance's weakness and resistance
    across the effects that share it, carrying whatever an effect could not absorb to the next. The
    running total lands on exactly max(0, raw + weakness - resistance), which is what one call to
    applyDamageModifiers over the summed instance would have given.

    An instance is (groupKey, damage type). Luck and choose resolve one outcome, so groupKey is
    constant and every effect of a type shares an instance. Avg weighs each outcome separately, so it
    keys by outcome and scales the budget by that outcome's chance - exact, because
    max(0, c*raw - c*res) is c * max(0, raw - res) for any chance c >= 0.
*/
export function createDamageBudget(char) {
    const instances = new Map();
    return function applyToInstance(rawDamage, damageType, category, groupKey = "", scale = 1) {
        if (rawDamage <= 0) return { value: rawDamage, mods: [] };
        if (immuneTo(char, category)) return { value: 0, mods: [{ kind: "immunity", delta: -rawDamage }] };
        if (!damageType) return { value: rawDamage, mods: [] };
        const type = damageType.toLowerCase();
        if (immuneTo(char, type)) return { value: 0, mods: [{ kind: "immunity", delta: -rawDamage }] };

        const key = `${groupKey}|${type}`;
        let budget = instances.get(key);
        if (!budget) {
            const res = (char?.resistances ?? []).find(r => r.damageType.toLowerCase() === type);
            const wk = (char?.weaknesses ?? []).find(w => w.damageType.toLowerCase() === type);
            budget = { weakness: (wk?.value ?? 0) * scale, resistance: (res?.value ?? 0) * scale, resistanceValue: res?.value ?? 0, weaknessValue: wk?.value ?? 0 };
            instances.set(key, budget);
        }
        const mods = [];
        //Weakness lands on the first effect of the instance; which one it is does not move the total
        let damage = rawDamage;
        if (budget.weakness > 0) {
            damage += budget.weakness;
            mods.push({ kind: "weakness", value: budget.weaknessValue, delta: budget.weakness });
            budget.weakness = 0;
        }
        const absorbed = Math.min(damage, budget.resistance);
        if (absorbed > 0) {
            damage -= absorbed;
            budget.resistance -= absorbed;
            mods.push({ kind: "resistance", value: budget.resistanceValue, delta: -absorbed });
        }
        return { value: Math.max(0, damage), mods };
    };
}

//PF2e condition hierarchy: keys cover the listed conditions (less severe and redundant)
export const CONDITION_COVERS = {
    restrained: ["grabbed", "immobilized"],
    grabbed: ["immobilized"],
    blinded: ["dazzled"],
};

//True if a more severe condition already makes `name` redundant
export function isCoveredByHigher(name, effects) {
    return Object.entries(CONDITION_COVERS).some(
        ([superior, covered]) => covered.includes(name) && effects.some(e => e.slug === superior)
    );
}

//Names of conditions superseded (and removed) when `name` is applied
export const supersededBy = name => CONDITION_COVERS[name] ?? [];

//Conditions whose application can be blocked by a trait immunity (e.g. immunity to "fear" blocks
//frightened). A creature immune to the condition's own slug is always blocked too.
const CONDITION_TRAITS = {
    frightened: ["fear", "emotion", "mental"],
    fleeing: ["fear", "emotion", "mental"],
    confused: ["emotion", "mental"],
    stupefied: ["mental"],
    fascinated: ["emotion", "mental"],
    controlled: ["mental"],
};

//True if the creature is immune to a condition (by the condition's slug or a relevant trait)
export function isImmuneToCondition(char, slug) {
    const imm = (char.immunities ?? []).map(i => String(i).toLowerCase());
    if (imm.includes(slug)) return true;
    return (CONDITION_TRAITS[slug] ?? []).some(t => imm.includes(t));
}

/*
    Durations that end on the applier's turn need to know whose turn that is and which round they
    started in. The stored action only names the type, so the clock is stamped on at application time
    from the same provenance the condition source uses.
*/
const ACTOR_CLOCK_DURATIONS = new Set(["endOfNextTurn", "startOfNextTurn", "sustained"]);

/*
    What the condition defends itself with when someone tries to counteract it: the rank it was cast
    at and the caster's spell DC. Only a spell records this, because only a spell has a rank, and a
    condition applied any other way is left for the player to name a DC for at counteract time.
*/
const counteractDefence = (provenance) =>
    provenance?.castRank ? { rank: provenance.castRank, dc: provenance.casterDC ?? null } : undefined;

function stampActorClock(duration, provenance) {
    if (!ACTOR_CLOCK_DURATIONS.has(duration?.type) || !provenance?.actor) return duration;
    return {
        ...duration,
        actorId: duration.actorId ?? provenance.actor.id,
        actorName: duration.actorName ?? provenance.actor.name,
        appliedRound: duration.appliedRound ?? provenance.round ?? 1,
    };
}

export const damageResolution = (characters, actionInfo) => {
    return characters.map(character => {
        const raw = resolveDiceAmount(actionInfo.number, actionInfo);
        const damage = applyDamageModifiers(raw, actionInfo.damageType, character, actionInfo.category);
        return { ...character, stats: { ...character.stats, currentHealth: Math.max(0, character.stats.currentHealth - damage) } };
    });
};

export const healingResolution = (characters, actionInfo) => {
    return characters.map(character => {
        const healing = resolveDiceAmount(actionInfo.number, actionInfo);
        const maxHealth = character.stats.maxHealth ?? character.stats.attributes?.hp ?? 0;
        return { ...character, stats: { ...character.stats, currentHealth: Math.min(maxHealth, Math.max(0, character.stats.currentHealth + healing)) } };
    });
};

/*
    A condition aimed at one creature rather than at everyone: Feint leaves the target off-guard to
    the feinter alone. The action cannot name an id, so it says "opponent" and the creature on the
    other side of this action is filled in here. Absent means the condition faces the whole room.
*/
const oneSidedAgainst = (actionInfo, provenance) =>
    (actionInfo.against === "opponent" && provenance?.opponentId) ? { against: [provenance.opponentId] } : null;

//Fields an action pins to the condition it applies, kept verbatim so the resolver can read them
//back off the stored effect later (Feint's off-guard, spent by the attack it was bought for).
export const CONDITION_PASSTHROUGH = ["consumedByIncomingStrike", "endsOnObviousAction"];
const pinnedFields = (actionInfo) =>
    Object.fromEntries(CONDITION_PASSTHROUGH.filter(k => actionInfo[k] != null).map(k => [k, actionInfo[k]]));

//The level a condition lands at, held to the cap its module defines
export function conditionLevel(slug, level = 1) {
    const cap = effectModules[slug]?.maxLevel;
    return cap != null && cap !== "infinite" ? Math.min(level, cap) : level;
}

//provenance: { actor, round, actionName } stamped onto anything this applies, for recap attribution
export const conditionResolution = (characters, actionInfo, provenance = {}) => {
    if (!actionInfo.condition || typeof actionInfo.condition !== "string") {
        console.error("conditionResolution: missing or invalid condition name", actionInfo);
        return characters;
    }
    return characters.map(character => {
        const actionName = actionInfo.condition.toLowerCase();
        const mod = effectModules[actionName];
        const condLevel = conditionLevel(actionName, actionInfo.adjustBy ?? 1);
        //Prefer the action's own duration over the module default
        const duration = stampActorClock(actionInfo.duration ?? mod?.defaultDuration ?? { type: "manual" }, provenance);

        let effects = character.effects ?? [];
        if (actionInfo.type === "addCondition") {
            //A derived condition (the off-guard of being unseen) never blocks or merges with a real
            //application: the real one replaces it, and the derived one is dropped either way.
            effects = effects.filter(e => !(e._derived && e.slug === actionName));
            //Skip if the creature is immune to this condition (by slug or a trait like fear/mental)
            if (isImmuneToCondition(character, actionName)) return character;
            //Skip if a more severe condition already covers this one
            if (isCoveredByHigher(actionName, effects)) return character;
            //Remove less-severe conditions that this one supersedes
            const toRemove = new Set(supersededBy(actionName));
            if (toRemove.size) effects = effects.filter(e => !toRemove.has(e.slug));

            const existingEffect = effects.find(e => e.slug === actionName);
            if (existingEffect) {
                //Apply highest level; always refresh duration (PF2e: reapplication refreshes duration)
                const newLevel = Math.max(existingEffect.value, condLevel);
                const source = resolveConditionSource(existingEffect, condLevel, actionName, provenance);
                effects = effects.map(e => e.slug === actionName ? { ...e, value: newLevel, duration, source } : e);
            } else {
                if (!mod) {
                    console.error(`Unknown effect module: ${actionName}`);
                    return { ...character, effects };
                }
                const counteract = counteractDefence(provenance);
                effects = [...effects, {
                    slug: actionName, value: condLevel, description: mod.description, duration,
                    source: buildConditionSource(actionName, provenance),
                    ...(counteract && { counteract }),
                    ...(oneSidedAgainst(actionInfo, provenance) ?? {}),
                    ...pinnedFields(actionInfo),
                    //Anything the action wants kept on the condition itself (a pre-rolled d20)
                    ...(actionInfo.carry && typeof actionInfo.carry === "object" ? actionInfo.carry : {}),
                }];
            }
        } else {
            effects = effects.filter(e => e.slug !== actionName);
        }
        return { ...character, effects };
    });
};
