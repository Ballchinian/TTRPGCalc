import successTable, { outcomeFaces } from "../../utility/successTable.js";
import likelihoodTable from "../../utility/likelihoodTable.js";
import { actionModules } from "../actions/actionModules/actionModules.js";
import { buildTraitProfile, GRIP_TWO_HANDS } from "../actions/traitModules/traitModules.js";
import { avgOfDice, exactAvgOfDice, parseDiceString } from "../../utility/diceUtils.js";
import { getStat } from "../../utility/statAccess.js";
import { MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE, OUTCOME_KEYS } from "../../data/outcomeDefs.js";
import { withHeightening, heighteningSteps, resolveCastRank } from "../actions/heightening.js";
import { incapacitationShift } from "../actions/incapacitation.js";
import { rollAdjustment, keptRoll, rollCount } from "../actions/fortune.js";
import { PURPOSES, slotOf } from "../encounter/rng.js";

const SAVE_STATS = new Set(["fortitude", "reflex", "will", "perception"]);

//Stats stored as full DCs (no +10 conversion needed); everything else is a raw modifier
const FULL_DC_STATS = new Set(["ac", "dc"]);

//The weapon attack modifiers a condition may substitute another stat for
const ATTACK_STATS = new Set(["strHit", "dexHit"]);

//PF2e: raw modifiers are added to 10 to produce a DC for comparison
const MODIFIER_TO_DC_OFFSET = 10;

//Maximum number of MAP attack slots tracked (0, 1, 2)
const MAX_MAP_ATTACKS = 2;

//PF2e: -2 per range increment past the first, and no shot reaches past the sixth
export const MAX_RANGE_INCREMENTS = 6;
const RANGE_INCREMENT_PENALTY = 2;

//Faces on a standard die roll
const D20_FACES = 20;

/*
    How much of a Strength modifier reaches a weapon's damage. Melee takes all of it, thrown takes
    all of it on a ranged Strike, propulsive takes half of a positive modifier but the whole of a
    negative one, and every other ranged weapon takes none.
*/
function strToDamage(strMod, { ranged, thrown, propulsive }) {
    if (!ranged || thrown) return strMod;
    if (propulsive) return strMod >= 0 ? Math.floor(strMod / 2) : strMod;
    return 0;
}

/*
    Every outcome's damage and healing, each effect weighted by the chance of the outcome it belongs
    to. `_outcomeKey` and `_outcomeChance` ride along so the resistance budget downstream can treat
    one outcome's dice as one damage instance rather than resisting each die separately, and
    avgMultiplier is the two folded together for the value and for what the log prints.
*/
function weightedDamageEffects(mod, chanceOfOutcome, multiplierTable, reverseOutcome) {
    return OUTCOME_KEYS.flatMap(key => {
        const chance = chanceOfOutcome[key] ?? 0;
        if (chance <= 0) return [];
        return (mod.outcomes?.[key]?.effects ?? [])
            .filter(e => e.type === "damage" || e.type === "healing")
            .map(e => {
                //Same rule the luck branch resolves a multiplier by: a save reads the tier table,
                //an attack the multiplier stored on the effect.
                const fallback = multiplierTable[key] ?? 1;
                const mult = (reverseOutcome || e.multiplier == null) ? fallback : e.multiplier;
                return { ...e, _outcomeKey: key, _outcomeChance: chance, avgMultiplier: chance * mult };
            });
    });
}

