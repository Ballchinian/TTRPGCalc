import successTable, { outcomeFaces } from "../../utility/successTable.ts";
import likelihoodTable from "../../utility/likelihoodTable.ts";
import { actionModules } from "../actions/actionModules/actionModules.ts";
import { buildTraitProfile } from "../actions/traitModules/traitModules.ts";
import { avgOfDice, exactAvgOfDice } from "../../utility/diceUtils.ts";
import { getStat } from "../../utility/statAccess.ts";
import { MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE, OUTCOME_KEYS } from "../../data/outcomeDefs.ts";
import { withHeightening, heighteningSteps, resolveCastRank } from "../actions/heightening.ts";
import { incapacitationShift } from "../actions/incapacitation.ts";
import { rollAdjustment, keptRoll, rollCount } from "../actions/fortune.ts";
import { PURPOSES, slotOf } from "../encounter/rng.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import { withDamageTraits } from "./damageTraits.ts";
import type { OutcomeTable } from "../../data/outcomeDefs.ts";
import type { RollAdjust } from "../actions/fortune.ts";
import type { ActionModule, Check, PreparedAction } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type {
    ActionEntry, AutomaticEntry, Chances, DiceMode, ResolvableAction, ResolveOptions, RolledStat, RollEntry,
} from "../../types/resolution.ts";

//The two sides of one target's roll, before anything is rolled
interface TargetRoll {
    id: string;
    name: string;
    targetLevel: number;
    targetDC: RolledStat;
    rollModifier: RolledStat;
}

const SAVE_STATS = new Set<string>(["fortitude", "reflex", "will", "perception"]);

//Stats stored as full DCs (no +10 conversion needed); everything else is a raw modifier
const FULL_DC_STATS = new Set<string>(["ac", "dc"]);

//The weapon attack modifiers a condition may substitute another stat for
const ATTACK_STATS = new Set<string>(["strHit", "dexHit"]);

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
    Every outcome's damage and healing, each effect weighted by the chance of the outcome it belongs
    to. `_outcomeKey` and `_outcomeChance` ride along so the resistance budget downstream can treat
    one outcome's dice as one damage instance rather than resisting each die separately, and
    avgMultiplier is the two folded together for the value and for what the log prints.
