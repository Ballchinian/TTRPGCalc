export const initialState = {
    //Which user the persisted battle belongs to, so another account doesn't load it (see claimForUser)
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
        //Strips the card back to name, health, actions and conditions, for a six versus six board
        compactCards: false,
    },
    round: 1,
    log: {},
    error: "",
    pendingAction: null,
    pendingNichePrompts: [],
    expiringConditions: [],
    persistCheckResults: [],
    /*
        Initiative order. `order` is the rolled/arranged turn list ([] = not rolled), each entry
        { side, id, sourceID, name, perception, roll, total }; `turnIndex` points at whose turn it is.
        Battle data - persists and resets with the battle.
    */
    initiative: { order: [], turnIndex: 0 },
};
