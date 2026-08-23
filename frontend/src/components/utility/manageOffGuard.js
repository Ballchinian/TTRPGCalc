/*
    The off-guard source ledger, re-exported from the server's copy.

    Off-guard carries no duration of its own: it stands while any condition that granted it stands, so
    what is actually tracked is the list of conditions feeding it. That rule had to move server-side
    for the plan mode loop, and keeping a second copy here would be the same drift hazard the class
    registry used to be. Named ...Frontend still because that is what the card actions call it.
*/
export { manageOffGuard as manageOffGuardFrontend } from "../../../../backend/modules/encounter/commit.js";
