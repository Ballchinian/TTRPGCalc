export const DURATION_DEFS = [
    { type: "manual", label: "Manual", desc: "Stays until you remove it manually." },
    { type: "flatCheck", label: "DC 15", desc: "Persistent: applies damage at the end of the affected creature's turn, then rolls a d20 flat check - removed on 15+." },
    { type: "currentTurn", label: "This Turn", desc: "Expires when the current actor's turn ends (a different actor takes a turn, or at end of round)." },
    { type: "rounds", label: "Rounds", desc: "Expires after a set number of rounds." },
    { type: "endOfRound", label: "End of Round", desc: "Expires automatically at the end of the current round." },
    { type: "decrement", label: "Decrement", desc: "Reduces the condition level by 1 at the end of the affected creature's turn rather than removing it entirely." },
    { type: "endOfNextTurn", label: "End of Next Turn", desc: "Expires at the end of the caster's next turn. Tracks the actor who applied it." },
    { type: "startOfNextTurn", label: "Start of Next Turn", desc: "Expires at the start of the caster's next turn, a turn shorter than End of Next Turn. Tracks the actor who applied it." },
    { type: "startOfTargetTurn", label: "Start of Target's Turn", desc: "Expires at the start of the afflicted creature's next turn (not the applier's)." },
    { type: "sustained", label: "Sustained", desc: "Expires at the end of the caster's next turn unless they spend an action to Sustain it. Tracks the actor who applied it." },
] as const;

export type DurationType = (typeof DURATION_DEFS)[number]["type"];

//Durations that end on a particular combatant's turn, so one has to be selected before they can be used
export const ACTOR_DURATIONS: ReadonlySet<DurationType> = new Set<DurationType>(["endOfNextTurn", "startOfNextTurn", "currentTurn", "sustained"]);
