//Fencer swashbuckler bravado action (also a general Deception action): Deception vs observers'
//Perception DC to become hidden. Bravado payoff is panache on a success.
export default {
    name: "Create a Diversion",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "mental" }, { name: "manipulate" }],
    check: { actorStat: "deception", targetStat: "perception", reverseOutcome: false },
    //Hidden sits on the diverter rather than on the observer, which is where the DC 11 flat check
    //to target them is read from. It ends the moment they act, so remove it by hand after the turn.
    outcomes: {
        criticalSuccess: { text: "You become hidden to the target.", effects: [
            { type: "addCondition", condition: "hidden", target: "activeActor", duration: { type: "manual" } },
        ]},
        success: { text: "You become hidden to the target.", effects: [
            { type: "addCondition", condition: "hidden", target: "activeActor", duration: { type: "manual" } },
        ]},
        failure: { text: "Your diversion fails.", effects: [] },
        criticalFailure: { text: "Your diversion fails badly.", effects: [] },
    },
    description: "Create a Diversion: a Deception check against observers' Perception DC to become hidden. You stay hidden until you use an action with an obvious effect, so remove the hidden effect once you do. On a success you gain panache.",
};
