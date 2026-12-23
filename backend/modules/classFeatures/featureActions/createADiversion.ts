import type { ActionTemplate, EffectTemplate } from "../../../types/action.ts";

//Fencer swashbuckler bravado action (also a general Deception action): Deception vs observers'
//Perception DC to become hidden. Bravado payoff is panache on a success.

/*
    Hidden sits on the diverter, aimed at the one creature whose attention was diverted: that is who
    rolls the DC 11 flat check to target them, and who is off-guard to them. It runs out at the end
    of the turn, or sooner on the first action that is not a Step, Hide or Sneak. None of those three
    is an action this app resolves, so in practice the next action the diverter takes ends it.
*/
const becomeHidden: EffectTemplate = {
    type: "addCondition",
    condition: "hidden",
    target: "activeActor",
    against: "opponent",
    endsOnObviousAction: true,
    duration: { type: "currentTurn" },
};

export default {
    name: "Create a Diversion",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "mental" }, { name: "manipulate" }],
    check: { actorStat: "deception", targetStat: "perception", reverseOutcome: false },
    outcomes: {
        criticalSuccess: { text: "You become hidden to the target.", effects: [becomeHidden] },
        success: { text: "You become hidden to the target.", effects: [becomeHidden] },
        failure: { text: "Your diversion fails.", effects: [] },
        criticalFailure: { text: "Your diversion fails badly.", effects: [] },
    },
    description: "Create a Diversion: a Deception check against observers' Perception DC to become hidden to the target. It lasts until the end of your turn, or until you do anything other than Step, Hide or Sneak, and none of those three is an action here, so the next action you take ends it. On a success you gain panache.",
} satisfies ActionTemplate;
