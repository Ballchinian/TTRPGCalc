import { useState, type CSSProperties } from "react";
import { useBattleStore } from "../../../store/battleStore";
import { capitalise } from "../../../utils/capitalise";
import SmallButton from "../../utility/SmallButton";
import PromptPanel from "./PromptPanel";
import type { CreaturePrompt, NichePrompt, RollDisplay, SaveResult } from "../../../store/battle/battleState";

interface AnswerProps {
    value: string;
    onChange: (value: string) => void;
}

const queueStyle: CSSProperties = { color: "var(--app-muted)", fontSize: "11px", marginTop: "6px", textAlign: "right" };
const probabilityStyle: CSSProperties = { color: "var(--app-muted)", fontSize: "12px", textAlign: "center", marginBottom: "10px" };
const rollNumberStyle = (outcome: SaveResult): CSSProperties => ({
    display: "block", fontSize: "28px", fontWeight: "700", lineHeight: "1.1",
    color: outcome === "failed" ? "rgba(220,80,60,0.9)" : "rgba(80,200,100,0.9)",
});
const rollLabelStyle: CSSProperties = { display: "block", fontSize: "11px", color: "var(--app-muted)", marginTop: "3px" };

const RollResult = ({ rollDisplay: { outcome, roll, label, total, dc } }: { rollDisplay: RollDisplay }) => (
    <div className="inset-panel text-center px-3 py-2 mb-2">
        <span style={rollNumberStyle(outcome)}>{roll}</span>
        <span style={rollLabelStyle}>
            {label ?? "Flat Check"}
            {total != null && ` - ${total} vs DC ${dc}`}
            {" - "}{outcome === "failed" ? "Failed" : "Passed"}
        </span>
    </div>
);

const CreatureSelect = ({ characters, value, onChange }: AnswerProps & Pick<CreaturePrompt, "characters">) => (
    <select aria-label="Creature" className="small-field w-100 mb-2" style={{ fontSize: "13px" }} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">-- Select creature --</option>
        {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
);

const PassOrFail = ({ value, onChange }: AnswerProps) => (
    <div className="d-flex gap-2 mb-2">
        {["passed", "failed"].map(outcome => (
            <SmallButton key={outcome} aria-pressed={value === outcome} tone={value === outcome ? "warning" : "plain"} onClick={() => onChange(outcome)}>
                {capitalise(outcome)}
            </SmallButton>
        ))}
    </div>
);

function PromptQuestion({ prompt, value, onChange }: AnswerProps & { prompt: NichePrompt }) {
    if (prompt.type === "characterSelect") {
        return prompt.characters?.length > 0 && <CreatureSelect characters={prompt.characters} value={value} onChange={onChange} />;
    }
    if (prompt.mode === "choose") return <PassOrFail value={value} onChange={onChange} />;
    if (prompt.mode !== "avg" || prompt.probability == null) return null;
    return <div style={probabilityStyle}>~{Math.round(prompt.probability * 100)}% chance to succeed</div>;
}

function answerOf(prompt: NichePrompt, picked: string) {
    const settled = prompt.type === "saveCondition" && prompt.mode !== "choose";
    if (!settled) return picked || null;
    return prompt.predetermined === "failed" ? "failed" : null;
}

function NichePromptPanel() {
    const prompts = useBattleStore(s => s.pendingNichePrompts);
    const resolveNichePrompt = useBattleStore(s => s.resolveNichePrompt);
    const [picked, setPicked] = useState("");

    const prompt = prompts[0];
    if (!prompt) return null;
    const answer = answerOf(prompt, picked);

    const advance = (value: string | null) => {
        prompt.onResolve?.(value);
        setPicked("");
        resolveNichePrompt();
    };

    return (
        <PromptPanel
            layer={1052} borderColor="rgba(180,120,60,0.5)" titleColor="rgba(220,160,60,0.95)"
            title={prompt.title} subtitle={prompt.description}
        >
            {prompt.type === "saveCondition" && prompt.rollDisplay && <RollResult rollDisplay={prompt.rollDisplay} />}
            <PromptQuestion prompt={prompt} value={picked} onChange={setPicked} />
            <div className="d-flex gap-2 mt-2">
                <SmallButton tone="warning" disabled={!answer} onClick={() => advance(answer)}>Apply</SmallButton>
                <SmallButton onClick={() => advance(null)}>Skip</SmallButton>
            </div>
            {prompts.length > 1 && (
                <div style={queueStyle}>{prompts.length - 1} more prompt{prompts.length > 2 ? "s" : ""} queued</div>
            )}
        </PromptPanel>
    );
}

export default NichePromptPanel;
