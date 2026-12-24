import { DND_RULES, PATHFINDER_RULES, type HouseRules } from "../../../backend/data/houseRules.ts";
import type { GameName } from "../store/gameStore";

export interface RuleChoice {
    label: string;
    change: Partial<HouseRules>;
}

export interface RuleWords {
    rule: keyof HouseRules;
    label: string;
    choices: RuleChoice[];
}

const CRITICAL_DAMAGE: RuleWords = {
    rule: "criticalDamage", label: "A critical hit", choices: [
        { label: "Doubles all the damage", change: { criticalDamage: "total" } },
        { label: "Doubles only the dice", change: { criticalDamage: "dice" } },
    ],
};

const BEAT_BY_TEN: RuleWords = {
    rule: "beatByTen", label: "Beating armour by 10", choices: [
        { label: "Is a critical hit", change: { beatByTen: true } },
        { label: "Is an ordinary hit", change: { beatByTen: false } },
    ],
};

const NATURAL_TWENTY: RuleWords = {
    rule: "naturalTwenty", label: "Rolling a 20", choices: [
        { label: "Is one step better", change: { naturalTwenty: "step" } },
        { label: "Is always a critical hit", change: { naturalTwenty: "critical" } },
    ],
};

const ADVANTAGE: RuleChoice = { label: "Attacks roll twice and keep the higher", change: { flanking: "advantage" } };

const SHARED = [CRITICAL_DAMAGE, BEAT_BY_TEN, NATURAL_TWENTY];

export const HOUSE_RULES: Record<GameName, { usual: HouseRules; words: RuleWords[] }> = {
    pathfinder: {
        usual: PATHFINDER_RULES,
        words: [...SHARED, {
            rule: "flanking", label: "Flanked or off-guard enemies",
            choices: [{ label: "Armour drops by 2", change: { flanking: "armour" } }, ADVANTAGE],
        }],
    },
    dnd: {
        usual: DND_RULES,
        words: [...SHARED, {
            rule: "flanking", label: "Flanking",
            choices: [{ label: "Not used", change: { flanking: "off" } }, { label: "+2 to hit", change: { flanking: "armour" } }, ADVANTAGE],
        }],
    },
};
