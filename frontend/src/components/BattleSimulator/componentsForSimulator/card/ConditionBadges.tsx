import type { CSSProperties } from "react";
import { OFF_GUARD, effectLabel } from "../../../../data/effectNames";
import { useGameDataStore } from "../../../../store/gameDataStore";
import PlainButton from "../../../utility/PlainButton";
import Tip from "../../../utility/Tip";
import type { AppliedCondition, Duration } from "../../../../../../backend/types/condition.ts";
import type { EffectModule } from "../../../../../../backend/types/effect.ts";

interface ConditionBadgesProps {
    effects?: AppliedCondition[];
    compact: boolean;
    onSelect: (effect: AppliedCondition) => void;
}

const effectListStyle: CSSProperties = {
    maxHeight: "100px", overflowY: "auto", padding: "5px",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: "6px",
    display: "flex", flexWrap: "wrap", justifyContent: "center",
    gap: "6px", backgroundColor: "rgba(0,0,0,0.2)",
};
const effectBadgeStyle: CSSProperties = { padding: "5px 8px", background: "rgba(255,255,255,0.1)", borderRadius: "6px", fontSize: "14px", whiteSpace: "nowrap" };
const compactEffectBadgeStyle: CSSProperties = { ...effectBadgeStyle, padding: "2px 5px", fontSize: "11px" };
const classState: CSSProperties = { background: "rgba(150,120,255,0.22)", border: "1px solid rgba(170,140,255,0.55)", fontStyle: "italic" };

const DURATION_TAGS: Partial<Record<Duration["type"], (duration: Duration) => string>> = {
    rounds: (duration) => `${duration.remaining}r`,
    endOfRound: () => "eor",
    currentTurn: () => "this turn",
    endOfNextTurn: () => "eont",
    startOfNextTurn: () => "sont",
    sustained: () => "sust",
};

function describe(effect: AppliedCondition, info: EffectModule | undefined) {
    if (effect.slug.startsWith("persistent ")) {
        const type = effect.damageType ?? effect.slug.replace("persistent ", "");
        //15 is the standard recovery DC; some effects, such as a crit specialization, carry their own
        const dc = effect.duration?.dc ?? 15;
        return `At the end of your turn, you take ${effect.value} ${type} damage. Attempt a DC ${dc} flat check to end this condition.`;
    }
    return info?.description || effect.description || effect.slug;
}

const showsValue = (effect: AppliedCondition) =>
    (effect.value > 1 || effect.slug.startsWith("persistent ")) && effect.slug !== OFF_GUARD;

function ConditionBadges({ effects, compact, onSelect }: ConditionBadgesProps) {
    const globalEffects = useGameDataStore(state => state.globalEffects);
    if (!effects?.length) return null;
    const infoFor = (effect: AppliedCondition) => globalEffects?.find(e => e.name.toLowerCase() === effect.slug.toLowerCase());
    const base = compact ? compactEffectBadgeStyle : effectBadgeStyle;
    return (
        <div className="mt-2">
            <div style={effectListStyle}>
                {effects.map((effect) => {
                    const info = infoFor(effect);
                    const isCondition = (info?.category ?? "condition") === "condition";
                    const tag = effect.duration && DURATION_TAGS[effect.duration.type]?.(effect.duration);
                    return (
                        <Tip key={effect.slug} text={describe(effect, info)}>
                            <PlainButton
                                className="condition-badge" style={isCondition ? base : { ...base, ...classState }}
                                onClick={() => onSelect(effect)}
                            >
                                {effectLabel(effect.slug)}{showsValue(effect) ? ` (${effect.value})` : ""}
                                {tag && <span style={{ fontSize: "11px" }}> [{tag}]</span>}
                            </PlainButton>
                        </Tip>
                    );
                })}
            </div>
        </div>
    );
}

export default ConditionBadges;
