import { useState } from "react";
import { useBattleStore } from "../../../store/battleStore";
import PromptPanel from "./PromptPanel";

const selectStyle = {
    width: "100%", padding: "4px 8px", fontSize: "13px",
    backgroundColor: "#2a2a3e", color: "white",
    border: "1px solid rgba(255,255,255,0.2)", borderRadius: "4px",
    marginBottom: "10px",
};
const btnGroupStyle = { display: "flex", gap: "6px", marginTop: "10px" };
const buttonStyle = (highlighted) => ({
    fontSize: "12px", color: "white", borderRadius: "4px", cursor: "pointer",
    backgroundColor: highlighted ? "rgba(180,120,40,0.85)" : "rgba(255,255,255,0.08)",
    border: highlighted ? "none" : "1px solid rgba(255,255,255,0.2)",
});
const optionStyle = (active) => ({ ...buttonStyle(active), padding: "3px 12px" });
const skipStyle = { ...buttonStyle(false), padding: "4px 14px" };
const applyStyle = { ...buttonStyle(true), padding: "4px 14px" };
const applyDisabledStyle = { ...applyStyle, opacity: 0.4, cursor: "default" };
const queueStyle = { color: "rgba(255,255,255,0.3)", fontSize: "11px", marginTop: "6px", textAlign: "right" };
const probabilityStyle = { color: "rgba(255,255,255,0.55)", fontSize: "12px", textAlign: "center", marginBottom: "10px" };
const rollBoxStyle = {
    textAlign: "center", marginBottom: "10px", padding: "8px 12px",
    backgroundColor: "rgba(255,255,255,0.04)", borderRadius: "6px",
    border: "1px solid rgba(255,255,255,0.08)",
};
const rollNumberStyle = (outcome) => ({
    display: "block", fontSize: "28px", fontWeight: "700", lineHeight: "1.1",
    color: outcome === "failed" ? "rgba(220,80,60,0.9)" : "rgba(80,200,100,0.9)",
});
const rollLabelStyle = { display: "block", fontSize: "11px", color: "rgba(255,255,255,0.4)", marginTop: "3px" };

const RollResult = ({ rollDisplay: { outcome, roll, label, total, dc } }) => (
    <div style={rollBoxStyle}>
        <span style={rollNumberStyle(outcome)}>{roll}</span>
        <span style={rollLabelStyle}>
            {label ?? "Flat Check"}
            {total != null && ` - ${total} vs DC ${dc}`}
            {" - "}{outcome === "failed" ? "Failed" : "Passed"}
        </span>
    </div>
);

const CreatureSelect = ({ characters, value, onChange }) => (
    <select style={selectStyle} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">-- Select creature --</option>
        {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
);

const PassOrFail = ({ value, onChange }) => (
    <div style={{ display: "flex", gap: "6px", marginBottom: "10px" }}>
        <button type="button" style={optionStyle(value === "passed")} onClick={() => onChange("passed")}>Passed</button>
        <button type="button" style={optionStyle(value === "failed")} onClick={() => onChange("failed")}>Failed</button>
    </div>
);

function PromptQuestion({ prompt, value, onChange }) {
    if (prompt.type === "characterSelect") {
        return prompt.characters?.length > 0 && <CreatureSelect characters={prompt.characters} value={value} onChange={onChange} />;
    }
    if (prompt.mode === "choose") return <PassOrFail value={value} onChange={onChange} />;
    if (prompt.mode !== "avg" || prompt.probability == null) return null;
    return <div style={probabilityStyle}>~{Math.round(prompt.probability * 100)}% chance to succeed</div>;
}

//Luck and avg settle the save themselves, which leaves something to apply only when it failed
function answerOf(prompt, picked) {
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

    const advance = (value) => {
        prompt.onResolve?.(value);
        setPicked("");
        resolveNichePrompt();
    };

    return (
        <PromptPanel
            layer={1052} borderColor="rgba(180,120,60,0.5)" titleColor="rgba(220,160,60,0.95)"
            title={prompt.title} subtitle={prompt.description}
        >
            {prompt.rollDisplay && <RollResult rollDisplay={prompt.rollDisplay} />}
            <PromptQuestion prompt={prompt} value={picked} onChange={setPicked} />
            <div style={btnGroupStyle}>
                <button type="button" style={answer ? applyStyle : applyDisabledStyle} disabled={!answer} onClick={() => advance(answer)}>
                    Apply
                </button>
                <button type="button" style={skipStyle} onClick={() => advance(null)}>Skip</button>
            </div>
            {prompts.length > 1 && (
                <div style={queueStyle}>{prompts.length - 1} more prompt{prompts.length > 2 ? "s" : ""} queued</div>
            )}
        </PromptPanel>
    );
}

export default NichePromptPanel;
