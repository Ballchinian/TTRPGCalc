import type { BattleState } from "./battleState";

export const initialState: BattleState = {
    ownerUserID: null,
    parties: { heroes: [], foes: [] },
    target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
    action: { selected: "", selectedType: "", targetType: "", choosing: false },
    settings: {
        diceMode: "avg",
        autoActions: true,
        autoMAP: true,
        autoDecrementConditions: true,
        ignoreHP: false,
        compactCards: false,
        hotkeys: true,
    },
    round: 1,
    log: {},
    error: "",
    pendingAction: null,
    pendingNichePrompts: [],
    expiringConditions: [],
    persistCheckResults: [],
    initiative: { order: [], turnIndex: 0 },
};
