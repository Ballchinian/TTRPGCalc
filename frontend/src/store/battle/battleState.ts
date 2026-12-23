import type { StoreApi } from "zustand";
import type { StoredCharacter } from "../../../../backend/modules/encounter/combatant.ts";
import type { ActionContext } from "../../../../backend/modules/encounter/commit.ts";
import type { ExpiryNotice, RecoveryCheck } from "../../../../backend/modules/encounter/turn.ts";
import type { LogLine } from "../../../../backend/modules/resolveActionHelper/logFormatter.ts";
import type { Outcome } from "../../../../backend/data/outcomeDefs.ts";
import type { ActionModule } from "../../../../backend/types/action.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Side } from "../../../../backend/types/condition.ts";
import type { PendingOutcome } from "../../../../backend/types/resolution.ts";
import type { Dice } from "../../../../backend/utility/diceUtils.ts";
import type { CastCost } from "../../../../backend/utility/resources.ts";
import type { DiceMode } from "../../data/diceModes";

export interface CharacterRef {
    side: Side;
    id: string;
    sourceID?: string;
}

//A copy of the character from when it was clicked, or only its reference if it was gone by then
export type PickedCharacter = CharacterRef & Partial<Combatant>;

export interface Parties {
    heroes: Combatant[];
    foes: Combatant[];
}

export type TargetMode = "activeActor" | "targetCharacters";

export type TargetType = ActionModule["targetType"] | "";

interface Targeting {
    mode: TargetMode | null;
    activeActor: PickedCharacter | null;
    selectedTargetCharacters: PickedCharacter[];
}

interface ActionChoice {
    selected: string;
    selectedType: string;
    targetType: TargetType;
    choosing: boolean;
}

export interface BattleSettings {
    diceMode: DiceMode;
    autoActions: boolean;
    autoMAP: boolean;
    autoDecrementConditions: boolean;
    ignoreHP: boolean;
    compactCards: boolean;
    hotkeys: boolean;
}

export interface BattleLog {
    lines?: LogLine[];
    mainLine?: string;
}

export interface InitiativeEntry extends CharacterRef {
    name: string;
    perception: number;
    roll: number | null;
    total: number;
}

export interface Initiative {
    order: InitiativeEntry[];
    turnIndex: number;
}

export interface TurnContext extends ActionContext {
    actorSide: Side;
}

interface UnappliedAction {
    actionContext: TurnContext;
    consume: { side: Side; id: string; slug: string } | null;
    ignoreHP: boolean;
}

export interface ResolvedAction extends UnappliedAction {
    mode: "auto";
    updatedTargets: Combatant[];
}

export interface PendingTarget extends PendingOutcome {
    side: Side;
}

export interface OutcomeChoice extends UnappliedAction {
    mode: "choose";
    perTarget: PendingTarget[];
    chosenOutcomes: Record<string, Outcome>;
    critSpecGroup: string | null;
    critSpecWeaponDice: Dice | null;
}

export type PendingAction = ResolvedAction | OutcomeChoice;

export type SaveResult = "passed" | "failed";

export interface RollDisplay {
    roll: number;
    total: number;
    dc: number;
    outcome: SaveResult;
    label: string;
}

interface PromptBase {
    id: string;
    title: string;
    description: string;
}

export interface CreaturePrompt extends PromptBase {
    type: "characterSelect";
    characters: { id: string; name: string }[];
    onResolve: (id: string | null) => void;
}

export interface SavePrompt extends PromptBase {
    type: "saveCondition";
    conditionLabel: string;
    mode: DiceMode;
    onResolve: (outcome: string | null) => void;
    predetermined?: SaveResult;
    probability?: number;
    rollDisplay?: RollDisplay;
}

export type NichePrompt = CreaturePrompt | SavePrompt;

export type ExpiryAnswer = "sustain" | "remove" | "keep";

export interface BattleState {
    ownerUserID: string | null;
    parties: Parties;
    target: Targeting;
    action: ActionChoice;
    settings: BattleSettings;
    round: number;
    log: BattleLog;
    error: string;
    pendingAction: PendingAction | null;
    pendingNichePrompts: NichePrompt[];
    expiringConditions: ExpiryNotice[];
    persistCheckResults: RecoveryCheck[];
    initiative: Initiative;
}

export type ChangeCombatant = (char: Combatant) => Combatant;

type MaybeRef = CharacterRef | null | undefined;

export interface PartyActions {
    addHero: (char: StoredCharacter) => void;
    addFoe: (char: StoredCharacter) => void;
    updateCharacterInList: (side: Side, id: string, change: ChangeCombatant) => void;
    deleteCharacterFromList: (side: Side, id: string) => void;
    getCharByRef: (ref: MaybeRef) => Combatant | null;
    syncPartyStats: (savedCharacters: StoredCharacter[]) => void;
}

export interface TurnActions {
    endTurn: (id: string) => void;
    endRound: () => void;
    clearPersistChecks: () => void;
    takeObviousAction: (ref: CharacterRef, instanceIds?: string[]) => void;
}

export interface SpendingActions {
    canSpendActions: (ref: MaybeRef, cost: number) => boolean;
    spendActions: (ref: CharacterRef, cost: number) => void;
    canAffordCast: (ref: MaybeRef, cost: CastCost | null) => boolean;
    spendCast: (ref: MaybeRef, cost: CastCost | null) => void;
    refillResources: (side: Side, id: string) => void;
}

export interface InitiativeActions {
    rollInitiative: (mode: DiceMode) => void;
    setInitiativeOrder: (order: InitiativeEntry[]) => void;
    reorderInitiative: (from: number, to: number) => void;
    clearInitiative: () => void;
    setCurrentTurn: (turnIndex: number) => void;
    nextTurn: () => void;
}

export interface TargetingActions {
    toggleTargetActiveActor: () => void;
    toggleTargetCharacters: () => void;
    selectTarget: (side: Side, id: string, sourceID?: string) => void;
    dropTargets: (ids: string[]) => void;
    setSelectedAction: (selected: string, targetType: TargetType, selectedType?: string) => void;
    setChoosingAction: (choosing: boolean) => void;
    resetTargetMode: () => void;
}

export interface NoticeActions {
    setLog: (log: BattleLog) => void;
    setError: (error: string) => void;
    setPendingAction: (pendingAction: PendingAction) => void;
    clearPendingAction: () => void;
    addNichePrompt: (prompt: NichePrompt) => void;
    resolveNichePrompt: () => void;
    dismissExpiringCondition: (charId: string, effectName: string, action: ExpiryAnswer) => void;
}

export interface SessionActions {
    updateSetting: <Key extends keyof BattleSettings>(key: Key, value: BattleSettings[Key]) => void;
    claimForUser: (userID: string | null) => boolean;
    resetBattle: () => void;
}

export type BattleStore = BattleState & PartyActions & TurnActions & SpendingActions & InitiativeActions
    & TargetingActions & NoticeActions & SessionActions;

export type SetBattle = StoreApi<BattleStore>["setState"];
export type GetBattle = StoreApi<BattleStore>["getState"];
