import { Modal, Form, Button, Tabs, Tab } from "react-bootstrap";
import { useBattleStore } from "../../../store/battleStore";
import { DICE_MODES } from "../../../data/diceModes";

/*
    Two tabs, because the settings answer two unrelated questions: what the numbers mean, and how much
    the app does for you.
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
                        {DICE_MODES.map(m => (
                            <DiceMode
                                key={m.id} id={`dice-${m.id}`} label={m.label} mode={m.id}
                                current={settings.diceMode} onPick={set("diceMode")} disabled={!!pendingAction}
                            >
                                {m.hint}
                            </DiceMode>
                        ))}

                        <hr className="border-secondary" />
                        <p className="text-muted small mb-2">Hit points</p>
                        <Switch id="ignore-hp" label="Ignore HP changes" checked={settings.ignoreHP} onChange={set("ignoreHP")}>
                            On: an action never changes anyone's HP, and the combat log still shows its full damage. Good for trying the same action again and again.
                        </Switch>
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
                            On: condition durations tick and persistent damage lands with its flat check, at the end of the affected creature's turn or, with no initiative order, at the end of the round. Off: nothing ticks.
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
