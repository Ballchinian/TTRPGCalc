import applyStatChanges from "./statResolution.js";
import { logFormatter } from "./logFormatter.js";
import { collectStats } from "./statsCollector.js";
import { conditionResolution, createDamageBudget } from "./actionResolution.js";
import { formatAction } from "./formatAction.js";
import { sumOfDiceDetailed, avgOfDice, exactAvgOfDice, sumOfDice } from "../../utility/diceUtils.js";
import { applyDamageToPools, grantTempHP, tempHPAbsorbed } from "../../utility/hpPools.js";
import { buildConditionSource } from "../../utility/conditionSource.js";
import { MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE } from "../../data/outcomeDefs.js";
import { resolveCastRank } from "../actions/heightening.js";
import { getStat } from "../../utility/statAccess.js";
import { spendsFromEffects } from "../classFeatures/classFeatureResolution.js";
import { PURPOSES, slotOf } from "../encounter/rng.js";

//The outcomes that count as landing a Strike, for riders spent by the hit rather than by position
const HIT_OUTCOMES = new Set(["success", "criticalSuccess"]);

//Conditions that mean an observer cannot see you, and so is off-guard to you
const UNSEEN_SLUGS = new Set(["hidden", "undetected"]);

/*
    "A creature you're hidden from is off-guard to you." Whether a particular creature can see you is
    the `against` list on the condition: naming nobody means nobody can, which is the plain reading of
    ticking hidden on a creature. Nothing is ticked on the target for this - the off-guard belongs to
    the pair, not to the creature - so it is derived here for this resolution and stripped again below.
*/
const unseenBy = (actor, targetId) => (actor?.effects ?? []).find(
    e => UNSEEN_SLUGS.has(e.slug) && (!e.against || e.against.includes(targetId))
);

function withUnseenOffGuard(targetCharacter, actor, newId = null) {
    const unseen = unseenBy(actor, targetCharacter.id);
    if (!unseen) return targetCharacter;
    return {
        ...targetCharacter,
        effects: [...(targetCharacter.effects ?? []), {
            slug: "off-guard", value: 1, _derived: true, against: [actor.id],
            //Credited to the condition rather than to a combatant: being unseen is a state, not an action
            source: buildConditionSource("off-guard", { origin: unseen.slug, newId }),
            duration: { type: "manual" },
        }],
    };
}

