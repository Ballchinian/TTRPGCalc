import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { OFF_GUARD } from "../../../../data/effectNames";
import { useGameDataStore } from "../../../../store/gameDataStore";

const effectListStyle = {
    maxHeight: "100px", overflowY: "auto", padding: "5px",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: "6px",
    display: "flex", flexWrap: "wrap", justifyContent: "center",
    gap: "6px", backgroundColor: "rgba(0,0,0,0.2)",
};
const effectBadgeStyle = { padding: "5px 8px", background: "rgba(255,255,255,0.1)", borderRadius: "6px", cursor: "pointer", fontSize: "14px", whiteSpace: "nowrap" };
const compactEffectBadgeStyle = { ...effectBadgeStyle, padding: "2px 5px", fontSize: "11px" };
//Class state (panache, rage, ...) reads apart from a formal PF2e condition
const classState = { background: "rgba(150,120,255,0.22)", border: "1px solid rgba(170,140,255,0.55)", fontStyle: "italic" };

const DURATION_TAGS = {
    rounds: (duration) => `${duration.remaining}r`,
    endOfRound: () => "eor",
    currentTurn: () => "this turn",
    endOfNextTurn: () => "eont",
    startOfNextTurn: () => "sont",
    sustained: () => "sust",
};

function describe(effect, info) {
    if (effect.slug.startsWith("persistent ")) {
        const type = effect.damageType ?? effect.slug.replace("persistent ", "");
        //15 is the standard recovery DC; some effects, such as a crit specialization, carry their own
        const dc = effect.duration?.dc ?? 15;
        return `At the end of your turn, you take ${effect.value} ${type} damage. Attempt a DC ${dc} flat check to end this condition.`;
    }
    return info?.description || effect.description || effect.slug;
}

const showsValue = (effect) =>
    (effect.value > 1 || effect.slug.startsWith("persistent ")) && effect.slug !== OFF_GUARD;

function ConditionBadges({ effects, compact, onSelect }) {
    const globalEffects = useGameDataStore(state => state.globalEffects);
    if (!effects?.length) return null;
    const infoFor = (effect) => globalEffects?.find(e => e.name.toLowerCase() === effect.slug.toLowerCase());
    const base = compact ? compactEffectBadgeStyle : effectBadgeStyle;
    return (
        <div className="mt-2">
            <div style={effectListStyle}>
                {effects.map((effect) => {
                    const info = infoFor(effect);
                    const isCondition = (info?.category ?? "condition") === "condition";
                    const tag = DURATION_TAGS[effect.duration?.type]?.(effect.duration);
                    return (
                        <OverlayTrigger key={effect.slug} placement="top" overlay={<Tooltip>{describe(effect, info)}</Tooltip>}>
                            <div
                                onClick={e => { e.stopPropagation(); onSelect(effect); }}
                                style={isCondition ? base : { ...base, ...classState }}
                                onMouseEnter={e => { e.currentTarget.style.color = "var(--app-success)"; e.currentTarget.style.transform = "scale(1.05)"; }}
                                onMouseLeave={e => { e.currentTarget.style.color = ""; e.currentTarget.style.transform = "scale(1)"; }}
                            >
                                {effect.slug}{showsValue(effect) ? ` (${effect.value})` : ""}
                                {tag && <span style={{ fontSize: "11px", opacity: 0.6 }}> [{tag}]</span>}
                            </div>
                        </OverlayTrigger>
                    );
                })}
            </div>
        </div>
    );
}

export default ConditionBadges;
