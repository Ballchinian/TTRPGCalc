import type { CSSProperties } from "react";
import { OFF_GUARD, effectLabel } from "../../../data/effectNames";
import { useBattleStore } from "../../../store/battleStore";
import SmallButton from "../../utility/SmallButton";
import PromptPanel from "./PromptPanel";
import type { ExpiryNotice } from "../../../../../backend/modules/encounter/turn.ts";
import type { ExpiryAnswer } from "../../../store/battle/battleState";

const rowStyle: CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "6px 0",
    borderTop: "1px solid rgba(255,255,255,0.07)",
};
const nameStyle: CSSProperties = { color: "white", fontSize: "13px" };
const effectStyle: CSSProperties = { color: "var(--app-muted)", fontSize: "13px" };
const blockedHintStyle: CSSProperties = { fontSize: "11px", color: "rgba(255,200,50,0.55)", marginTop: "2px", textAlign: "right" };

//Off-guard stands for as long as another condition, such as prone, grants it
function useBlockingSources({ charId, effectName }: ExpiryNotice) {
    const char = useBattleStore(state => [...state.parties.heroes, ...state.parties.foes].find(c => c.id === charId));
    if (effectName !== OFF_GUARD) return [];
    return (char?.offGuardSources ?? []).filter(src => src !== OFF_GUARD);
}

function ExpiringRow({ entry }: { entry: ExpiryNotice }) {
    const dismiss = useBattleStore(state => state.dismissExpiringCondition);
    const blockedBy = useBlockingSources(entry);
    const isBlocked = blockedBy.length > 0;
    const answer = (action: ExpiryAnswer) => () => dismiss(entry.charId, entry.effectName, action);

    return (
        <div style={rowStyle}>
            <div>
                <span style={nameStyle}>{entry.charName}</span>
                <span style={effectStyle}>
                    {": "}{effectLabel(entry.effectName)}{entry.effectNumber > 1 ? ` (${entry.effectNumber})` : ""}
                    {entry.expiresNow ? " (now)" : ""}
                </span>
            </div>
            <div>
                <div className="d-flex gap-2 ms-2">
                    <SmallButton tone="danger" onClick={answer("remove")} disabled={isBlocked}>Remove</SmallButton>
                    {entry.sustained && (
                        <SmallButton tone="info" onClick={answer("sustain")} title="Costs one of this actor's actions; spend it on their card">
                            Sustain
                        </SmallButton>
                    )}
                    <SmallButton onClick={answer("keep")}>Keep</SmallButton>
                </div>
                {isBlocked && <div style={blockedHintStyle}>Remove {blockedBy.join(", ")} first</div>}
            </div>
        </div>
    );
}

function ExpiringConditionsNotification() {
    const expiring = useBattleStore(state => state.expiringConditions);
    const [first] = expiring ?? [];
    if (!first) return null;

    return (
        <PromptPanel
            layer={1050} borderColor="rgba(255,200,50,0.5)" titleColor="rgba(255,200,50,0.9)"
            title={<>{first.actorName ?? "This actor"}'s turn has begun</>}
            subtitle={'The following conditions run out on this turn: the ones marked "now" ended at the start of it, the rest at the end of it. A sustained one can be pushed on another round for an action.'}
        >
            {expiring.map(entry => <ExpiringRow key={`${entry.charId}-${entry.effectName}`} entry={entry} />)}
        </PromptPanel>
    );
}

export default ExpiringConditionsNotification;
