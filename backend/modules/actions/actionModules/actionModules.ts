import grapple from "../grapple.ts";
import trip from "../trip.ts";
import demoralize from "../demoralize.ts";
import stand from "../stand.ts";
import escape from "../escape.ts";
import retort from "../retort.ts";
import type { ActionModule } from "../../../types/action.ts";

export const actionModules: Record<string, ActionModule> = {
    Grapple: grapple,
    Trip: trip,
    Demoralize: demoralize,
    Stand: stand,
    Escape: escape,
    Retort: retort,
};
