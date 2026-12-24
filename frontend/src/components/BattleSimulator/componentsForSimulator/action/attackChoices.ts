import { getEligibleStrikeRider } from "../../../../data/classFeatures";
import { RANGED_GROUPS } from "../../../../data/weaponGroups";
import type { ActionModule, Grip } from "../../../../../../backend/types/action.ts";
import type { RiderOption } from "../../../../../../backend/types/classFeature.ts";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";

export interface AttackChoices {
    versatile: { damageTypes: string[]; default: string } | null;
    rider: { options: RiderOption[] } | null;
    jousting: boolean;
    grip: { default: Grip; options: { id: Grip; label: string; note?: string | null }[] } | null;
    range: { increments: number[] } | null;
}

export interface AttackAnswers {
    damageType: string | null;
    moved: boolean;
    grip: Grip | null;
    rangeIncrement: number | null;
    riderOption: RiderOption | null;
}

const SAVED_TWO_HANDED = "Two hands";

const traitOf = (weapon: ActionModule, name: string) => weapon.traits?.find(t => t.name === name);

function versatileChoice(weapon: ActionModule): AttackChoices["versatile"] {
    const alternate = traitOf(weapon, "versatile")?.data?.damageType;
    const primary = weapon.outcomes?.success?.effects?.find(e => e.type === "damage")?.damageType;
    if (!alternate || !primary || alternate === primary) return null;
    return { damageTypes: [primary, alternate], default: primary };
}

function gripChoice(weapon: ActionModule): AttackChoices["grip"] {
    const twoHand = traitOf(weapon, "two-hand");
    const fatalAim = traitOf(weapon, "fatal-aim");
    const joustingDie = traitOf(weapon, "jousting")?.data?.die;
    if (!twoHand && !fatalAim && !joustingDie) return null;
    const note = [
        twoHand?.data?.die && `${twoHand.data.die} damage die`,
        fatalAim?.data?.die && `fatal ${fatalAim.data.die}`,
    ].filter(Boolean).join(", ");
    return {
        default: joustingDie || twoHand?.data?.wielded === SAVED_TWO_HANDED ? "two" : "one",
        options: [
            { id: "one", label: "One hand", note: joustingDie ? `${joustingDie} damage die, only while mounted` : null },
            { id: "two", label: "Two hands", note: note || null },
        ],
    };
}

function rangeChoice(weapon: ActionModule): AttackChoices["range"] {
    const shoots = traitOf(weapon, "ranged") || traitOf(weapon, "thrown") || RANGED_GROUPS.has(weapon.group ?? "");
    return shoots ? { increments: [1, 2, 3, 4, 5, 6] } : null;
}

export function attackChoices(weapon: ActionModule | null, actor: Combatant | null): AttackChoices | null {
    if (!weapon) return null;
    const choices: AttackChoices = {
        versatile: versatileChoice(weapon),
        rider: getEligibleStrikeRider(actor, weapon),
        jousting: !!traitOf(weapon, "jousting")?.data?.die,
        grip: gripChoice(weapon),
        range: rangeChoice(weapon),
    };
    return Object.values(choices).some(Boolean) ? choices : null;
}