*/
function weightedDamageEffects(mod: ActionModule, chanceOfOutcome: Chances, multiplierTable: OutcomeTable, reverseOutcome: boolean) {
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
    options.rng is the round's seeded streams (modules/encounter/rng.ts), absent in live play. Every
    draw here says whose stream it is on and what it is for, because that is what lets two
    nearly identical fights keep the same dice where they overlap.
*/
export const formatAction = (
    diceMode: DiceMode, activeActor: Combatant, targetCharacters: Combatant[], action: ResolvableAction, options: ResolveOptions = {},
): { entries: ActionEntry[]; newMapAttacks: number | null } => {
    const rng = options.rng ?? null;
    //Global actions are looked up by name string; DB actions (weapons/spells) are passed as the full object
    const module: PreparedAction | undefined = typeof action.actionData === "string" ? actionModules[action.actionData] : action.actionData;
    if (!module) {
        console.error("Unregistered action:", action.actionData);
        return { entries: [], newMapAttacks: null };
    }
    const actionName = module.name ?? "?";
    //Rank this cast happens at: the caster's pick for a spell, half their level for a cantrip
    const castRank = module.category === "spell" ? resolveCastRank(module, action.castRank, activeActor.level) : null;
    const heightened = castRank !== null ? withHeightening(module, heighteningSteps(module, castRank)) : module;

    /*
        Which of the actor's streams this action rolls on. Split finely on purpose: an Intimidation
        check and a Strike drawing on the same stream would mean removing a Demoralize shifted every
        attack roll after it.
    */
    const rollPurpose = module.category === "weapon" ? PURPOSES.ATTACK
        : module.category === "spell" ? PURPOSES.SPELL_ATTACK
        : PURPOSES.SKILL;

    //For reverseOutcome: rollModifier is the roll being added, targetDC is what it's compared against
    const buildTargetList = (check: Check, reverseOutcome: boolean, finesse: boolean, ranged: boolean): TargetRoll[] => {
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
            let substituted: string | null = null;
            if (substitute && ATTACK_STATS.has(effectiveModStat)) {
                const substituteValue = getStat(modOwner.stats, substitute) ?? 0;
                if (substituteValue > modValue) { modValue = substituteValue; substituted = substitute; }
            }
            //Spell attacks roll the spell attack modifier (= spell DC - 10), not a weapon/ability stat.
            //Derived from category + AC target so it also fixes older spells saved with actorStat "toHit".
            const isSpellAttack = !reverseOutcome && check.targetStat === "ac"
                && (module.category === "spell" || check.actorStat === "spellAttack");
            if (isSpellAttack) modValue = (getStat(modOwner.stats, "dc") ?? 0) - MODIFIER_TO_DC_OFFSET;
            //Weapon potency rune adds to the attack roll (attacks only - never a reversed save roll)
            const potency = (!reverseOutcome && module.category === "weapon") ? (module.potency || 0) : 0;
            if (potency) modValue += potency;
            const rollName = isSpellAttack ? "spellAttack" : (substituted ?? effectiveModStat);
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

    const resolveCheckedAction = (
        targetValueList: TargetRoll[], reverseOutcome: boolean, effectiveMod: PreparedAction, critThreshold: number,
        incapacitation: boolean, rollAdjust: RollAdjust | null,
    ): RollEntry[] => {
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
            const base = { id, name, actionType: "roll" as const, targetDC, rollModifier, activeActorName: activeActor.name, actionName, reverseOutcome, basicSave: effectiveMod.basicSave ?? false, outcomeFaces: faces, ...(castRank !== null && { castRank }), ...(targetGain > 0 && { incapacitated: true, outcomeShift }), ...(rollAdjust && { rollAdjust }) };
            //chanceOfOutcome and outcomeEffects are computed for all modes so the log
            //can always render the full outcome breakdown, not just the applied result
            //Save spells (target's POV): criticalFailure=double, failure=full, success=half, criticalSuccess=0
            //Attacks (actor's POV): criticalSuccess=double, success=full, failure/criticalFailure=miss
            const multiplierTable = reverseOutcome ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE;
            const { totalAvgMultiplier, chanceOfOutcome } = likelihoodTable(targetDC.value, rollModifier.value, multiplierTable, critThreshold, outcomeShift, rollAdjust);
            const outcomeEffects = effectiveMod.outcomes ?? {};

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
                const rawEffects = outcomeEffects[outcomeKey]?.effects ?? [];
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
                const sumOf = (type: "damage" | "healing") => weighted.filter(e => e.type === type)
                    .reduce((sum, e) => sum + exactAvgOfDice(e.number, e.avgMultiplier), 0);
                const avgDamage = Math.round(sumOf("damage"));
                const avgHealing = weighted.some(e => e.type === "healing") ? Math.round(sumOf("healing")) : undefined;
                return { ...base, effects, diceResult, ...(rollAdjust && { diceRolls }), outcomeKey, chanceOfOutcome, outcomeEffects, avgDamage, avgHealing, totalAvgMultiplier };

            } else if (diceMode === "choose") {
                //Pre-compute avg damage per outcome so frontend can apply the picked one without a round-trip
                const resolvedOutcomes = mapOutcomes(outcomeEffects, (outcomeData, key) =>
                    (outcomeData?.effects ?? []).map(e => {
                        if (e.type !== "damage" && e.type !== "healing") return e;
                        //Persistent damage has no immediate HP loss - condition creation handles it
                        if (e.type === "damage" && e.category === "persistent") return { ...e, resolvedValue: 0 };
                        //Use the tier multiplier for saves or when no explicit multiplier is stored
                        const fallback = multiplierTable[key] ?? 1;
                        const mult = (reverseOutcome || e.multiplier == null) ? fallback : e.multiplier;
                        return { ...e, resolvedValue: avgOfDice(e.number, mult), exactValue: exactAvgOfDice(e.number, mult) };
                    }));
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
                const conditionEffects = (outcomeEffects[mostLikelyKey]?.effects ?? [])
                    .filter(e => e.type !== "damage" && e.type !== "healing");
                const effects = [...damageEffects, ...conditionEffects];
                return { ...base, effects, totalAvgMultiplier, chanceOfOutcome, outcomeEffects, mostLikelyKey };
            }
        });
    };

    const resolveAutomaticAction = (module: PreparedAction): AutomaticEntry[] => {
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
        const effects = raw.map(e => ("preRollAttack" in e && e.preRollAttack && diceMode === "luck")
            ? { ...e, carry: { preRolledAttack: preRoll() } }
            : e);
        //Self-target actions have no selected targets; fall back to a synthetic active-actor entry
        const targets = targetCharacters.length > 0 ? targetCharacters : [activeActor];
        return targets.map(({ id, name }) => ({ id, name, actionType: "automatic", effects, activeActorName: activeActor.name, actionName, ...(castRank !== null && { castRank }) }));
    };

    switch (module.type) {

        case "automatic":
            return { entries: resolveAutomaticAction(heightened), newMapAttacks: null };

        case "roll": {
            const check = module.check;
            if (!check) throw new TypeError(`${actionName} is rolled but names no check`);

            //Explicit override wins; fallback: only known save stats produce a reversed roll
            const reverseOutcome = check.reverseOutcome !== undefined ? check.reverseOutcome : SAVE_STATS.has(check.targetStat);
            const profile = buildTraitProfile(module.traits, module.group);
            const { mapPenalty, countsAsAttack, critThreshold, finesse, ranged, thrown, incapacitation, fortune, misfortune } = profile;
            //null when neither applies, or when both do: PF2e has them cancel rather than stack
            const rollAdjust = rollAdjustment({ fortune, misfortune });
            const effectiveModule = withDamageTraits(heightened, profile, {
                str: getStat(activeActor.stats, "str") ?? 0,
                mapIndex: activeActor.mapAttacks ?? 0,
            });
            let targetValueList = buildTargetList(check, reverseOutcome, finesse, ranged);
            /*
                A penalty on the attack roll, named so it shows in the breakdown. reverseOutcome=true
                with the attack trait puts the actor's stat on the DC side instead, so the same
                penalty has to come off the DC there.
            */
            const penaliseRoll = (list: TargetRoll[], source: string, penalty: number): TargetRoll[] => list.map(t => (reverseOutcome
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

            let newMapAttacks: number | null = null;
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
