/*
    The class registry, re-exported from the server's copy.

    This was a hand-kept mirror, and both files said so: the character sheet and the confirm-time rider
    modal read this one while the resolver read the other. Section 7 of toDo.md calls that pair the
    standing risk of plan mode, because a third copy in the plan editor would drift the same way and
    its drift would show up as a distribution that is quietly wrong rather than as a visible bug.

    It is one copy now. The store already imports the engine across the two build roots, so there was
    no longer a reason for a second table, and eligibility comes from the same legality.js the loop
    fires against. A line the editor allows is a line the simulator will take, by construction rather
    than by test.
*/
export * from "../../../backend/data/classFeatures.js";

/*
    Named getEligibleStrikeRider here because that is what the action panel and resolveTurn call it.
    Same function, one copy, living with the rest of the legality rules.
*/
export {
    eligibleStrikeRider as getEligibleStrikeRider,
    traitSpendKey,
} from "../../../backend/modules/encounter/legality.js";
