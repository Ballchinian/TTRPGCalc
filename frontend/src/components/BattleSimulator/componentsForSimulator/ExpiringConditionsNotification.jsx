import { OFF_GUARD } from "../../../data/effectNames";
import { useBattleStore } from "../../../store/battleStore";
import PromptPanel from "./PromptPanel";

const rowStyle = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "6px 0",
    borderTop: "1px solid rgba(255,255,255,0.07)",
};
const btnGroupStyle = { display: "flex", gap: "6px", marginLeft: "12px" };
const buttonStyle = { padding: "2px 10px", fontSize: "12px", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" };
const removeStyle = { ...buttonStyle, backgroundColor: "rgba(220,53,69,0.8)" };
const blockedRemoveStyle = {
    ...buttonStyle,
    backgroundColor: "rgba(120,120,120,0.4)",
    color: "rgba(255,255,255,0.35)",
    border: "1px solid rgba(255,255,255,0.1)",
    cursor: "not-allowed",
};
const sustainStyle = { ...buttonStyle, backgroundColor: "rgba(90,140,255,0.75)" };
const keepStyle = { ...buttonStyle, backgroundColor: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" };
const nameStyle = { color: "white", fontSize: "13px" };
const effectStyle = { color: "rgba(255,255,255,0.55)", fontSize: "13px" };
const blockedHintStyle = { fontSize: "11px", color: "rgba(255,200,50,0.55)", marginTop: "2px", textAlign: "right" };

//Off-guard stands for as long as another condition, such as prone, grants it
function useBlockingSources({ charId, effectName }) {
    const char = useBattleStore(state => [...state.parties.heroes, ...state.parties.foes].find(c => c.id === charId));
    if (effectName !== OFF_GUARD) return [];
    return (char?.offGuardSources ?? []).filter(src => src !== OFF_GUARD);
}

function ExpiringRow({ entry }) {
    const dismiss = useBattleStore(state => state.dismissExpiringCondition);
    const blockedBy = useBlockingSources(entry);
    const isBlocked = blockedBy.length > 0;
    const answer = (action) => () => dismiss(entry.charId, entry.effectName, action);

    return (
        <div style={rowStyle}>
            <div>
                <span style={nameStyle}>{entry.charName}</span>
                <span style={effectStyle}>
                    {": "}{entry.effectName}{entry.effectNumber > 1 ? ` (${entry.effectNumber})` : ""}
                    {entry.expiresNow ? " (now)" : ""}
                </span>
            </div>
            <div>
                <div style={btnGroupStyle}>
                    <button type="button" onClick={answer("remove")} disabled={isBlocked} style={isBlocked ? blockedRemoveStyle : removeStyle}>
                        Remove
                    </button>
                    {entry.sustained && (
                        <button
                            type="button" onClick={answer("sustain")} style={sustainStyle}
                            title="Costs one of this actor's actions; spend it on their card"
                        >
                            Sustain
                        </button>
                    )}
                    <button type="button" onClick={answer("keep")} style={keepStyle}>Keep</button>
                </div>
                {isBlocked && <div style={blockedHintStyle}>Remove {blockedBy.join(", ")} first</div>}
            </div>
        </div>
    );
}

function ExpiringConditionsNotification() {
    const expiring = useBattleStore(state => state.expiringConditions);
    if (!expiring?.length) return null;

    return (
        <PromptPanel
            layer={1050} borderColor="rgba(255,200,50,0.5)" titleColor="rgba(255,200,50,0.9)"
            title={<>{expiring[0].actorName ?? "This actor"}'s turn has begun</>}
            subtitle={'The following conditions run out on this turn: the ones marked "now" ended at the start of it, the rest at the end of it. A sustained one can be pushed on another round for an action.'}
        >
            {expiring.map(entry => <ExpiringRow key={`${entry.charId}-${entry.effectName}`} entry={entry} />)}
        </PromptPanel>
    );
}

export default ExpiringConditionsNotification;
