import { isOutOfFight } from "../../../../backend/modules/encounter/legality.ts";
import { getFeatureActions } from "../../data/classFeatures";
import { castableRanks, cantripRankFor, isCantrip, rankLabel } from "../../data/spellRanks";
import type { CatalogAction } from "../../../../backend/modules/encounter/catalog.ts";
import type { ChosenAction } from "../../../../backend/modules/worth/outcomes.ts";
import type { SheetBonuses } from "../../../../backend/modules/worth/pathfinder/findOutcome.ts";
import type { Usual } from "../../../../backend/modules/worth/timeline.ts";
import type { ActionTemplate } from "../../../../backend/types/action.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { GameData, SavedAction } from "../../store/gameDataStore";
import type { PickedOption, PickedUsual, UsualPicks } from "../../store/worthStore";
import type { BattleSession } from "../../utils/battleSession";
import type { PickerDetails } from "./OptionPicker";
import type { Named } from "./worthWords";

export interface Game extends Pick<GameData, "allItems" | "globalActions" | "featureActions"> {
    session: BattleSession;
}

interface UsualContext extends Pick<Game, "session" | "allItems"> {
    saved: UsualPicks;
    opponents: Combatant[];
}

type MaybeModule = CatalogAction | ActionTemplate | null;

const USUAL_STRIKES = 2;

const names = (list?: string[]) => (Array.isArray(list) ? list : []);

export function actionsFor(char: Pick<Combatant, "sourceID" | "classOption">, { session, allItems, globalActions, featureActions }: Game): ChosenAction[] {
    const own = session[char.sourceID] ?? {};
    const existing = (type: string, picked?: string[], items?: SavedAction[]) => names(picked)
        .filter(name => items?.some(item => item.name === name))
        .map(name => ({ type, name }));
    const features = getFeatureActions(char.classOption).filter(name => featureActions[name] && !globalActions[name]);
    return [
        ...existing("spell", own.selectedSpells, allItems.spells),
        ...existing("weapon", own.selectedWeapons, allItems.weapons),
        ...[...Object.keys(globalActions), ...features].map(name => ({ type: "global_action", name })),
    ];
}

export function moduleOf(action: ChosenAction | null, { allItems, globalActions, featureActions }: Omit<Game, "session">): MaybeModule {
    if (!action) return null;
    if (action.type === "global_action") return globalActions[action.name] ?? featureActions[action.name] ?? null;
    const items = action.type === "weapon" ? allItems.weapons : allItems.spells;
    return items?.find(item => item.name === action.name) ?? null;
}

const ranksFor = (action: ChosenAction | null, module: MaybeModule) =>
    (action?.type === "spell" && module && !isCantrip(module.rank) ? castableRanks(module.rank) : []);

//A spell written for one target can reach several at a higher rank, as Fear does from 3rd
export const catchesMany = (action: ChosenAction | null, module: MaybeModule) => module?.targetType === "aoe" || action?.type === "spell";

export function detailsFor(option: PickedOption | null, game: Game, creatures: Named[]): PickerDetails | null {
    const module = moduleOf(option, game);
    if (!module) return null;
    const many = catchesMany(option, module);
    return {
        description: module.description,
        castLevels: ranksFor(option, module).map(rank => ({ value: rank, label: `${rankLabel(rank)} rank` })),
        targeting: module.targetType === "self" ? null : { legend: many ? "Who it hits" : "Target", most: many ? Infinity : 1, creatures },
    };
}

function standing(creatures: Combatant[]) {
    const up = creatures.filter(c => !isOutOfFight(c));
    return up.length ? up : creatures;
}

export function defaultTargets(module: MaybeModule, foes: Combatant[]) {
    if (!module || module.targetType === "self") return [];
    return (module.targetType === "aoe" ? standing(foes) : standing(foes).slice(0, 1)).map(f => f.id);
}

export function newOption(action: ChosenAction, game: Game, foes: Combatant[], level: number): PickedOption {
    const module = moduleOf(action, game);
    const castRank = action.type !== "spell" ? null
        : isCantrip(module?.rank) ? cantripRankFor(level) : Math.max(1, module?.rank ?? 1);
    return { ...action, castRank, targetIds: defaultTargets(module, foes) };
}

export function usualFor(char: Pick<Combatant, "id" | "sourceID">, { saved, opponents, session, allItems }: UsualContext): PickedUsual | null {
    const chosen = saved[char.id];
    const firstTargetId = standing(opponents)[0]?.id ?? null;
    if (chosen) {
        const targetId = opponents.some(o => o.id === chosen.targetId) ? chosen.targetId : firstTargetId;
        return { ...chosen, targetId };
    }
    const weapon = names(session[char.sourceID]?.selectedWeapons).find(name => allItems.weapons?.some(w => w.name === name));
    return weapon ? { type: "weapon", name: weapon, times: USUAL_STRIKES, targetId: firstTargetId } : null;
}

export function attacksFrom(usualById: UsualPicks): Usual {
    return Object.fromEntries(Object.entries(usualById).map(([id, usual]) =>
        [id, usual?.targetId ? { ...usual, targetId: usual.targetId } : undefined]));
}

type WithId = Pick<Combatant, "id">;

export function turnOrder(heroes: WithId[], foes: WithId[], initiative?: { order?: WithId[] }) {
    const everyone = [...heroes, ...foes].map(c => c.id);
    const rolled = (initiative?.order ?? []).map(e => e.id).filter(id => everyone.includes(id));
    return { order: [...rolled, ...everyone.filter(id => !rolled.includes(id))], isRolled: rolled.length > 0 };
}

export function bonusesFrom(session: BattleSession, combatants: Pick<Combatant, "sourceID">[]): SheetBonuses {
    return Object.fromEntries(combatants.map(({ sourceID }) => [sourceID, {
        offensive: session[sourceID]?.offensiveBonuses ?? {},
        defensive: session[sourceID]?.defensiveBonuses ?? {},
    }]));
}

const needsTarget = (option: PickedOption, game: Game) => moduleOf(option, game)?.targetType !== "self";

export function readyOption(option: PickedOption | null, combatants: WithId[], game: Game): PickedOption | null {
    if (!option || !moduleOf(option, game)) return null;
    const targetIds = option.targetIds.filter(id => combatants.some(c => c.id === id));
    return targetIds.length || !needsTarget(option, game) ? { ...option, targetIds } : null;
}
