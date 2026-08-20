export default {
    name: "hidden",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    targetFlatCheck: { dc: 11 },
    /*
        The other half of hidden, that everyone you are hidden from is off-guard to you, is not
        applied. A one-sided off-guard is expressible now (see the `against` field a Feint sets),
        but nothing here knows who the observers are. Tick the off-guard box on whoever this
        creature attacks and name the reason in the source picker.
    */
    description: `A creature knows roughly where you are but cannot see you. It must succeed at a DC 11 flat check to target you at all, and it is off-guard to you. Only the flat check is applied: tick off-guard by hand on whoever this creature attacks.`
};
