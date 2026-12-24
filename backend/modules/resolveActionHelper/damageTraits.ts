import { GRIP_ONE_HAND, GRIP_TWO_HANDS, type TraitProfile } from "../actions/traitModules/traitModules.ts";
import { parseDiceString, type Dice } from "../../utility/diceUtils.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import { OUTCOME_KEYS, type Outcome } from "../../data/outcomeDefs.ts";
import type { ActionEffect, DamageEffect, PreparedAction, TraitData } from "../../types/action.ts";

interface Attacker {
    str: number;
    mapIndex: number;
}

type Die = number | null;

//PF2e: propulsive adds half of a positive Strength modifier but all of a negative one
function strToDamage(strMod: number, { ranged, thrown, propulsive }: TraitProfile): number {
    if (!ranged || thrown) return strMod;
    if (propulsive) return strMod >= 0 ? Math.floor(strMod / 2) : strMod;
    return 0;
}

const patchEffects = (
    action: PreparedAction, patch: (effects: ActionEffect[]) => ActionEffect[], keys: readonly Outcome[] = OUTCOME_KEYS,
): PreparedAction => ({
    ...action,
    outcomes: mapOutcomes(action.outcomes, (outcome, key) =>
        (keys.includes(key) ? { ...outcome, effects: patch(outcome?.effects ?? []) } : outcome)),
});

//PF2e: persistent damage takes no ability modifier
function withStrMod(action: PreparedAction, strMod: number): PreparedAction {
    if (!strMod) return action;
    return patchEffects(action, effects => effects.map(e =>
        (e.type !== "damage" || e._critSpec || e._classRider || e.category === "persistent") ? e : { ...e, number: { ...e.number, modifier: (e.number?.modifier ?? 0) + strMod } }
    ));
}

function withStriking(action: PreparedAction): PreparedAction {
    const extra = action.striking || 0;
    if (!extra) return action;
    return patchEffects(action, effects => effects.map(e =>
        (e.type !== "damage" || e._critSpec || e._classRider) ? e : { ...e, number: { ...e.number, numRolled: (e.number?.numRolled ?? 0) + extra } }
    ));
}

const isWeaponDamage = (e: ActionEffect): e is DamageEffect => e.type === "damage" && !e._critSpec && !e._classRider && !e._critBonusDie && e.category !== "persistent";

const primaryDamage = (action: PreparedAction) => (action.outcomes?.success?.effects ?? []).find(isWeaponDamage);

const patchWeaponDamage = (action: PreparedAction, patch: (number: Dice) => Partial<Dice>, keys?: Outcome[]) =>
    patchEffects(action, effects => effects.map(e => isWeaponDamage(e) ? { ...e, number: { ...e.number, ...patch(e.number) } } : e), keys);

const withDie = (action: PreparedAction, die: Die) => (die ? patchWeaponDamage(action, () => ({ diceRolled: die })) : action);

const addPerDie = (action: PreparedAction, perDie: number) =>
    patchWeaponDamage(action, number => ({ modifier: (number?.modifier ?? 0) + perDie * (number?.numRolled ?? 0) }));

//PF2e: a jousting weapon rolls the trait's die when a rider holds it in one hand
function gripDie({ twoHandDie, joustingDie, storedGrip }: TraitProfile, grip = storedGrip): Die {
    if (grip === GRIP_TWO_HANDS) return twoHandDie;
    return grip === GRIP_ONE_HAND ? joustingDie : null;
}

//PF2e: the extra die is added after the doubling, so its multiplier stays at 1
function appendCritDie(action: PreparedAction, die: number, numRolled: number): PreparedAction {
    const primary = primaryDamage(action);
    if (!primary) return action;
    const critDie: DamageEffect = {
        type: "damage", damageType: primary.damageType, multiplier: 1, _critBonusDie: true,
        number: { numRolled, diceRolled: die, modifier: 0 },
    };
    const crit = action.outcomes?.criticalSuccess;
    return { ...action, outcomes: { ...action.outcomes, criticalSuccess: { ...crit, effects: [...(crit?.effects ?? []), critDie] } } };
}

//PF2e: unlike deadly, fatal adds one die however many striking runes the weapon has
function withFatal(action: PreparedAction, die: Die): PreparedAction {
    if (!die) return action;
    return appendCritDie(patchWeaponDamage(action, () => ({ diceRolled: die }), ["criticalSuccess"]), die, 1);
}

//PF2e: deadly adds two dice with a greater striking rune and three with a major one
const withDeadly = (action: PreparedAction, die: Die) => (die ? appendCritDie(action, die, Math.max(1, action.striking || 0)) : action);

//PF2e: dice from a striking rune count towards forceful, so this runs after them
function withForceful(action: PreparedAction, forceful: boolean, mapIndex: number): PreparedAction {
    if (!forceful || mapIndex < 1) return action;
    return addPerDie(action, mapIndex === 1 ? 1 : 2);
}

//Nothing tracks position, so `movedBeforeStrike` is the player's own answer
const withJousting = (action: PreparedAction, die: Die) => (die && action.movedBeforeStrike ? addPerDie(action, 1) : action);

function withElementalDamage(action: PreparedAction, elementalDamage: TraitData | undefined): PreparedAction {
    const number = elementalDamage ? parseDiceString(elementalDamage.diceRolled) : null;
    if (!number) return action;
    return patchEffects(action, effects => [...effects, { type: "damage", damageType: elementalDamage?.element, number }]);
}

function withWeaponTraits(action: PreparedAction, profile: TraitProfile, { str, mapIndex }: Attacker): PreparedAction {
    //Weapons saved before the grip was asked for store their own
    const twoHanded = (action.grip ?? profile.storedGrip) === GRIP_TWO_HANDS;
    //PF2e: fatal aim counts only in two hands
    const fatalDie = profile.fatalDie ?? (twoHanded ? profile.fatalAimDie : null);
    const withDice = withDie(withStriking(withStrMod(action, strToDamage(str, profile))), gripDie(profile, action.grip));
    const withCritTraits = withDeadly(withFatal(withDice, fatalDie), profile.deadlyDie);
    return withJousting(withForceful(withCritTraits, profile.forceful, mapIndex), profile.joustingDie);
}

export const withDamageTraits = (action: PreparedAction, profile: TraitProfile, attacker: Attacker) => withElementalDamage(
    action.category === "weapon" ? withWeaponTraits(action, profile, attacker) : action,
    profile.elementalDamage,
);
