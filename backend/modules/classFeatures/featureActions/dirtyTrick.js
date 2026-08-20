//Rascal swashbuckler bravado action. Counts as an attack (so it uses/raises MAP). Its bravado payoff
//is panache on a success, injected by injectGrants for a Rascal.
export default {
    name: "Dirty Trick",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "attack" }, { name: "manipulate" }],
    check: { actorStat: "thievery", targetStat: "reflex", reverseOutcome: false },
    /*
        Clumsy 1 either way; only how it ends differs. A critical success lasts until the target
        spends an Interact action, which no turn structure here can spend, so it is manual: remove
        it by hand when the target clears the impediment.
    */
    outcomes: {
        criticalSuccess: { text: "Clumsy 1 until the target spends an Interact action to clear it.", effects: [
            { type: "addCondition", condition: "clumsy", adjustBy: 1, target: "targetCharacters", duration: { type: "manual" } },
        ]},
        success: { text: "Clumsy 1 for 1 round.", effects: [
            { type: "addCondition", condition: "clumsy", adjustBy: 1, target: "targetCharacters", duration: { type: "rounds", remaining: 1 } },
        ]},
        failure: { text: "Your dirty trick fails.", effects: [] },
        criticalFailure: { text: "Your dirty trick backfires and you fall prone.", effects: [
            { type: "addCondition", condition: "prone", target: "activeActor", duration: { type: "manual" } },
        ]},
    },
    description: "A Rascal's Dirty Trick: a Thievery check against the target's Reflex DC that counts as an attack, leaving the target clumsy 1. On a success you gain panache. A Rascal's version also imposes a -10 circumstance penalty to the target's Speed, which there is nothing here to apply it to.",
};
