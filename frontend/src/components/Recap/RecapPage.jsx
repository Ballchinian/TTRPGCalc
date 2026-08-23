import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button, ButtonGroup, Accordion } from "react-bootstrap";
import { useRecapStore, MAX_RECAP_ROUNDS, describeDroppedRounds } from "../../store/recapStore";
import { useBattleStore } from "../../store/battleStore";
import { useRewindStore } from "../../store/rewindStore";
import { usePlanRecorderStore } from "../../store/planRecorderStore";
import { RECAP_TOGGLE_DEFAULTS } from "../../data/recapViews";
import { RoundSummary } from "./RoundSummary";
import RecapToggleBar from "./RecapToggleBar";
import SuppressedPercent from "./SuppressedPercent";
import RecapFilterBar from "./RecapFilterBar";
import ContributionTable from "./ContributionTable";
import ConditionTrace from "./ConditionTrace";
import RecapCharts from "./RecapCharts";
import { NO_FILTER, filterRecap, filterOptions, countActions, isFiltering } from "./recapFilter";
import SaveBattleModal from "../BattleSimulator/componentsForSimulator/SaveBattleModal";
import { summarizeSession } from "./recapSummary";

const SIMULATOR_PATH = "/battle-calculator/battle-simulator";

/*
    The recap on its own route and at full width. It is the reason the app exists, so it is not a
    modal launched from a 260px column: the simulator keeps a compact summary (RecapPanel) and
    links here for the reading itself.
*/
function RecapPage() {
    const navigate = useNavigate();
    const [showSave, setShowSave] = useState(false);
    const [filter, setFilter] = useState(NO_FILTER);
    //"rounds": the fight in order. "actors": per combatant. "charts": the same split as two pies.
    const [view, setView] = useState("rounds");
    //Instance key of the condition being followed, null when the trace is closed
    const [tracedCondition, setTracedCondition] = useState(null);

    const recapHistory = useRecapStore(state => state.recapHistory);
    const droppedRounds = useRecapStore(state => state.droppedRounds);
    const clearRecap = useRecapStore(state => state.clearRecap);
    const resetRound = useBattleStore(state => state.resetRound);
    const resetBattle = useBattleStore(state => state.resetBattle);
    const clearRewind = useRewindStore(state => state.clearRewind);
    const clearTakes = usePlanRecorderStore(state => state.clearTakes);
    //Fallback is the shared constant, not a literal, so the selector keeps returning one reference
    const toggles = useBattleStore(state => state.settings.recapToggles ?? RECAP_TOGGLE_DEFAULTS);
    const setRecapToggle = useBattleStore(state => state.setRecapToggle);
    const setRecapToggles = useBattleStore(state => state.setRecapToggles);
    //Reactive: only allow saving once there's at least one combatant to save
    const hasBattle = useBattleStore(state => (state.parties.heroes.length + state.parties.foes.length) > 0);

    //Everything below reads the filtered recap, so the totals always describe the rows on screen
    const options = useMemo(() => filterOptions(recapHistory), [recapHistory]);
    const shownHistory = useMemo(() => filterRecap(recapHistory, filter), [recapHistory, filter]);
    const session = useMemo(() => summarizeSession(shownHistory), [shownHistory]);
    const { rounds, totalDamage } = session;
    const totalActions = useMemo(() => countActions(recapHistory), [recapHistory]);

    const droppedNotice = describeDroppedRounds(droppedRounds);

    const handleClearRecap = () => { clearRecap(); resetRound(); };
    //Takes go with the battle, not with the recap: a recorded action belongs to the fight it was taken in
    const handleResetBattle = () => { clearRecap(); resetBattle(); clearRewind(); clearTakes(); navigate(SIMULATOR_PATH); };

    return (
        <div className="w-100 text-white">
            <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
                <h3 className="mb-0 me-auto">Battle Recap</h3>
                {/* Every row here is a rule being applied; the guide is what says which one */}
                <Button variant="outline-light" onClick={() => navigate("/guide")}>How to read this</Button>
                <Button variant="outline-light" onClick={() => navigate(SIMULATOR_PATH)}>Back to simulator</Button>
                <Button variant="success" onClick={() => setShowSave(true)} disabled={!hasBattle}>Save Battle</Button>
                <Button variant="outline-secondary" onClick={handleClearRecap}>Clear Recap</Button>
                <Button variant="danger" onClick={handleResetBattle}>Reset Battle</Button>
            </div>

            {droppedNotice && (
                <div className="alert alert-warning py-2 px-3">
                    {droppedNotice} no longer in this recap. Only the most recent {MAX_RECAP_ROUNDS} rounds are
                    kept, so every total below is for the rounds still shown.
                </div>
            )}

            <RecapToggleBar
                toggles={toggles}
                onToggle={key => setRecapToggle(key, !toggles[key])}
                onPreset={setRecapToggles}
            />

            {totalActions > 0 && (
                <RecapFilterBar
                    filter={filter}
                    onChange={setFilter}
                    options={options}
                    shown={session.actionCount}
                    total={totalActions}
                />
            )}

            <ButtonGroup size="sm" className="mb-3">
                <Button variant={view === "rounds" ? "info" : "outline-info"} onClick={() => setView("rounds")}>By round</Button>
                <Button variant={view === "actors" ? "info" : "outline-info"} onClick={() => setView("actors")}>By combatant</Button>
                <Button variant={view === "charts" ? "info" : "outline-info"} onClick={() => setView("charts")}>Charts</Button>
            </ButtonGroup>

            {rounds.length === 0
                ? (isFiltering(filter)
                    ? <div className="border border-secondary rounded p-3">
                        <div className="fw-semibold mb-1">No actions match this filter</div>
                        <div className="text-muted">
                            {totalActions} action{totalActions === 1 ? " is" : "s are"} recorded, none of them in this
                            slice of the fight. Clear the filter above to see them.
                        </div>
                      </div>
                    : <div className="border border-secondary rounded p-3">
                        <div className="fw-semibold mb-1">Nothing resolved yet</div>
                        <div className="text-muted">
                            Every action resolved in the simulator is recorded here: what it rolled, what it dealt,
                            and how much of that damage each condition on the target was worth. Put a hero and a foe
                            on the board, resolve one action, and this fills in.
                        </div>
                        <Button variant="outline-info" size="sm" className="mt-2" onClick={() => navigate(SIMULATOR_PATH)}>
                            Go to the simulator
                        </Button>
                      </div>)
                : <>
                    {view === "rounds" && (
                        <Accordion data-bs-theme="dark" defaultActiveKey={String(rounds[0])}>
                            {rounds.map(r => <RoundSummary key={r} round={r} actions={shownHistory[r]} toggles={toggles} />)}
                        </Accordion>
                    )}
                    {view === "actors" && <ContributionTable recapHistory={shownHistory} onTraceCondition={setTracedCondition} />}
                    {view === "charts" && (
                        <RecapCharts
                            recapHistory={shownHistory}
                            counterfactuals={session.counterfactuals}
                            showHypothetical={toggles.hypotheticals}
                        />
                    )}
                    {toggles.luck && session.luckDelta !== null && (
                        <div className={`mt-3 text-center fw-semibold ${session.luckDelta >= 0 ? "text-success" : "text-danger"}`}>
                            Session Luck: {session.luckDelta >= 0 ? "+" : ""}{session.luckDelta} dmg vs expected
                        </div>
                    )}
                    {toggles.hypotheticals && session.counterfactuals.length > 0 && (
                        <div className="mt-2 text-center text-muted" style={{ fontSize: "0.85em" }}>
                            <div className="fw-semibold">What one more debuff was worth</div>
                            {session.counterfactuals.map(({ key, label, damageGain }) => (
                                <div key={key}>
                                    {label}: {damageGain > 0 ? "+" : ""}{damageGain} dmg
                                    {session.avgOnly && totalDamage > 0 && ` (${damageGain > 0 ? "+" : ""}${Math.round((damageGain / totalDamage) * 100)}%)`}
                                    {!session.avgOnly && <SuppressedPercent />}
                                </div>
                            ))}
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

            {/* Reads the unfiltered recap: following a condition means following it through the
                whole fight, not through whatever narrowed the rows it was clicked from. */}
            <ConditionTrace
                recapHistory={recapHistory}
                instanceKey={tracedCondition}
                onHide={() => setTracedCondition(null)}
            />

            <SaveBattleModal show={showSave} onHide={() => setShowSave(false)} onSaved={() => setShowSave(false)} />
        </div>
    );
}

export default RecapPage;
