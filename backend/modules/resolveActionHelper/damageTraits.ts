import { GRIP_TWO_HANDS, type TraitProfile } from "../actions/traitModules/traitModules.ts";
import { parseDiceString, type Dice } from "../../utility/diceUtils.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import { OUTCOME_KEYS, type Outcome } from "../../data/outcomeDefs.ts";
import type { ActionEffect, DamageEffect, PreparedAction, TraitData } from "../../types/action.ts";

//What the attacker brings to the damage: their Strength, and how many attacks they have already made
interface Attacker {
    str: number;
    mapIndex: number;
}

type Die = number | null;

const HIT_KEYS: Outcome[] = ["success", "criticalSuccess"];

/*
    How much of a Strength modifier reaches a weapon's damage. Melee takes all of it, thrown takes
    all of it on a ranged Strike, propulsive takes half of a positive modifier but the whole of a
    negative one, and every other ranged weapon takes none.
*/
function strToDamage(strMod: number, { ranged, thrown, propulsive }: TraitProfile): number {
    if (!ranged || thrown) return strMod;
    if (propulsive) return strMod >= 0 ? Math.floor(strMod / 2) : strMod;
    return 0;
}

//Rewrites the effects of the named outcomes and leaves the other outcomes alone
const patchEffects = (
    action: PreparedAction, patch: (effects: ActionEffect[]) => ActionEffect[], keys: readonly Outcome[] = OUTCOME_KEYS,
): PreparedAction => ({
    ...action,
    outcomes: mapOutcomes(action.outcomes, (outcome, key) =>
        (keys.includes(key) ? { ...outcome, effects: patch(outcome?.effects ?? []) } : outcome)),
});

//Persistent damage takes no ability modifier in PF2e, and the condition would carry the inflated
//value for its whole duration.
function withStrMod(action: PreparedAction, strMod: number): PreparedAction {
    if (!strMod) return action;
    return patchEffects(action, effects => effects.map(e =>
        (e.type !== "damage" || e._critSpec || e._classRider || e.category === "persistent") ? e : { ...e, number: { ...e.number, modifier: (e.number?.modifier ?? 0) + strMod } }
    ));
}

//Striking rune: that many extra weapon damage dice of the same size on top of the listed damage
function withStriking(action: PreparedAction): PreparedAction {
    const extra = action.striking || 0;
    if (!extra) return action;
    return patchEffects(action, effects => effects.map(e =>
        (e.type !== "damage" || e._critSpec || e._classRider) ? e : { ...e, number: { ...e.number, numRolled: (e.number?.numRolled ?? 0) + extra } }
    ));
}

/*
    The weapon's own damage dice, as opposed to a crit-spec effect, a class rider, an elemental
    rider, or the undoubled die deadly and fatal hang off a critical hit. The die-size and per-die
    traits below all read and rewrite these.
*/
const isWeaponDamage = (e: ActionEffect): e is DamageEffect => e.type === "damage" && !e._critSpec && !e._classRider && !e._critBonusDie && e.category !== "persistent";

const primaryDamage = (action: PreparedAction) => (action.outcomes?.success?.effects ?? []).find(isWeaponDamage);

const patchWeaponDamage = (action: PreparedAction, patch: (number: Dice) => Partial<Dice>, keys?: Outcome[]) =>
    patchEffects(action, effects => effects.map(e => isWeaponDamage(e) ? { ...e, number: { ...e.number, ...patch(e.number) } } : e), keys);

//two-hand: the listed die replaces the weapon's own, but only on a Strike made with both hands
const withTwoHand = (action: PreparedAction, die: Die, twoHanded: boolean) =>
    (die && twoHanded ? patchWeaponDamage(action, () => ({ diceRolled: die })) : action);

/*
    deadly and fatal both hang dice of their own size off a critical hit, rolled after the
    doubling, so the appended effect carries a multiplier of 1 rather than the outcome's 2. It
    takes no Strength: the modifier belongs to the weapon's own dice, which are doubled without
    it. Marked so the per-die traits that run afterwards read the weapon's dice and not this one.
*/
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

