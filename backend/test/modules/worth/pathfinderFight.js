import { pathfinder } from "../../../modules/worth/pathfinder/pathfinder.ts";

export const pathfinderFight = ({ catalog, bonuses, foesOffGuard, ...fight }) =>
    ({ ...fight, rules: pathfinder({ catalog, bonuses, foesOffGuard }) });
