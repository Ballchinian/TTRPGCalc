import type { ActionTemplate } from "../../../types/action.ts";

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
        it by hand when the target clears the impediment. Only a Rascal can take this action, so the
        Rascal's -10 circumstance penalty to Speed rides along with the clumsy on the same terms.
    */
    outcomes: {
        criticalSuccess: { text: "Clumsy 1 and -10 ft Speed until the target spends an Interact action to clear it.", effects: [
            { type: "addCondition", condition: "clumsy", adjustBy: 1, target: "targetCharacters", duration: { type: "manual" } },
            { type: "addCondition", condition: "dirty-trick", target: "targetCharacters", duration: { type: "manual" } },
        ]},
        success: { text: "Clumsy 1 and -10 ft Speed for 1 round.", effects: [
            { type: "addCondition", condition: "clumsy", adjustBy: 1, target: "targetCharacters", duration: { type: "rounds", remaining: 1 } },
            { type: "addCondition", condition: "dirty-trick", target: "targetCharacters", duration: { type: "rounds", remaining: 1 } },
        ]},
        failure: { text: "Your dirty trick fails.", effects: [] },
        criticalFailure: { text: "Your dirty trick backfires and you fall prone.", effects: [
            { type: "addCondition", condition: "prone", target: "activeActor", duration: { type: "manual" } },
        ]},
    },
    description: "A Rascal's Dirty Trick: a Thievery check against the target's Reflex DC that counts as an attack, leaving the target clumsy 1 and -10 feet of Speed. On a success you gain panache.",
} satisfies ActionTemplate;