/*
    options.rng is the round's seeded streams (modules/encounter/rng.js), absent in live play. Every
    draw here says whose stream it is on and what it is for, because that is what lets two runs of
    nearly the same plan keep the same dice where they overlap.
*/
export const formatAction = (diceMode, activeActor, targetCharacters, action, options = {}) => {
    const rng = options.rng ?? null;
    //Global actions are looked up by name string; DB actions (weapons/spells) are passed as the full object
    const module = actionModules[action.actionData] ?? action.actionData;
    const actionName = module.name ?? action.actionData?.name ?? "?";
    //Rank this cast happens at: the caster's pick for a spell, half their level for a cantrip
    const castRank = module.category === "spell" ? resolveCastRank(module, action.castRank, activeActor.level) : null;
    const heightened = module.category === "spell" ? withHeightening(module, heighteningSteps(module, castRank)) : module;

    /*
        Which of the actor's streams this action rolls on. Split finely on purpose: an Intimidation
        check and a Strike drawing on the same stream would mean removing a Demoralize shifted every
        attack roll after it, which is the one thing an ablation cannot survive.
    */
    const rollPurpose = module.category === "weapon" ? PURPOSES.ATTACK
        : module.category === "spell" ? PURPOSES.SPELL_ATTACK
        : PURPOSES.SKILL;

    //For reverseOutcome: rollModifier is the roll being added, targetDC is what it's compared against
    const buildTargetList = (check, reverseOutcome, finesse, ranged) => {
        return targetCharacters.map(char => {
            const [dcOwner, dcStat, modOwner, modStat] = reverseOutcome
                ? [activeActor, check.actorStat, char, check.targetStat]
                : [char, check.targetStat, activeActor, check.actorStat];
            //Backwards compat: records saved before rename still store actorStat as "toHit"
            const effectiveModStat = modStat === "toHit" ? "strHit" : modStat;
            let dcValue = getStat(dcOwner.stats, dcStat) ?? 0;
            let modValue = getStat(modOwner.stats, effectiveModStat) ?? 0;
            //Guard against NaN (e.g. character saved with an empty DC field), NaN comparisons always false, making every roll a "success"
            if (!Number.isFinite(dcValue)) dcValue = 0;
            if (!Number.isFinite(modValue)) modValue = 0;
            //Modifier stats (saves, skills) need +10 to convert to DC regardless of roll direction
            if (!FULL_DC_STATS.has(dcStat)) dcValue += MODIFIER_TO_DC_OFFSET;
            //Ranged: always use dexHit; Finesse: use dexHit if it beats strHit
            if (ranged && effectiveModStat === "strHit") modValue = getStat(modOwner.stats, "dexHit") ?? modValue;
            else if (finesse && effectiveModStat === "strHit") modValue = Math.max(modValue, getStat(modOwner.stats, "dexHit") ?? 0);
            /*
                Devise a Stratagem substitutes Intelligence for Strength or Dexterity, which the
                sheet stores as its own finished attack bonus. The substitution is the investigator's
                to make, so it is taken only when it beats the stat the Strike would have rolled.
            */
            const substitute = !reverseOutcome ? module.attackStatOverride : null;
            let rollSubstituted = false;
            if (substitute && ATTACK_STATS.has(effectiveModStat)) {
                const substituteValue = getStat(modOwner.stats, substitute) ?? 0;
                if (substituteValue > modValue) { modValue = substituteValue; rollSubstituted = true; }
            }
            //Spell attacks roll the spell attack modifier (= spell DC - 10), not a weapon/ability stat.
            //Derived from category + AC target so it also fixes older spells saved with actorStat "toHit".
            const isSpellAttack = !reverseOutcome && check.targetStat === "ac"
                && (module.category === "spell" || check.actorStat === "spellAttack");
            if (isSpellAttack) modValue = (getStat(modOwner.stats, "dc") ?? 0) - MODIFIER_TO_DC_OFFSET;
            //Weapon potency rune adds to the attack roll (attacks only - never a reversed save roll)
            const potency = (!reverseOutcome && module.category === "weapon") ? (module.potency || 0) : 0;
            if (potency) modValue += potency;
            const rollName = isSpellAttack ? "spellAttack" : (rollSubstituted ? substitute : effectiveModStat);
            //Spell-attack bonuses are applied to the dc stat, so read its breakdown for the tooltip
            const rollBreakdown = (isSpellAttack ? modOwner._breakdown?.dc : modOwner._breakdown?.[rollName]) ?? [];
            return {
                id: char.id,
                name: char.name,
                //Weighed against the effect's rank by the incapacitation trait
                targetLevel: char.level,
                targetDC: { name: dcStat, value: dcValue, breakdown: dcOwner._breakdown?.[dcStat] ?? [] },
                rollModifier: {
                    name: rollName,
                    value: modValue,
                    breakdown: potency ? [...rollBreakdown, { source: "Potency rune", valueChange: potency }] : rollBreakdown,
                }
            };
        });
    };

    //Two distinct resolution paths depending on diceMode
    const resolveCheckedAction = (targetValueList, reverseOutcome, effectiveMod, critThreshold, incapacitation, rollAdjust) => {
        return targetValueList.map(({ id, name, targetLevel, targetDC, rollModifier }) => {
            /*
                Incapacitation improves the target's degree of success. Every table below works in the
                roller's POV, and for an attack the roller is the actor, so the shift flips sign there.
            */
            const targetGain = incapacitationShift({ incapacitation, castRank, actorLevel: activeActor.level, targetLevel });
            const outcomeShift = reverseOutcome ? targetGain : -targetGain;
            //Which faces reach which degree. Every mode carries it: avg and choose have no die to
            //show, and the face a roll turned on is the one thing they can still answer exactly.
            const faces = outcomeFaces(targetDC.value, rollModifier.value, critThreshold, outcomeShift);
            const base = { id, name, actionType: effectiveMod.type, targetDC, rollModifier, activeActorName: activeActor.name, actionName, reverseOutcome, basicSave: effectiveMod.basicSave ?? false, outcomeFaces: faces, ...(castRank !== null && { castRank }), ...(targetGain > 0 && { incapacitated: true, outcomeShift }), ...(rollAdjust && { rollAdjust }) };
            //chanceOfOutcome and outcomeEffects are computed for all modes so the log
            //can always render the full outcome breakdown, not just the applied result
            //Save spells (target's POV): criticalFailure=double, failure=full, success=half, criticalSuccess=0
            //Attacks (actor's POV): criticalSuccess=double, success=full, failure/criticalFailure=miss
            const multiplierTable = reverseOutcome ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE;
            const { totalAvgMultiplier, chanceOfOutcome } = likelihoodTable(targetDC.value, rollModifier.value, multiplierTable, critThreshold, outcomeShift, rollAdjust);
            const outcomeEffects = effectiveMod.outcomes;

            if (diceMode === "luck") {
                /*
                    A save is drawn on the stream of the creature rolling it, not the one who forced
                    it: two arms that cast different numbers of spells at a creature should still line
                    that creature's saves up.
                */
                const stream = rng
                    ? (reverseOutcome
                        ? rng.for(slotOf(targetCharacters.find(c => c.id === id) ?? { id }), PURPOSES.SAVE)
                        : rng.for(slotOf(activeActor), rollPurpose))
                    : null;
                //Fortune and misfortune roll a second d20; both are kept so the log can show what was passed over
                const diceRolls = Array.from({ length: rollCount(rollAdjust) },
                    () => (stream ? stream.d20() : Math.floor(Math.random() * D20_FACES) + 1));
                //Devise a Stratagem rolled its d20 in advance; that result is the Strike's attack roll
                const preRolled = effectiveMod.attackRollOverride;
                const diceResult = preRolled ? preRolled : keptRoll(rollAdjust, diceRolls);
                const outcomeKey = successTable(targetDC.value, rollModifier.value, diceResult, critThreshold, outcomeShift);
                //outcomeKey is roller's POV: for saves that's target's POV (criticalFailure = target failed badly = max dmg)
                //For saves: use save multiplier table. For non-save: fall back to stored multiplier or table value.
                const rawEffects = effectiveMod.outcomes[outcomeKey]?.effects ?? [];
                const effects = rawEffects.map(e => {
                    if (e.type !== "damage" && e.type !== "healing") return e;
                    const fallback = multiplierTable[outcomeKey] ?? 1;
                    const mult = (reverseOutcome || e.multiplier == null) ? fallback : e.multiplier;
                    return { ...e, multiplier: mult };
                });
                //What the same roll would have averaged, for the log's reading against what was rolled.
                //The same probability-weighted sum avg mode resolves, so the two modes agree on a
                //weapon whose critical rolls dice its hit does not. resolveActionHelper runs it again
                //once the target's resistances are known, which are not visible from here.
                const weighted = weightedDamageEffects(effectiveMod, chanceOfOutcome, multiplierTable, reverseOutcome);
                const sumOf = (type) => weighted.filter(e => e.type === type)
                    .reduce((sum, e) => sum + exactAvgOfDice(e.number, e.avgMultiplier), 0);
                const avgDamage = Math.round(sumOf("damage"));
                const avgHealing = weighted.some(e => e.type === "healing") ? Math.round(sumOf("healing")) : undefined;
                return { ...base, effects, diceResult, ...(rollAdjust && { diceRolls }), outcomeKey, chanceOfOutcome, outcomeEffects, avgDamage, avgHealing, totalAvgMultiplier };

            } else if (diceMode === "choose") {
                //Pre-compute avg damage per outcome so frontend can apply the picked one without a round-trip
                const resolvedOutcomes = {};
                Object.entries(outcomeEffects).forEach(([key, outcomeData]) => {
                    resolvedOutcomes[key] = (outcomeData?.effects ?? []).map(e => {
                        if (e.type !== "damage" && e.type !== "healing") return e;
                        //Persistent damage has no immediate HP loss - condition creation handles it
                        if (e.category === "persistent") return { ...e, resolvedValue: 0 };
                        //Use the tier multiplier for saves or when no explicit multiplier is stored
                        const fallback = multiplierTable[key] ?? 1;
                        const mult = (reverseOutcome || e.multiplier == null) ? fallback : e.multiplier;
                        return { ...e, resolvedValue: avgOfDice(e.number, mult) };
                    });
                });
                return { ...base, effects: [], chanceOfOutcome, outcomeEffects, resolvedOutcomes, isChooseMode: true };

            } else {
                /*
                    Avg mode: every outcome contributes its own effects, weighted by how likely it is.
                    Reading one baseline outcome and scaling it by an average multiplier only holds
                    while every outcome is the same dice at a different multiplier, and the traits that
                    break that all live on a critical alone: deadly's and fatal's extra die, a crit
                    spec's bonus, Trip's 1d6. None of them were counted at all, and a custom action is
                    free to put anything it likes on one outcome, so the weighting reads the table.

                    Conditions still take the most likely outcome - a 5%-chance success should not
                    always apply its conditions, and nothing is 30% prone.
                */
                const mostLikelyKey = OUTCOME_KEYS.reduce((best, key) =>
                    (chanceOfOutcome[key] ?? 0) > (chanceOfOutcome[best] ?? 0) ? key : best
                , OUTCOME_KEYS[0]);
                const damageEffects = weightedDamageEffects(effectiveMod, chanceOfOutcome, multiplierTable, reverseOutcome);
                const conditionEffects = (effectiveMod.outcomes[mostLikelyKey]?.effects ?? [])
                    .filter(e => e.type !== "damage" && e.type !== "healing");
                const effects = [...damageEffects, ...conditionEffects];
                return { ...base, effects, totalAvgMultiplier, chanceOfOutcome, outcomeEffects, mostLikelyKey };
            }
        });
    };

    const resolveAutomaticAction = (module) => {
        //module.effects for global actions (e.g. Stand), module.outcomes.success spells
        const raw = module.effects ?? module.outcomes?.success?.effects ?? [];
        /*
            An effect that pre-rolls its attack (Devise a Stratagem) rolls the d20 here and stores it
            on the condition, so the Strike it buys reads that number instead of rolling again. Only
            luck mode has a die to roll: avg reports the whole distribution and choose picks an outcome.
        */
        const preRoll = () => (rng
            ? rng.for(slotOf(activeActor), PURPOSES.ATTACK).d20()
            : Math.floor(Math.random() * D20_FACES) + 1);
        const effects = raw.map(e => (e.preRollAttack && diceMode === "luck")
            ? { ...e, carry: { preRolledAttack: preRoll() } }
            : e);
        //Self-target actions have no selected targets; fall back to a synthetic active-actor entry
        const targets = targetCharacters.length > 0 ? targetCharacters : [activeActor];
        return targets.map(({ id, name }) => ({ id, name, actionType: module.type, effects, activeActorName: activeActor.name, actionName, ...(castRank !== null && { castRank }) }));
    };

    //Inject the actor's STR modifier into damage effects for melee weapons (ranged get no str bonus to damage).
    //Persistent damage takes no ability modifier in PF2e, and the condition would carry the inflated
    //value for its whole duration.
    function withStrMod(mod) {
        if (!mod || module.category !== "weapon") return heightened;
        const patchEffects = effects => effects.map(e =>
            (e.type !== "damage" || e._critSpec || e._classRider || e.category === "persistent") ? e : { ...e, number: { ...e.number, modifier: (e.number?.modifier ?? 0) + mod } }
        );
        return {
            ...module,
            outcomes: Object.fromEntries(
                Object.entries(module.outcomes ?? {}).map(([key, outcome]) => [
                    key, { ...outcome, effects: patchEffects(outcome?.effects ?? []) }
                ])
            )
        };
    }

    //Striking rune: add that many extra weapon damage dice (same size) on top of the listed damage.
    //Skips crit-spec and elemental effects (only the weapon's own physical dice are struck).
    function withStriking(mod) {
        const extra = module.category === "weapon" ? (module.striking || 0) : 0;
        if (!extra) return mod;
        const patchEffects = effects => effects.map(e =>
            (e.type !== "damage" || e._critSpec || e._classRider) ? e : { ...e, number: { ...e.number, numRolled: (e.number?.numRolled ?? 0) + extra } }
        );
        return {
            ...mod,
            outcomes: Object.fromEntries(
                Object.entries(mod.outcomes ?? {}).map(([key, outcome]) => [
                    key, { ...outcome, effects: patchEffects(outcome?.effects ?? []) }
                ])
            )
        };
    }

    /*
        The weapon's own damage dice, as opposed to a crit-spec effect, a class rider, an elemental
        rider, or the undoubled die deadly and fatal hang off a critical hit. The die-size and per-die
        traits below all read and rewrite these.
    */
    const isWeaponDamage = e => e.type === "damage" && !e._critSpec && !e._classRider && !e._critBonusDie && e.category !== "persistent";

    //Rewrites the weapon's own damage effects in the named outcomes, leaving every other effect alone
    function patchWeaponDamage(mod, outcomeKeys, patch) {
        return {
            ...mod,
            outcomes: Object.fromEntries(
                Object.entries(mod.outcomes ?? {}).map(([key, outcome]) => [
                    key,
                    outcomeKeys.includes(key)
                        ? { ...outcome, effects: (outcome?.effects ?? []).map(e => isWeaponDamage(e) ? patch(e) : e) }
                        : outcome,
                ])
            ),
        };
    }

    //two-hand: the listed die replaces the weapon's own, but only on a Strike made with both hands
    function withTwoHand(mod, twoHandDie, twoHanded) {
        if (!twoHandDie || !twoHanded || module.category !== "weapon") return mod;
        return patchWeaponDamage(mod, OUTCOME_KEYS, e => ({ ...e, number: { ...e.number, diceRolled: twoHandDie } }));
    }

    /*
        deadly and fatal both hang dice of their own size off a critical hit, rolled after the
        doubling, so the appended effect carries a multiplier of 1 rather than the outcome's 2. It
        takes no Strength: the modifier belongs to the weapon's own dice, which are doubled without
        it. Marked so the per-die traits that run afterwards read the weapon's dice and not this one.
    */
    function appendCritDie(mod, die, numRolled) {
        const primary = (mod.outcomes?.success?.effects ?? []).find(isWeaponDamage);
        if (!primary) return mod;
        const critDie = {
            type: "damage", damageType: primary.damageType, multiplier: 1, _critBonusDie: true,
            number: { numRolled, diceRolled: die, modifier: 0 },
        };
        const crit = mod.outcomes?.criticalSuccess ?? { effects: [] };
        return { ...mod, outcomes: { ...mod.outcomes, criticalSuccess: { ...crit, effects: [...(crit.effects ?? []), critDie] } } };
    }

    /*
        fatal: on a critical hit the weapon's damage dice all become the listed size, and one more die
        of that size joins the roll after the doubling. The trait's own wording omits the sentence
        deadly ends on - "added after the damage is doubled" - but the extra die stands on the same
        footing, and only the dice the weapon already rolls are doubled. Unlike deadly, the count
        stays at one however many striking runes the weapon carries.
    */
    function withFatal(mod, fatalDie) {
        if (!fatalDie || module.category !== "weapon") return mod;
        const upgraded = patchWeaponDamage(mod, ["criticalSuccess"], e => ({
            ...e, number: { ...e.number, diceRolled: fatalDie },
        }));
        return appendCritDie(upgraded, fatalDie, 1);
    }

    /*
        deadly: a critical hit adds a die of the listed size. A greater striking rune makes it two of
        those dice and a major striking rune three; a plain striking rune leaves it at one.
    */
    function withDeadly(mod, deadlyDie) {
        if (!deadlyDie || module.category !== "weapon") return mod;
        return appendCritDie(mod, deadlyDie, Math.max(1, module.striking || 0));
    }

    /*
        forceful: a circumstance bonus to damage equal to the weapon's damage dice on the second
        Strike of a turn, and double that on the third and after. Counted after the striking rune,
        because its dice count towards the bonus.
    */
    function withForceful(mod, forceful, mapIndex) {
        if (!forceful || module.category !== "weapon" || mapIndex < 1) return mod;
        const perDie = mapIndex === 1 ? 1 : 2;
        return patchWeaponDamage(mod, OUTCOME_KEYS, e => ({
            ...e, number: { ...e.number, modifier: (e.number?.modifier ?? 0) + perDie * (e.number?.numRolled ?? 0) },
        }));
    }

    /*
        jousting: one more damage die of the listed size when the Strike follows at least 10 feet of
        movement. Nothing tracks position, so `moved` is the answer the attacker gave at confirm
        time. Appended rather than folded into the weapon's dice, because the size is its own, and
        left without a multiplier so the outcome table doubles it on a critical. Only the two hit
        outcomes carry it: a miss deals none of it, and listing it there is noise in the log.
    */
    const HIT_KEYS = ["success", "criticalSuccess"];
    function withJousting(mod, joustingDie, moved) {
        if (!joustingDie || !moved || module.category !== "weapon") return mod;
        const primary = (mod.outcomes?.success?.effects ?? []).find(isWeaponDamage);
        if (!primary) return mod;
        const joustEffect = {
            type: "damage", damageType: primary.damageType,
            number: { numRolled: 1, diceRolled: joustingDie, modifier: 0 },
        };
        return {
            ...mod,
            outcomes: Object.fromEntries(
                Object.entries(mod.outcomes ?? {}).map(([key, outcome]) => [
                    key,
                    HIT_KEYS.includes(key) ? { ...outcome, effects: [...(outcome?.effects ?? []), joustEffect] } : outcome,
                ])
            )
        };
    }

    //Append an elemental damage effect to every outcome; multiplier=null so the
    //outcome multiplier table (2* crit, 1* hit, 0* miss) applies automatically
    function withElementalDamage(mod, elementalDamage) {
        if (!elementalDamage) return mod;
        const number = parseDiceString(elementalDamage.diceRolled);
        if (!number) return mod;
        const elementalEffect = { type: "damage", damageType: elementalDamage.element, number };
        return {
            ...mod,
            outcomes: Object.fromEntries(
                Object.entries(mod.outcomes ?? {}).map(([key, outcome]) => [
                    key, { ...outcome, effects: [...(outcome?.effects ?? []), elementalEffect] }
                ])
            )
        };
    }

    switch (module.type) {

        //Automatic actions, no roll required
        case "automatic":
            return { entries: resolveAutomaticAction(heightened), newMapAttacks: null };

        //All roll-based actions: weapons, most spells, and global skill/attack actions
        case "roll": {
            const check = module.check;

            //Explicit override wins; fallback: only known save stats produce a reversed roll
            const reverseOutcome = check.reverseOutcome !== undefined ? check.reverseOutcome : SAVE_STATS.has(check.targetStat);
            const { mapPenalty, countsAsAttack, critThreshold, finesse, ranged, thrown, propulsive, forceful, deadlyDie, fatalDie, fatalAimDie, twoHandDie, storedGrip, joustingDie, elementalDamage, incapacitation, fortune, misfortune } = buildTraitProfile(module.traits, module.group);
            /*
                The grip is the attacker's answer at confirm time. Weapons saved before it was asked
                for fall back to the grip stored on them, and anything else to one hand, which is the
                grip that adds nothing.
            */
            const twoHanded = (module.grip ?? storedGrip) === GRIP_TWO_HANDS;
            //fatal-aim is fatal only in two hands; a weapon carrying plain fatal is fatal either way
            const effectiveFatalDie = fatalDie ?? (twoHanded ? fatalAimDie : null);
            //null when neither applies, or when both do: PF2e has them cancel rather than stack
            const rollAdjust = rollAdjustment({ fortune, misfortune });
            const strMod = module.category === "weapon"
                ? strToDamage(getStat(activeActor.stats, "str") ?? 0, { ranged, thrown, propulsive })
                : 0;
            //Grip first, so the striking rune and the crit traits all read the die the Strike uses
            const withDice = withTwoHand(withStriking(withStrMod(strMod)), twoHandDie, twoHanded);
            const withCritTraits = withDeadly(withFatal(withDice, effectiveFatalDie), deadlyDie);
            const effectiveModule = withElementalDamage(
                withJousting(
                    withForceful(withCritTraits, forceful, activeActor.mapAttacks ?? 0),
                    joustingDie, module.movedBeforeStrike,
                ),
                elementalDamage,
            );
            let targetValueList = buildTargetList(check, reverseOutcome, finesse, ranged);
            /*
                A penalty on the attack roll, named so it shows in the breakdown. reverseOutcome=true
                with the attack trait puts the actor's stat on the DC side instead, so the same
                penalty has to come off the DC there.
            */
            const penaliseRoll = (list, source, penalty) => list.map(t => (reverseOutcome
                ? { ...t, targetDC: { ...t.targetDC, breakdown: [...t.targetDC.breakdown, { source, valueChange: -penalty }], value: t.targetDC.value - penalty } }
                : { ...t, rollModifier: { ...t.rollModifier, breakdown: [...t.rollModifier.breakdown, { source, valueChange: -penalty }], value: t.rollModifier.value - penalty } }
            ));

            /*
                Range increments: a ranged or thrown Strike is unpenalised inside the first increment
                and takes -2 for each one past it, out to the sixth. Nothing knows how far apart two
                creatures are, so the increment is the attacker's answer at confirm time.
            */
            const increment = Math.max(1, Math.min(MAX_RANGE_INCREMENTS, Math.trunc(module.rangeIncrement ?? 1)));
            if ((ranged || thrown) && increment > 1) {
                targetValueList = penaliseRoll(targetValueList, `Range (increment ${increment})`, RANGE_INCREMENT_PENALTY * (increment - 1));
            }

            let newMapAttacks = null;
            if (countsAsAttack) {
                const mapIndex = activeActor.mapAttacks ?? 0;
                if (mapIndex > 0) {
                    targetValueList = penaliseRoll(targetValueList, "MAP", mapIndex * mapPenalty);
                }
                //A rider can charge more than one attack: Vicious Swing counts as two for MAP
                const mapCost = Math.max(1, Math.trunc(module.mapCost ?? 1));
                newMapAttacks = Math.min(mapIndex + mapCost, MAX_MAP_ATTACKS);
            }

            return { entries: resolveCheckedAction(targetValueList, reverseOutcome, effectiveModule, critThreshold, incapacitation, rollAdjust), newMapAttacks };
        }

        default:
            console.error("Unregistered actionType:", module.type);
            return { entries: [], newMapAttacks: null };
    }
};
