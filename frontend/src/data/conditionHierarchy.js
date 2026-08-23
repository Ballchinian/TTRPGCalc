/*
    PF2e condition priority, re-exported from the resolver's copy: restrained covers grabbed and
    immobilized, blinded covers dazzled.

    This was defined twice, here and in the resolver, with neither file mentioning the other. They
    agreed because they were three lines of data each, not because anything checked, and the resolver's
    copy is the one that decides what actually lands.
*/
export { CONDITION_COVERS, isCoveredByHigher, supersededBy } from "../../../backend/modules/resolveActionHelper/actionResolution.js";