/*
    fatal: on a critical hit the weapon's damage dice all become the listed size, and one more die
    of that size joins the roll after the doubling. The trait's own wording omits the sentence
    deadly ends on - "added after the damage is doubled" - but the extra die stands on the same
    footing, and only the dice the weapon already rolls are doubled. Unlike deadly, the count
    stays at one however many striking runes the weapon carries.
*/
function withFatal(action: PreparedAction, die: Die): PreparedAction {
    if (!die) return action;
    return appendCritDie(patchWeaponDamage(action, () => ({ diceRolled: die }), ["criticalSuccess"]), die, 1);
}

/*
    deadly: a critical hit adds a die of the listed size. A greater striking rune makes it two of
    those dice and a major striking rune three; a plain striking rune leaves it at one.
*/
const withDeadly = (action: PreparedAction, die: Die) => (die ? appendCritDie(action, die, Math.max(1, action.striking || 0)) : action);

/*
    forceful: a circumstance bonus to damage equal to the weapon's damage dice on the second
    Strike of a turn, and double that on the third and after. Counted after the striking rune,
    because its dice count towards the bonus.
*/
function withForceful(action: PreparedAction, forceful: boolean, mapIndex: number): PreparedAction {
    if (!forceful || mapIndex < 1) return action;
    const perDie = mapIndex === 1 ? 1 : 2;
    return patchWeaponDamage(action, number => ({ modifier: (number?.modifier ?? 0) + perDie * (number?.numRolled ?? 0) }));
}

/*
    jousting: one more damage die of the listed size when the Strike follows at least 10 feet of
    movement. Nothing tracks position, so `movedBeforeStrike` is the answer the attacker gave at
    confirm time. Appended rather than folded into the weapon's dice, because the size is its own,
    and left without a multiplier so the outcome table doubles it on a critical. Only the two hit
    outcomes carry it: a miss deals none of it, and listing it there is noise in the log.
*/
function withJousting(action: PreparedAction, die: Die): PreparedAction {
    const primary = primaryDamage(action);
    if (!die || !action.movedBeforeStrike || !primary) return action;
    const joustEffect: DamageEffect = {
        type: "damage", damageType: primary.damageType,
        number: { numRolled: 1, diceRolled: die, modifier: 0 },
    };
    return patchEffects(action, effects => [...effects, joustEffect], HIT_KEYS);
}

//Added to every outcome with no multiplier, so the outcome table (2* crit, 1* hit, 0* miss) governs it
function withElementalDamage(action: PreparedAction, elementalDamage: TraitData | undefined): PreparedAction {
    const number = elementalDamage ? parseDiceString(elementalDamage.diceRolled) : null;
    if (!number) return action;
    return patchEffects(action, effects => [...effects, { type: "damage", damageType: elementalDamage?.element, number }]);
}

function withWeaponTraits(action: PreparedAction, profile: TraitProfile, { str, mapIndex }: Attacker): PreparedAction {
    /*
        The grip is the attacker's answer at confirm time. Weapons saved before it was asked for fall
        back to the grip stored on them, and anything else to one hand, which is the grip that adds
        nothing.
    */
    const twoHanded = (action.grip ?? profile.storedGrip) === GRIP_TWO_HANDS;
    //fatal-aim is fatal only in two hands; a weapon carrying plain fatal is fatal either way
    const fatalDie = profile.fatalDie ?? (twoHanded ? profile.fatalAimDie : null);
    //Grip first, so the striking rune and the crit traits all read the die the Strike uses
    const withDice = withTwoHand(withStriking(withStrMod(action, strToDamage(str, profile))), profile.twoHandDie, twoHanded);
    const withCritTraits = withDeadly(withFatal(withDice, fatalDie), profile.deadlyDie);
    return withJousting(withForceful(withCritTraits, profile.forceful, mapIndex), profile.joustingDie);
}

//The action with every trait and rune that changes its damage worked into its outcomes
export const withDamageTraits = (action: PreparedAction, profile: TraitProfile, attacker: Attacker) => withElementalDamage(
    action.category === "weapon" ? withWeaponTraits(action, profile, attacker) : action,
    profile.elementalDamage,
);
