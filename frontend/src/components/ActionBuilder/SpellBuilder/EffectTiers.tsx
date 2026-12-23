import type { CSSProperties } from "react";
import EffectTier from "./EffectTier";
import type { Outcome } from "../../../../../backend/data/outcomeDefs.ts";
import type { CheckStat } from "../../../../../backend/types/action.ts";
import type { SpellOutcomes } from "./spellData";

type Tier = [outcome: Outcome, label: string];

interface EffectTiersProps {
    targetStat: CheckStat;
    outcomes: SpellOutcomes;
    onChange: (outcomes: SpellOutcomes) => void;
    error?: string;
}

const headingStyle: CSSProperties = { textAlign: "center", width: "100%", margin: 0 };
const ATTACK_TIERS: Tier[] = [["criticalSuccess", "Crit Success"], ["success", "Success"], ["failure", "Failure"], ["criticalFailure", "Crit Failure"]];
//A save is rolled by the target, so its critical failure is the worst result for them and comes first
const SAVE_TIERS = [...ATTACK_TIERS].reverse();
const AUTOMATIC_TIERS: Tier[] = [["success", "Effects"]];

const NOTES = {
    ac: "Crit Success = critical hit, Success = hit, Failure/Crit Failure = miss.",
    save: "Target's save result. Crit Failure = failed badly (max damage). Crit Success = resisted fully (no damage).",
};

function layoutFor(targetStat: CheckStat): { heading: string; note?: string; tiers: Tier[] } {
    if (targetStat === "none") return { heading: "Guaranteed Effects", tiers: AUTOMATIC_TIERS };
    const isAttack = targetStat === "ac";
    return { heading: "Effects by Save Result", note: isAttack ? NOTES.ac : NOTES.save, tiers: isAttack ? ATTACK_TIERS : SAVE_TIERS };
}

function EffectTiers({ targetStat, outcomes, onChange, error }: EffectTiersProps) {
    const { heading, note, tiers } = layoutFor(targetStat);
    return (
        <div className="mb-3">
            <div style={headingStyle}>{heading}</div>
            {note && <div className="text-muted text-center mb-2" style={{ fontSize: "0.8em" }}>{note}</div>}
            <ol style={{ paddingLeft: "1rem" }}>
                {tiers.map(([tier, label]) => (
                    <EffectTier key={tier} label={label} effects={outcomes[tier]} onChange={effects => onChange({ ...outcomes, [tier]: effects })} />
                ))}
            </ol>
            {error && <div role="alert" className="text-danger">{error}</div>}
        </div>
    );
}

export default EffectTiers;
