/*
    The class registry, re-exported from the engine's copy. Eligibility comes from the
    engine's legality.ts.
*/
export * from "../../../backend/data/classFeatures.ts";

/*
    Named getEligibleStrikeRider here because that is what the action panel and resolveTurn call it.
    Same function, one copy, living with the rest of the legality rules.
*/
export {
    eligibleStrikeRider as getEligibleStrikeRider,
    traitSpendKey,
} from "../../../backend/modules/encounter/legality.ts";
