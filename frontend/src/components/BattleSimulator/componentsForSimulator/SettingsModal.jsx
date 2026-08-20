import { Modal, Form, Button, Tabs, Tab } from "react-bootstrap";
import { useBattleStore } from "../../../store/battleStore";

/*
    Two tabs, because the settings answer two unrelated questions: what the numbers mean, and how much
    the app does for you. One list put dice mode next to the action-pip switch, and separated the pair
    that interact - ignore HP and cap overkill - by three unrelated switches.
*/

const Note = ({ indent = 5, children }) => (
    <div className={`text-muted small ms-${indent} mb-2`}>{children}</div>
);

const Switch = ({ id, label, checked, onChange, children }) => (
    <>
        <Form.Check
            type="switch"
            id={id}
            label={label}
            checked={!!checked}
            onChange={e => onChange(e.target.checked)}
            className="mb-0"
        />
        <Note>{children}</Note>
    </>
);

const DiceMode = ({ id, label, mode, current, onPick, disabled, children }) => (
    <>
        <Form.Check
            type="radio"
            id={id}
            label={label}
            checked={current === mode}
            onChange={() => onPick(mode)}
            disabled={disabled}
            className="mb-0"
        />
        <Note indent={4}>{children}</Note>
    </>
);

//Only needs show/onHide, reads settings and updateSetting from the store.
function SettingsModal({ show, onHide }) {
    const settings = useBattleStore(state => state.settings);
    const updateSetting = useBattleStore(state => state.updateSetting);
    const pendingAction = useBattleStore(state => state.pendingAction);

    const set = (key) => (value) => updateSetting(key, value);

    return (
        <Modal show={show} onHide={onHide} centered dialogClassName="sim-settings-modal">
            <Modal.Header closeButton className="bg-dark text-white border-secondary">
                <Modal.Title>Battle Settings</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                <Tabs defaultActiveKey="maths" className="mb-3" fill>

                    <Tab eventKey="maths" title="How the maths is done">
                        <p className="text-muted small mb-2">Dice</p>
                        {pendingAction && (
                            <p className="text-warning small mb-2">Resolve the pending outcome before changing dice mode.</p>
                        )}
                        <DiceMode id="dice-avg" label="Avg Die" mode="avg" current={settings.diceMode} onPick={set("diceMode")} disabled={!!pendingAction}>
                            Expected value - probability-weighted averages. Best for theorycrafting; the condition % breakdowns only appear in this mode.
                        </DiceMode>
                        <DiceMode id="dice-luck" label="Lucky Rolls (real dice)" mode="luck" current={settings.diceMode} onPick={set("diceMode")} disabled={!!pendingAction}>
                            Rolls real dice once - a single sample, not an average. Shows how lucky/unlucky the roll was vs expected.
                        </DiceMode>
                        <DiceMode id="dice-choose" label="Choose Outcome" mode="choose" current={settings.diceMode} onPick={set("diceMode")} disabled={!!pendingAction}>
                            You pick each result (crit/hit/miss) per target - for deliberate "what if" scenarios.
                        </DiceMode>

                        <hr className="border-secondary" />
                        <p className="text-muted small mb-2">What the recap counts</p>
                        <Switch id="ignore-hp" label="Ignore HP changes" checked={settings.ignoreHP} onChange={set("ignoreHP")}>
                            On: targets never actually lose HP, but the recap still shows full theoretical damage - good for repeating the same experiment.
                        </Switch>
                        <Switch id="cap-overkill" label="Cap overkill damage" checked={settings.capOverkill} onChange={set("capOverkill")}>
                            On: damage counted against a dying/dead target is capped at its remaining HP, so overkill isn't added to the recap totals.
                        </Switch>
                        <Note indent={5}>
                            Together: with HP changes ignored nothing ever loses health, so the cap measures against
                            full HP on every action rather than against what the last one left. Only a single action
                            bigger than the whole health pool is trimmed.
                        </Note>

                        <div className="border border-secondary rounded p-2 small">
                            <div className="fw-semibold mb-1">Repeating the same experiment</div>
                            Avg Die, Ignore HP changes on, Cap overkill off. Every run then starts from the same board
                            and counts the same damage, so two builds are compared on their totals rather than on which
                            one happened to drop a target first.
                        </div>
                    </Tab>

                    <Tab eventKey="assistance" title="What the app does for me">
                        <p className="text-muted small mb-2">Bookkeeping</p>
                        <Switch id="auto-actions" label="Ignore action cost" checked={settings.autoActions} onChange={set("autoActions")}>
                            On: actions are free (no 3-action turn limit). Off: each action spends from the 3 action pips.
                        </Switch>
                        <Switch id="auto-map" label="Auto increment MAP" checked={settings.autoMAP} onChange={set("autoMAP")}>
                            On: the multiple-attack penalty steps up automatically each attack (and the MAP control becomes read-only).
                        </Switch>
                        <Switch id="auto-decrement" label="Auto-tick durations &amp; persistent damage" checked={settings.autoDecrementConditions} onChange={set("autoDecrementConditions")}>
                            At end of round: decrement condition durations and roll persistent-damage flat checks (and apply the damage). Off: nothing ticks.
                        </Switch>

                        <hr className="border-secondary" />
                        <p className="text-muted small mb-2">Board</p>
                        <Switch id="compact-cards" label="Compact character cards" checked={settings.compactCards} onChange={set("compactCards")}>
                            Drops the portrait and the boxes below the conditions, so a six versus six board fits on one screen. Each card still expands on its own.
                        </Switch>
                    </Tab>

                </Tabs>
            </Modal.Body>
            <Modal.Footer className="bg-dark border-secondary">
                <Button variant="outline-light" onClick={onHide}>Close</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default SettingsModal;