/*
    options.lite (used by plan mode's loop) skips the per-call log + stats
    collection, which the simulator doesn't need - it reads damage from the returned HP deltas.
    Keeps the HP/condition mutations intact so a scripted sequence still resolves correctly.

    options.round and options.actionName stamp condition provenance (see utility/conditionSource.js).
    The round is client state, so it only arrives if the caller sends it.

    options.rng and options.newId are the run's seeded streams and its id factory
    (modules/encounter/). Both are absent in live play, where the dice are Math.random and the ids come
    off the clock, so nothing about a played fight changes.
*/
export const resolveActionHelper = (tempActiveActor, tempTargetCharacters, action, diceMode, offensiveBonuses, characterDefensiveBonuses, options = {}) => {

    //Step 1: Apply bonuses and effects to the characters. Each side is adjusted against the other,
    //so a one-sided condition (Feint) counts only where it was aimed. The actor's own one-sided
    //conditions need a single opponent to be read against, which a multi-target action has not got.
    const soleOpponentId = tempTargetCharacters.length === 1 ? tempTargetCharacters[0].id : null;
    const adjustedTargetCharacters = tempTargetCharacters.map(tempTargetCharacter => {
        const defensiveBonuses = characterDefensiveBonuses[tempTargetCharacter.sourceID] || {};
        const unseenAware = withUnseenOffGuard(tempTargetCharacter, tempActiveActor, options.newId ?? null);
        return applyStatChanges(defensiveBonuses, unseenAware, tempActiveActor.id);
    });
    const adjustedActiveActor = applyStatChanges(offensiveBonuses, tempActiveActor, soleOpponentId);

    const { entries: actionInfo, newMapAttacks } = formatAction(diceMode, adjustedActiveActor, adjustedTargetCharacters, action, options);

    /*
        One damage stream for this whole resolve. diceUtils has no idea who is rolling, so the stream
        is bound here and handed down as a plain function.
    */
    const damageRng = options.rng
        ? options.rng.for(slotOf(tempActiveActor), PURPOSES.DAMAGE).next
        : Math.random;

    let mutableActiveActor = newMapAttacks !== null
        ? { ...adjustedActiveActor, mapAttacks: newMapAttacks }
        : adjustedActiveActor;
    const updatedChars = Object.fromEntries(adjustedTargetCharacters.map(c => [c.id, c]));

    /*
        Stamped onto every condition this action applies, so the recap can trace it back to its source.
        castRank and casterDC ride along for spells only: they are what the condition later defends
        itself with if someone tries to counteract it.
    */
    const spellModule = typeof action.actionData === "object" && action.actionData?.category === "spell" ? action.actionData : null;
    const provenance = {
        actor: tempActiveActor,
        newId: options.newId ?? null,
        round: options.round ?? null,
        actionName: options.actionName ?? null,
        castRank: spellModule ? resolveCastRank(spellModule, action.castRank, tempActiveActor.level) : null,
        casterDC: spellModule ? (getStat(adjustedActiveActor.stats, "dc") ?? null) : null,
    };

    actionInfo.forEach(target => {
        let affectedChar = updatedChars[target.id];
        //Don't early-return: activeActor-targeted effects (e.g. Stand) still need to run even when affectedChar is absent
        const prevHealth = affectedChar?.stats.currentHealth ?? 0;
        /*
            One damage instance per damage type, not one per effect: a Strike's weapon dice, its
            deadly or fatal die and its crit spec bonus are resisted together. Two ledgers because the
            log reports an exact average beside the whole number that actually leaves a hit point, and
            each has to spend the instance's resistance once on its own terms.
        */
        const budget = createDamageBudget(affectedChar ?? {});
        /*
            Avg mode's damage is fractional by nature and a hit point is not. Splitting a Strike across
            the degrees it might land on multiplies the places a rounding could happen, so the running
            total is floored once for the whole action rather than once per effect: each effect takes
            off however much of the floored total the effects before it did not.
        */
        let exactDealt = 0;
        let wholeDealt = 0;
        const wholePartOf = (value) => {
            exactDealt += value;
            const share = Math.max(0, Math.floor(exactDealt) - wholeDealt);
            wholeDealt += share;
            return share;
        };

        target.effects.forEach(effect => {
            switch (effect.type) {
                case "damage": {
                    if (!affectedChar) break;
                    //Persistent damage creates a condition handled below; no immediate HP loss on application (PF2e rule)
                    if (effect.category === "persistent") break;
                    /*
                        Which instance this effect belongs to. Luck and choose land on one outcome, so
                        every effect of a type shares an instance; avg weighs each outcome on its own,
                        and scales that instance's resistance by the same chance its dice carry.
                    */
                    const groupKey = effect._outcomeKey ?? "";
                    const scale = effect._outcomeChance ?? 1;
                    if (diceMode === "luck") {
                        //Roll dice and capture individual results for the hover tooltip.
                        //effect.multiplier may be undefined for automatic actions; default to 1x.
                        const detailed = sumOfDiceDetailed(effect.number, effect.multiplier ?? 1, damageRng);
                        effect._diceRolls = detailed.rolls;
                        effect._bonusRolls = detailed.bonusRolls;
                        effect._diceModifier = effect.number.modifier;
                        effect._diceMultiplier = detailed.multiplier;
                        const { value, mods } = budget(detailed.total, effect.damageType, effect.category, groupKey, scale);
                        const dealt = wholePartOf(value);
                        effect._rawDamage = dealt;
                        effect._damageModifiers = mods;
                        //Temp HP (e.g. from Rage) absorbs damage before real HP
                        effect._tempHPAbsorbed = tempHPAbsorbed(affectedChar.stats, dealt);
                        affectedChar = { ...affectedChar, stats: { ...affectedChar.stats, ...applyDamageToPools(affectedChar.stats, dealt) } };
                    } else {
                        //Avg/choose: always deterministic.
                        //avgMultiplier is set by formatAction for roll-based actions; fall back to effect.multiplier ?? 1 for automatic.
                        const avgMult = effect.avgMultiplier !== undefined ? effect.avgMultiplier : (effect.multiplier ?? 1);
                        /*
                            Resisted at full precision and rounded once at the end: a Strike is split
                            across several effects, so rounding each one first would lose most of a
                            point per degree
                        */
                        const { value, mods } = budget(exactAvgOfDice(effect.number, avgMult), effect.damageType, effect.category, groupKey, scale);
                        const dealt = wholePartOf(value);
                        effect._rawDamage = dealt;
                        //What the log reports. _rawDamage is what a hit point loses, so it stays whole
                        effect._rawDamageExact = value;
                        effect._damageModifiers = mods;
                        //Temp HP (e.g. from Rage) absorbs damage before real HP
                        effect._tempHPAbsorbed = tempHPAbsorbed(affectedChar.stats, dealt);
                        affectedChar = { ...affectedChar, stats: { ...affectedChar.stats, ...applyDamageToPools(affectedChar.stats, dealt) } };
                    }
                    updatedChars[target.id] = affectedChar;
                    break;
                }
                case "healing": {
                    if (!affectedChar) break;
                    const maxHealth = affectedChar.stats.maxHealth ?? affectedChar.stats.attributes?.hp ?? 0;
                    if (diceMode === "luck") {
                        //Roll dice and capture individual results for the hover tooltip.
                        //effect.multiplier may be undefined for automatic actions; default to 1x.
                        const detailed = sumOfDiceDetailed(effect.number, effect.multiplier ?? 1, damageRng);
                        effect._diceRolls = detailed.rolls;
                        effect._bonusRolls = detailed.bonusRolls;
                        effect._diceModifier = effect.number.modifier;
                        effect._diceMultiplier = detailed.multiplier;
                        effect._rawHealing = Math.max(0, detailed.total);
                        affectedChar = { ...affectedChar, stats: { ...affectedChar.stats, currentHealth: Math.min(maxHealth, Math.max(0, affectedChar.stats.currentHealth + detailed.total)) } };
                    } else {
                        //Avg/choose: always deterministic.
                        const avgMult = effect.avgMultiplier !== undefined ? effect.avgMultiplier : (effect.multiplier ?? 1);
                        effect._rawHealing = avgOfDice(effect.number, avgMult);
                        effect._rawHealingExact = exactAvgOfDice(effect.number, avgMult);
                        affectedChar = { ...affectedChar, stats: { ...affectedChar.stats, currentHealth: Math.min(maxHealth, Math.max(0, affectedChar.stats.currentHealth + effect._rawHealing)) } };
                    }
                    updatedChars[target.id] = affectedChar;
                    break;
                }
                case "addCondition":
                case "removeCondition":
                    if (effect.target === "activeActor") {
                        //The creature on the other side of this action, for a one-sided condition
                        [mutableActiveActor] = conditionResolution([mutableActiveActor], effect, { ...provenance, opponentId: target.id });
                    } else {
                        if (!affectedChar) break;
                        [affectedChar] = conditionResolution([affectedChar], effect, { ...provenance, opponentId: tempActiveActor.id });
                        updatedChars[target.id] = affectedChar;
                    }
                    break;
                case "tempHP":
                    //Grant temporary HP (e.g. Barbarian Rage). Doesn't stack - keeps the higher pool.
                    if (effect.target === "activeActor") {
                        mutableActiveActor = { ...mutableActiveActor, stats: grantTempHP(mutableActiveActor.stats, effect.value) };
                    } else if (affectedChar) {
                        affectedChar = { ...affectedChar, stats: grantTempHP(affectedChar.stats, effect.value) };
                        updatedChars[target.id] = affectedChar;
                    }
                    break;
            }
        });

        if (affectedChar) {
            target.resolvedDamage = Math.max(0, prevHealth - affectedChar.stats.currentHealth);
            //Sum uncapped damage/healing per target so frontend can compute theoretical HP for ignoreHP recap
            target.rawDamage = target.effects.filter(e => e.type === "damage").reduce((s, e) => s + (e._rawDamage ?? 0), 0);
            target.rawHealing = target.effects.filter(e => e.type === "healing").reduce((s, e) => s + (e._rawHealing ?? 0), 0);

            /*
                The log's outcome popup shows what each degree would deal, resistances included. Each
                degree is its own damage instance, so each gets its own pair of ledgers rather than
                spending one degree's resistance out of another's.
            */
            if (target.outcomeEffects) {
                const multTable = target.reverseOutcome ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE;
                target.outcomeEffects = Object.fromEntries(
                    Object.entries(target.outcomeEffects).map(([key, outcomeData]) => {
                        const outcomeBudget = createDamageBudget(affectedChar);
                        const outcomeExact = createDamageBudget(affectedChar);
                        return [
                            key,
                            {
                                ...outcomeData,
                                effects: (outcomeData?.effects ?? []).map(eff => {
                                    if (eff.type !== "damage") return eff;
                                    const mult = eff.multiplier != null ? eff.multiplier : (multTable[key] ?? 1);
                                    const { value, mods } = outcomeBudget(avgOfDice(eff.number, mult), eff.damageType, eff.category);
                                    return {
                                        ...eff,
                                        //The multiplier the outcome tier settled on, so the log can name it
                                        _avgMultiplier: mult,
                                        _rawDamage: value,
                                        _rawDamageExact: outcomeExact(exactAvgOfDice(eff.number, mult), eff.damageType, eff.category).value,
                                        _damageModifiers: mods,
                                    };
                                })
                            }
                        ];
                    })
                );
            }

            /*
                What the same roll would have averaged, resistances included, so the log's luck delta
                is not skewed by a modifier formatAction could not see: it works avgDamage out before
                the target's resistances are known. This is the sum avg mode itself resolves - each
                degree's own dice, resisted as one instance, weighted by how likely that degree was.
            */
            if (target.avgDamage !== undefined && target.outcomeEffects && target.chanceOfOutcome) {
                target.avgDamage = Math.round(
                    Object.entries(target.outcomeEffects).reduce((sum, [key, outcomeData]) => {
                        const chance = target.chanceOfOutcome[key] ?? 0;
                        if (chance <= 0) return sum;
                        return sum + chance * (outcomeData?.effects ?? [])
                            .filter(e => e.type === "damage")
                            .reduce((s, e) => s + (e._rawDamageExact ?? 0), 0);
                    }, 0)
                );
            }

            //Auto-apply persistent damage conditions from effects with category "persistent"
            //Immune targets skip entirely; resistance/weakness handled by the frontend's end-of-turn tick
            for (const e of target.effects.filter(ef => ef.type === "damage" && ef.category === "persistent" && ef.damageType)) {
                const type = e.damageType.toLowerCase().trim();
                if ((affectedChar.immunities ?? []).some(i => i.toLowerCase() === type)) continue;
                const mult = diceMode === "luck" ? (e.multiplier ?? 1) : 1;
                //Luck mode: roll actual dice; avg/choose: use average
                const amount = diceMode === "luck"
                    ? Math.max(1, sumOfDice(e.number, mult, damageRng))
                    : Math.max(1, Math.round(avgOfDice(e.number, mult)));
                const fullName = `persistent ${type}`;
                const existing = (affectedChar.effects || []).find(ef => ef.slug === fullName);
                if (existing) {
                    //PF2e: same damage type doesn't stack - keep the higher amount
                    if (amount > existing.value) {
                        affectedChar = { ...affectedChar, effects: (affectedChar.effects || []).map(ef =>
                            ef.slug === fullName ? { ...ef, value: amount } : ef
                        )};
                        updatedChars[target.id] = affectedChar;
                    }
                } else {
                    affectedChar = { ...affectedChar, effects: [...(affectedChar.effects || []),
                        {
                            slug: fullName, value: amount, damageType: type,
                            duration: { type: "flatCheck", ...(e.recoveryDC ? { dc: e.recoveryDC } : {}) },
                            source: buildConditionSource(fullName, provenance),
                        }
                    ]};
                    updatedChars[target.id] = affectedChar;
                }
            }
        }
    });

    /*
        A condition that buys one Strike (Inner Upheaval) is spent by making it, hit or miss, so it
        leaves once the action has resolved rather than riding the rest of the turn.
    */
    const consumed = new Set(action.actionData?.consumesConditions ?? []);
    if (consumed.size > 0) {
        mutableActiveActor = {
            ...mutableActiveActor,
            effects: (mutableActiveActor.effects ?? []).filter(e => !consumed.has(e.slug)),
        };
    }

    /*
        Once-per-turn riders (the ranger's precision edge) are spent by the Strike that lands. Luck
        resolves a real outcome and avg applies its most likely one, so both are known here; choose
        has no outcome yet, and the frontend spends them when a hit is committed.
    */
    const spentThisAction = actionInfo.flatMap(t =>
        HIT_OUTCOMES.has(t.outcomeKey ?? t.mostLikelyKey) ? spendsFromEffects(t.effects) : []
    );
    if (spentThisAction.length > 0) {
        mutableActiveActor = {
            ...mutableActiveActor,
            spentRiders: [...new Set([...(mutableActiveActor.spentRiders ?? []), ...spentThisAction])],
        };
    }

    //An off-guard bought against this Strike alone is spent by making it (see injectStrikeAugments)
    for (const { targetId, slug } of action.actionData?.consumesTargetConditions ?? []) {
        const char = updatedChars[targetId];
        if (!char) continue;
        updatedChars[targetId] = { ...char, effects: (char.effects ?? []).filter(e => e.slug !== slug) };
    }

    //The derived off-guard was only ever for this roll: it is not a condition anyone applied, so it
    //must not come back out and settle on the target's card.
    const resolvedTargetCharacters = adjustedTargetCharacters.map(c => {
        const resolved = updatedChars[c.id];
        return (resolved?.effects ?? []).some(e => e._derived)
            ? { ...resolved, effects: resolved.effects.filter(e => !e._derived) }
            : resolved;
    });

    //For choose mode, collect pre-resolved outcomes per target so frontend can apply the chosen one
    let pendingOutcomes = null;
    if (diceMode === "choose") {
        const chooseEntries = actionInfo.filter(e => e.isChooseMode);
        if (chooseEntries.length > 0) {
            pendingOutcomes = chooseEntries.map(e => {
                const charRef = adjustedTargetCharacters.find(c => c.id === e.id);
                //Apply resistance/weakness/immunity to precomputed resolvedValues per outcome
                const resolvedOutcomes = {};
                const multTable = e.reverseOutcome ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE;
                Object.entries(e.resolvedOutcomes ?? {}).forEach(([key, effects]) => {
                    //Apply resistance/weakness/immunity to precomputed resolvedValues, once per damage
                    //instance: the outcome the player picks is one blow, however many dice it is made of
                    const outcomeBudget = createDamageBudget(charRef ?? {});
                    //A second ledger, because each has to spend the resistance once on its own terms
                    const exactBudget = createDamageBudget(charRef ?? {});
                    const adjusted = effects.map(eff => {
                        if (eff.type !== "damage" || eff.resolvedValue == null) return eff;
                        return {
                            ...eff,
                            resolvedValue: outcomeBudget(eff.resolvedValue, eff.damageType, eff.category).value,
                            exactValue: exactBudget(eff.exactValue ?? eff.resolvedValue, eff.damageType, eff.category).value,
                        };
                    });
                    //Add persistent condition effects for outcomes that deal damage
                    const tableMult = multTable[key] ?? 0;
                    const persistAdd = tableMult > 0
                        ? effects
                            .filter(eff => eff.type === "damage" && eff.category === "persistent" && eff.damageType)
                            .flatMap(eff => {
                                const type = eff.damageType.toLowerCase().trim();
                                if ((charRef?.immunities ?? []).some(i => i.toLowerCase() === type)) return [];
                                //Respect explicit multiplier:1 on crit-spec effects so they don't get 2* for criticalSuccess
                                const mult = eff.multiplier != null ? eff.multiplier : tableMult;
                                if (mult <= 0) return [];
                                const amount = Math.max(1, Math.round(avgOfDice(eff.number, mult)));
                                return [{ type: "addCondition", condition: `persistent ${type}`, adjustBy: amount, exactValue: exactAvgOfDice(eff.number, mult), damageType: type, duration: { type: "flatCheck", ...(eff.recoveryDC ? { dc: eff.recoveryDC } : {}) } }];
                            })
                        : [];
                    resolvedOutcomes[key] = persistAdd.length > 0 ? [...adjusted, ...persistAdd] : adjusted;
                });
                return { id: e.id, side: charRef?.side, name: e.name, resolvedOutcomes, chances: e.chanceOfOutcome };
            });
        }
    }

    //Uncapped damage/healing dealt per target (sum of resistance-adjusted _rawDamage / _rawHealing,
    //ignoring remaining HP) - lets plan mode report true output and net-of-healing totals.
    const rawDamageByTarget = {};
    const rawHealingByTarget = {};
    //The same damage unfloored, for an expected value rather than a hit point
    const exactDamageByTarget = {};
    actionInfo.forEach(t => {
        if (t.id == null) return;
        const exact = t.effects.reduce((sum, e) => sum + (e._rawDamageExact ?? 0), 0);
        if (exact) exactDamageByTarget[t.id] = (exactDamageByTarget[t.id] ?? 0) + exact;
        if (t.rawDamage) rawDamageByTarget[t.id] = (rawDamageByTarget[t.id] ?? 0) + t.rawDamage;
        if (t.rawHealing) rawHealingByTarget[t.id] = (rawHealingByTarget[t.id] ?? 0) + t.rawHealing;
    });

    /*
        The degree each target's roll came to. Present in the log, and the log is off in the sim's hot
        loop, so a thousand runs had no way of counting whether the Demoralize that fired 690 times
        actually landed. An automatic action rolls nothing and reports nothing.
    */
    const outcomeByTarget = {};
    actionInfo.forEach(t => {
        if (t.id != null && t.outcomeKey) outcomeByTarget[t.id] = t.outcomeKey;
    });

    //Step 4: Format logs and collect stats for the frontend (skipped in lite mode for the sim's hot loop)
    const log = options.lite ? null : logFormatter(actionInfo, diceMode);
    const actionStats = options.lite ? null : collectStats(actionInfo, diceMode, adjustedTargetCharacters, adjustedActiveActor, damageRng);
    return { updatedActiveActor: mutableActiveActor, updatedTargetCharacters: resolvedTargetCharacters, log, pendingOutcomes, actionStats, rawDamageByTarget, exactDamageByTarget, rawHealingByTarget, outcomeByTarget };
};
