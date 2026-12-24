//Every rule here counts for attack rolls only
export interface HouseRules {
    criticalDamage: "total" | "dice";
    flanking: "off" | "armour" | "advantage";
    naturalTwenty: "step" | "critical";
    beatByTen: boolean;
}

export const PATHFINDER_RULES: HouseRules = { criticalDamage: "total", flanking: "armour", naturalTwenty: "step", beatByTen: true };

//SRD 5.2.1 has no flanking rule
export const DND_RULES: HouseRules = { criticalDamage: "dice", flanking: "off", naturalTwenty: "critical", beatByTen: false };
