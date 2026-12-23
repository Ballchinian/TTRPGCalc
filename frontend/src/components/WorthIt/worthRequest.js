import { isOutOfFight } from "../../../../backend/modules/encounter/legality.js";
import { getFeatureActions } from "../../data/classFeatures";
import { castableRanks, cantripRankFor, isCantrip } from "../../data/spellRanks";

const USUAL_STRIKES = 2;

const names = (list) => (Array.isArray(list) ? list : []);

/*
    Everything a creature could be asked to do here, as { type, name }. A weapon or spell deleted since
    it was put in the arsenal is left out.
*/
export function actionsFor(char, { session, allItems, globalActions, featureActions }) {
    const own = session[char.sourceID] ?? {};
    const existing = (type, picked, items) => names(picked)
        .filter(name => items?.some(item => item.name === name))
        .map(name => ({ type, name }));
    const features = getFeatureActions(char.classOption).filter(name => featureActions[name] && !globalActions[name]);
    return [
        ...existing("spell", own.selectedSpells, allItems.spells),
        ...existing("weapon", own.selectedWeapons, allItems.weapons),
        ...[...Object.keys(globalActions), ...features].map(name => ({ type: "global_action", name })),
    ];
}

export function moduleOf(action, { allItems, globalActions, featureActions }) {
    if (!action) return null;
    if (action.type === "global_action") return globalActions[action.name] ?? featureActions[action.name] ?? null;
    const items = action.type === "weapon" ? allItems.weapons : allItems.spells;
    return items?.find(item => item.name === action.name) ?? null;
}

export const ranksFor = (action, module) =>
    (action?.type === "spell" && module && !isCantrip(module.rank) ? castableRanks(module.rank) : []);

//A spell written for one target can reach several at a higher rank, as Fear does from 3rd
export const catchesMany = (action, module) => module?.targetType === "aoe" || action?.type === "spell";

//Everyone, when nobody is left standing, so there is still someone to aim at
function standing(creatures) {
    const up = creatures.filter(c => !isOutOfFight(c));
    return up.length ? up : creatures;
}

//An area starts out catching everyone still standing; anything else starts on the first of them
export function defaultTargets(module, foes) {
    if (!module || module.targetType === "self") return [];
    return (module.targetType === "aoe" ? standing(foes) : standing(foes).slice(0, 1)).map(f => f.id);
}

export function newOption(action, game, foes, level) {
    const module = moduleOf(action, game);
    const castRank = action.type !== "spell" ? null
        : isCantrip(module?.rank) ? cantripRankFor(level) : Math.max(1, module?.rank ?? 1);
    return { ...action, castRank, targetIds: defaultTargets(module, foes) };
}

//Until someone says otherwise, a creature makes two Strikes a turn with its first weapon
export function usualFor(char, { saved, opponents, session, allItems }) {
    const chosen = saved[char.id];
    const firstTargetId = standing(opponents)[0]?.id ?? null;
    if (chosen) {
        const targetId = opponents.some(o => o.id === chosen.targetId) ? chosen.targetId : firstTargetId;
        return { ...chosen, targetId };
    }
    const weapon = names(session[char.sourceID]?.selectedWeapons).find(name => allItems.weapons?.some(w => w.name === name));
    return weapon ? { type: "weapon", name: weapon, times: USUAL_STRIKES, targetId: firstTargetId } : null;
}

//Rolled initiative, with anyone who joined since at the end. Heroes then foes when none is rolled
export function turnOrder(heroes, foes, initiative) {
    const everyone = [...heroes, ...foes].map(c => c.id);
    const rolled = (initiative?.order ?? []).map(e => e.id).filter(id => everyone.includes(id));
    return { order: [...rolled, ...everyone.filter(id => !rolled.includes(id))], isRolled: rolled.length > 0 };
}

export function bonusesFrom(session, combatants) {
    return Object.fromEntries(combatants.map(({ sourceID }) => [sourceID, {
        offensive: session[sourceID]?.offensiveBonuses ?? {},
        defensive: session[sourceID]?.defensiveBonuses ?? {},
    }]));
}

const needsTarget = (option, game) => moduleOf(option, game)?.targetType !== "self";

//An option is ready once it still exists and has someone left on the board to hit
export function readyOption(option, combatants, game) {
    if (!option || !moduleOf(option, game)) return null;
    const targetIds = option.targetIds.filter(id => combatants.some(c => c.id === id));
    return targetIds.length || !needsTarget(option, game) ? { ...option, targetIds } : null;
}
