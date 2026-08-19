import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Accordion, OverlayTrigger, Tooltip } from "react-bootstrap";
import { useRecapStore } from "../../store/recapStore";
import { useBattleStore, RECAP_TOGGLE_DEFAULTS } from "../../store/battleStore";
import { RoundSummary } from "./RoundSummary";
import SaveBattleModal from "../BattleSimulator/componentsForSimulator/SaveBattleModal";
import { summarizeSession } from "./recapSummary";

const SIMULATOR_PATH = "/battle-calculator/battle-simulator";

const badgeStyle = { cursor: "pointer", userSelect: "none" };

const TOGGLE_DEFS = [
    {
        key: "buffs",
        label: "Buffs",
        desc: "Show how much damage conditions (buffs and debuffs) added or removed compared to a clean baseline.",
    },
    {
        key: "successRate",
        label: "Success Rate",
        desc: "How much the combined success + crit success rate changed compared to without conditions. Above 1 = hitting more often. Not applicable in lucky die mode.",
    },
    {
        key: "offGuard",
        label: "If Off-Guard",
        desc: "Hypothetical: how each attack would improve if the target had off-guard (-2 to AC).",
    },
    {
        key: "thresholds",
        label: "Thresholds",
        desc: "Show the minimum die roll needed for each outcome tier [cf: x, f: y, s: z, cs: w].",
    },
    {
        key: "map",
        label: "MAP",
        desc: "Show the Multiple Attack Penalty applied to each attack roll.",
    },
    {
        key: "luck",
        label: "Luck",
        desc: "Lucky die mode only: how much damage each actor dealt above or below the statistical average. Positive = lucky, negative = unlucky.",
    },
    {
        key: "actions",
        label: "Actions",
        desc: "Show a per-action summary: total damage dealt and conditions applied by each action this round.",
    },
    {
        key: "critSpec",
        label: "Crit Spec",
        desc: "Show what each weapon's critical specialization did after a critical hit - extra damage, conditions, or save results.",
    },
];

/*
    The recap on its own route and at full width. It is the reason the app exists, so it is not a
    modal launched from a 260px column: the simulator keeps a compact summary (RecapPanel) and
    links here for the reading itself.
*/
function RecapPage() {
    const navigate = useNavigate();
    const [showSave, setShowSave] = useState(false);

    const recapHistory = useRecapStore(state => state.recapHistory);
    const clearRecap = useRecapStore(state => state.clearRecap);
    const resetRound = useBattleStore(state => state.resetRound);
    const resetBattle = useBattleStore(state => state.resetBattle);
    const showDamageModifiers = useBattleStore(state => state.settings.showDamageModifiers ?? true);
    const updateSetting = useBattleStore(state => state.updateSetting);
    //Fallback is the shared constant, not a literal, so the selector keeps returning one reference
    const toggles = useBattleStore(state => state.settings.recapToggles ?? RECAP_TOGGLE_DEFAULTS);
    const setRecapToggle = useBattleStore(state => state.setRecapToggle);
    //Reactive: only allow saving once there's at least one combatant to save
    const hasBattle = useBattleStore(state => (state.parties.heroes.length + state.parties.foes.length) > 0);

    const session = useMemo(() => summarizeSession(recapHistory), [recapHistory]);
    const { rounds, totalDamage } = session;

    const toggleStat = key => setRecapToggle(key, !toggles[key]);

    const handleClearRecap = () => { clearRecap(); resetRound(); };
    const handleResetBattle = () => { clearRecap(); resetBattle(); navigate(SIMULATOR_PATH); };

    return (
        <div className="w-100 text-white">
            <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
                <h3 className="mb-0 me-auto">Battle Recap</h3>
                <Button variant="outline-light" onClick={() => navigate(SIMULATOR_PATH)}>Back to simulator</Button>
                <Button variant="success" onClick={() => setShowSave(true)} disabled={!hasBattle}>Save Battle</Button>
                <Button variant="outline-secondary" onClick={handleClearRecap}>Clear Recap</Button>
                <Button variant="danger" onClick={handleResetBattle}>Reset Battle</Button>
            </div>

            <div className="d-flex gap-1 flex-wrap mb-3 align-items-center">
                <small className="text-muted me-3">Show:</small>
                {TOGGLE_DEFS.map(def => (
                    <OverlayTrigger key={def.key} placement="top" overlay={<Tooltip id={`tt-${def.key}`}>{def.desc}</Tooltip>}>
                        <span
                            role="button"
                            tabIndex={0}
                            className={`badge rounded-pill ${toggles[def.key] ? "bg-secondary" : "bg-light text-secondary border"}`}
                            style={badgeStyle}
                            onClick={() => toggleStat(def.key)}
                            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") toggleStat(def.key); }}
                        >
                            {def.label}
                        </span>
                    </OverlayTrigger>
                ))}
                <OverlayTrigger placement="top" overlay={<Tooltip id="tt-dmg-mod">Show resistance, weakness, and immunity sub-rows for each attack that had damage modified by the target&apos;s traits.</Tooltip>}>
                    <span
                        role="button"
                        tabIndex={0}
                        className={`badge rounded-pill ${showDamageModifiers ? "bg-secondary" : "bg-light text-secondary border"}`}
                        style={badgeStyle}
                        onClick={() => updateSetting("showDamageModifiers", !showDamageModifiers)}
                        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") updateSetting("showDamageModifiers", !showDamageModifiers); }}
                    >
                        Resistance/Weakness
                    </span>
                </OverlayTrigger>
            </div>

            {rounds.length === 0
                ? <p className="text-muted">No actions resolved yet.</p>
                : <>
                    <Accordion data-bs-theme="dark" defaultActiveKey={String(rounds[0])}>
                        {rounds.map(r => <RoundSummary key={r} round={r} actions={recapHistory[r]} toggles={{ ...toggles, dmgModifiers: showDamageModifiers }} />)}
                    </Accordion>
                    {toggles.luck && session.luckDelta !== null && (
                        <div className={`mt-3 text-center fw-semibold ${session.luckDelta >= 0 ? "text-success" : "text-danger"}`}>
                            Session Luck: {session.luckDelta >= 0 ? "+" : ""}{session.luckDelta} dmg vs expected
                        </div>
                    )}
                    {toggles.offGuard && session.offGuardGain !== null && (
                        <div className="mt-2 text-center fw-semibold text-muted">
                            off-guard: +{session.offGuardGain} dmg{totalDamage > 0 ? ` (+${Math.round((session.offGuardGain / totalDamage) * 100)}%)` : ""}
                        </div>
                    )}
                    {toggles.buffs && session.conditionBreakdown.length > 0 && (
                        <div className="mt-2 text-center text-muted" style={{ fontSize: "0.85em" }}>
                            {session.conditionBreakdown.map(([name, gain], i) => {
                                const pct = totalDamage > 0 ? Math.round((gain / totalDamage) * 100) : null;
                                return (
                                    <span key={name} className={gain > 0 ? "text-success" : "text-danger"}>
                                        {i > 0 && ", "}{name}: {gain > 0 ? "+" : ""}{gain} dmg{pct !== null ? ` (${pct > 0 ? "+" : ""}${pct}%)` : ""}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                  </>
            }

            <SaveBattleModal show={showSave} onHide={() => setShowSave(false)} onSaved={() => setShowSave(false)} />
        </div>
    );
}

export default RecapPage;
