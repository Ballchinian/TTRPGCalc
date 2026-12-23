import type { SheetStatName } from "./characterForm";

export const STAT_LABELS: Partial<Record<SheetStatName, string>> = {
    ac: "AC", dc: "Spell / Class DC", health: "Health",
    str: "STR Mod", strHit: "Melee attack", dexHit: "Ranged attack", intHit: "INT attack",
    speed: "Speed (ft)",
};

export const STAT_TOOLTIPS: Partial<Record<SheetStatName, string>> = {
    str: "Your Strength modifier (enter 3 for +3, not the 16 it came from). Melee Strikes add it to their damage, and it builds your melee attack bonus.",
    strHit: "Your total melee attack bonus, compared against the target's AC. Built from level + attack proficiency + STR; pin it to type a value the build cannot reach.",
    dexHit: "Your total ranged attack bonus, compared against the target's AC. Also used for finesse weapons when it beats the melee one.",
    intHit: "Investigators only: the same attack bonus with Intelligence substituted in, used on a Strike after Devise a Stratagem.",
    speed: "Your land Speed in feet. Nothing here spends it, since there is no board, but conditions that shorten it (encumbered, a rascal's Dirty Trick) take their feet off this number.",
    health: "Your maximum HP. No proficiency builds it, so it is typed in: ancestry HP + (class HP + CON) per level.",
    ac: "Built from level + armour proficiency + DEX (capped by the armour) + the armour's item bonus.",
    dc: "Your Spell DC, or your Class DC if you cast nothing. Built from 10 + level + proficiency + the ability beside it.",
};

export const ABILITY_TOOLTIP = "Ability modifiers, not scores: enter 4, not the 18 it came from. The builder works every proficiency-based stat out from these.";

export const LEVEL_TOOLTIP = "Creature level. PF2e runs -1 to 25; player characters are 1 to 20. Used to compare like with like, and by rules that weigh a spell against the target's level.";

export const WEAPON_PROFICIENCY_TOOLTIP = "Your proficiency with the weapons you fight with. One rank covers them all: the sheet keeps a single melee and ranged bonus, so there is nowhere for a simple/martial/advanced split to land.";
