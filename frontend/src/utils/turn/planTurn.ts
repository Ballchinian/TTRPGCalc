import { getEligibleStrikeRider, traitSpendKey } from "../../data/classFeatures";
import { useGameDataStore, type SavedAction, type SavedItems } from "../../store/gameDataStore";
import { castCost, costLabel, type CastCost } from "../resources";
import type { RiderOption } from "../../../../backend/types/classFeature.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Dice } from "../../../../backend/utility/diceUtils.ts";
import type { DiceMode } from "../../data/diceModes";
import type { BattleState, BattleStore, PickedCharacter } from "../../store/battle/battleState";

export interface TurnChoices {
    strikeRider?: { optionId: string } | null;
    versatileDamageType?: string | null;
    movedBeforeStrike?: boolean;
    grip?: string | null;
    rangeIncrement?: number | null;
    castRank?: number | null;
    consume?: { slug: string } | null;
}

//A global action goes by its name, anything else as the saved item
interface LoadedAction {
    actionData: string | SavedAction | null;
    actionType: string;
}

export interface TurnPlan {
    actor: Combatant;
    targets: PickedCharacter[];
    choices: TurnChoices;
    action: LoadedAction;
    actionName: string;
    actionCost: number;
    spellCost: CastCost | null;
    round: number;
    diceMode: DiceMode;
    spentTrait: string | null;
    critSpec: { group: string | null; weaponDice: Dice | null };
}

type Planned = { plan: TurnPlan; refusal?: undefined } | { refusal: string; plan?: undefined };

const LIST_BY_TYPE: Partial<Record<string, keyof SavedItems>> = { weapon: "weapons", spell: "spells" };

const byName = <Item extends { name: string }>(items: Item[] | undefined, name: string) =>
    items?.find(item => item.name === name) ?? null;
const refuse = (refusal: string): Planned => ({ refusal });

//The selected targets are copies from when they were clicked, so each is looked up again
const liveTargets = ({ target, parties }: BattleState): PickedCharacter[] => (target.selectedTargetCharacters || []).map(picked =>
    (picked.side === "hero" ? parties.heroes : parties.foes).find(c => c.id === picked.id) || picked);

function pickedRider(actor: Combatant, weapon: SavedAction | null, strikeRider: TurnChoices["strikeRider"]) {
    if (!strikeRider || !weapon) return null;
    return getEligibleStrikeRider(actor, weapon)?.options.find(o => o.id === strikeRider.optionId) ?? null;
}

function actionCostOf({ action, settings }: BattleState, weapon: SavedAction | null, rider: RiderOption | null) {
    if (settings.autoActions) return 0;
    const { featureActions, spellData } = useGameDataStore.getState();
    const featureCost = featureActions?.[action.selected]?.actionCost;
    if (featureCost === "reaction") return 0;
    const listed = rider?.actionCost ?? weapon?.actionCost ?? byName(spellData, action.selected)?.actionCost;
    if (listed != null) return listed;
    if (typeof featureCost === "number") return featureCost;
    return action.selectedType === "global_action" || !action.selectedType ? 1 : 0;
}

const tooFewActions = (name: string, cost: number) =>
    (cost > 1 ? `${name} costs ${cost} actions, and there are not that many left` : "No actions left to spend");

async function loadAction({ selected, selectedType }: BattleState["action"]): Promise<LoadedAction> {
    const list = LIST_BY_TYPE[selectedType];
    if (!list) return { actionData: selected, actionType: selectedType || "global_action" };
    const find = () => byName(useGameDataStore.getState().allItems[list], selected);
    if (!find()) await useGameDataStore.getState().refreshItems();
    return { actionData: find(), actionType: selectedType };
}

//The striking rune is stored apart from the weapon's own dice
function weaponDice(weapon: LoadedAction["actionData"]): Dice | null {
    if (!weapon || typeof weapon === "string") return null;
    const base = weapon.outcomes?.success?.effects?.find(e => e.type === "damage")?.number;
    if (!base) return null;
    return weapon.striking ? { ...base, numRolled: (base.numRolled ?? 0) + weapon.striking } : base;
}

function critSpecOf(actor: Combatant, weapon: SavedAction | null, { actionData, actionType }: LoadedAction) {
    const group = actor.critSpec && actionType === "weapon" ? weapon?.group ?? null : null;
    return { group, weaponDice: group ? weaponDice(actionData) : null };
}

function missingChoice(targets: PickedCharacter[], action: BattleState["action"]) {
    if (!targets.length && action.targetType !== "self") return "Please select target characters";
    return action.selected ? null : "No action selected";
}

export async function planTurn(battle: BattleStore, choices: TurnChoices): Promise<Planned> {
    const { target, action, settings } = battle;
    const actor = battle.getCharByRef(target.activeActor);
    if (!actor) return refuse("Please select an active actor");
    const targets = liveTargets(battle);
    const missing = missingChoice(targets, action);
    if (missing) return refuse(missing);

    const weapon = byName(useGameDataStore.getState().allItems.weapons, action.selected);
    const rider = pickedRider(actor, weapon, choices.strikeRider);
    if (rider?.spentReason) return refuse(`${rider.label}: ${rider.spentReason}.`);

    const actionCost = actionCostOf(battle, weapon, rider);
    if (!settings.autoActions && !battle.canSpendActions(target.activeActor, actionCost)) {
        return refuse(tooFewActions(rider?.label ?? action.selected, actionCost));
    }

    const loaded = await loadAction(action);
    if (!loaded.actionData) return refuse(`Could not find action data for "${action.selected}". Try reselecting the action.`);

    const spellCost = loaded.actionType === "spell" && typeof loaded.actionData !== "string"
        ? castCost(loaded.actionData, choices.castRank ?? null)
        : null;
    if (spellCost && !battle.canAffordCast(target.activeActor, spellCost)) {
        return refuse(`No ${costLabel(spellCost)} left to spend.`);
    }

    return {
        plan: {
            actor, targets, choices, action: loaded, actionName: action.selected, actionCost, spellCost,
            round: battle.round ?? 1, diceMode: settings.diceMode,
            spentTrait: rider?.oncePerTurnTrait ? traitSpendKey(rider.oncePerTurnTrait) : null,
            critSpec: critSpecOf(actor, weapon, loaded),
        },
    };
}
