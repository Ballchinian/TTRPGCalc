import type { Combatant } from "../../../backend/types/combatant.ts";
import type { EffectModule } from "../../../backend/types/effect.ts";
import type { PickedCharacter } from "../store/battle/battleState";

type CheckField = "traitFlatCheck" | "targetFlatCheck";
type ChecksBySlug<Field extends CheckField> = Partial<Record<string, NonNullable<EffectModule[Field]>>>;
type EffectDefs = EffectModule[] | null | undefined;

export interface FlatCheck {
    source: string;
    dc: number;
    trait?: string;
}

export interface TargetFlatCheck extends FlatCheck, Pick<PickedCharacter, "id" | "side" | "name"> {}

const checksBySlug = <Field extends CheckField>(effectDefs: EffectDefs, field: Field) => Object.fromEntries(
    (effectDefs ?? []).filter(def => def[field]).map(def => [def.name.toLowerCase(), def[field]]),
) as ChecksBySlug<Field>;

//PF2e: casting a spell is a manipulate action, and every weapon Strike has the attack trait
const IMPLIED_TRAITS: Partial<Record<string, string[]>> = { spell: ["manipulate", "spell"], weapon: ["attack"] };

export const flatCheckDC = ({ dc = 0, perValue = 0 }: { dc?: number; perValue?: number }, value: number | undefined) => dc + perValue * (value ?? 0);

export function getGatingFlatChecks(
    actor: Combatant | null | undefined, selectedType: string, actionTraitNames: string[] | null | undefined, effectDefs: EffectDefs,
): FlatCheck[] {
    const checks = checksBySlug(effectDefs, "traitFlatCheck");
    const traits = [...(actionTraitNames ?? []), ...(IMPLIED_TRAITS[selectedType] ?? [])];
    return (actor?.effects ?? []).flatMap(({ slug, value }) => {
        const check = checks[slug];
        return check && traits.includes(check.trait)
            ? [{ source: slug, dc: flatCheckDC(check, value), trait: check.trait }]
            : [];
    });
}

//PF2e: when several apply at once, only the hardest is rolled
function hardestCheck(
    { effects }: Pick<PickedCharacter, "effects">, checks: ChecksBySlug<"targetFlatCheck">, attackerId: string | null,
) {
    const appliesTo = (against: string[] | undefined) => !against || (attackerId !== null && against.includes(attackerId));
    return (effects ?? [])
        .flatMap(({ slug, value, against }) => {
            const check = checks[slug];
            return check && appliesTo(against) ? [{ source: slug, dc: flatCheckDC(check, value) }] : [];
        })
        .reduce<FlatCheck | null>((hardest, check) => (!hardest || check.dc > hardest.dc ? check : hardest), null);
}

export function getTargetFlatChecks(
    targets: PickedCharacter[] | null | undefined, effectDefs: EffectDefs, attackerId: string | null = null,
): TargetFlatCheck[] {
    const checks = checksBySlug(effectDefs, "targetFlatCheck");
    return (targets ?? []).flatMap(({ id, side, name, effects }) => {
        const hardest = hardestCheck({ effects }, checks, attackerId);
        return hardest ? [{ id, side, name, ...hardest }] : [];
    });
}
