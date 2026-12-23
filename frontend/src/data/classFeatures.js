/*
    The class registry, re-exported from the engine's copy. Eligibility comes from the same legality.js
    the loop fires against, so a line the editor allows is a line the simulator will take, by
    construction rather than by test.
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
