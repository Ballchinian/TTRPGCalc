export default {
    name: "undetected",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    targetFlatCheck: { dc: 11 },
    //Same one-sided off-guard as hidden, and applied the same way: by hand on the creature attacked
    description: `A creature has no idea where you are. It can only target the square it guesses you occupy, and must succeed at a DC 11 flat check to affect you, and it is off-guard to you. Only the flat check is applied: tick off-guard by hand on whoever this creature attacks.`
};
