/*
    The off-guard source ledger, re-exported from the engine's copy so the store and the plan loop share
    one. Off-guard carries no duration of its own: it stands while any condition that granted it stands,
    so what is actually tracked is the list of conditions feeding it.
*/
export { manageOffGuard as manageOffGuardFrontend } from "../../../../backend/modules/encounter/commit.js";
