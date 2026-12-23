import { RECAP_TOGGLE_DEFAULTS } from "../../data/recapViews";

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
        capOverkill: false,
        //Strips the card back to name, health, actions and conditions, for a six versus six board
        compactCards: false,
        //Here rather than in the recap component so a reading set up over a fight survives closing it
        recapToggles: { ...RECAP_TOGGLE_DEFAULTS },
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
    /*
        { id, name } of the saved-battle slot this battle was loaded from (or was last saved into),
        so the Save dialog can default to updating that slot rather than making the user guess which
        one to overwrite. null for a fresh battle that has never been saved.
    */
    loadedBattle: null,
    /*
        Fingerprint of the battle as it stood the last time it was saved or loaded (see
        battleSnapshot.js). Compared against the live battle to tell whether loading another one would
        throw work away. null means nothing has been saved, so anything present is unsaved.
    */
    lastSavedSignature: null,
};
