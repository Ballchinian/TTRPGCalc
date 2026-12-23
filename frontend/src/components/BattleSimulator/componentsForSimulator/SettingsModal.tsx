import type { ReactNode } from "react";
import { Button, Form, Tab, Tabs } from "react-bootstrap";
import { DICE_MODES } from "../../../data/diceModes";
import { useBattleStore } from "../../../store/battleStore";
import DarkModal from "../../utility/DarkModal";
import type { BattleSettings } from "../../../store/battle/battleState";

interface SwitchProps {
    id: string;
    setting: Exclude<keyof BattleSettings, "diceMode">;
    label: string;
    children: ReactNode;
}

const useSetting = <Key extends keyof BattleSettings>(key: Key) => [
    useBattleStore(state => state.settings[key]),
    (value: BattleSettings[Key]) => useBattleStore.getState().updateSetting(key, value),
] as const;

const Heading = ({ children }: { children: ReactNode }) => <p className="text-muted small mb-2">{children}</p>;

function Switch({ id, setting, label, children }: SwitchProps) {
    const [checked, setChecked] = useSetting(setting);
    return (
        <>
            <Form.Check type="switch" id={id} label={label} checked={!!checked} onChange={e => setChecked(e.target.checked)} className="mb-0" />
            <div className="text-muted small ms-5 mb-2">{children}</div>
        </>
    );
}

function DiceModes() {
    const [current, setMode] = useSetting("diceMode");
    const locked = useBattleStore(state => !!state.pendingAction);
    return (
        <>
            <Heading>Dice</Heading>
            {locked && <p className="text-warning small mb-2">Resolve the pending outcome before changing dice mode.</p>}
            {DICE_MODES.map(({ id, label, hint }) => (
                <div key={id}>
                    <Form.Check
                        type="radio" id={`dice-${id}`} label={label} className="mb-0"
                        checked={current === id} onChange={() => setMode(id)} disabled={locked}
                    />
                    <div className="text-muted small ms-4 mb-2">{hint}</div>
                </div>
            ))}
        </>
    );
}

const MathsSettings = () => (
    <>
        <DiceModes />
        <hr className="border-secondary" />
        <Heading>Hit points</Heading>
        <Switch id="ignore-hp" setting="ignoreHP" label="Ignore HP changes">
            On: an action never changes anyone's HP, and the combat log still shows its full damage. Good for trying the same action again and again.
        </Switch>
    </>
);

const AssistanceSettings = () => (
    <>
        <Heading>Bookkeeping</Heading>
        <Switch id="auto-actions" setting="autoActions" label="Ignore action cost">
            On: actions are free (no 3-action turn limit). Off: each action spends from the 3 action pips.
        </Switch>
        <Switch id="auto-map" setting="autoMAP" label="Auto increment MAP">
            On: the multiple-attack penalty steps up automatically each attack (and the MAP control becomes read-only).
        </Switch>
        <Switch id="auto-decrement" setting="autoDecrementConditions" label="Auto-tick durations &amp; persistent damage">
            On: condition durations tick and persistent damage lands with its flat check, at the end of the affected creature's turn or, with no initiative order, at the end of the round. Off: nothing ticks.
        </Switch>
        <hr className="border-secondary" />
        <Heading>Board</Heading>
        <Switch id="compact-cards" setting="compactCards" label="Compact character cards">
            Drops the portrait and the boxes below the conditions, so a six versus six board fits on one screen. Each card still expands on its own.
        </Switch>
        <Switch id="hotkeys" setting="hotkeys" label="Keyboard shortcuts">
            On: single letters act on the battle, such as N for the next turn. Turn it off if you use speech input or press keys by accident.
        </Switch>
    </>
);

function SettingsModal({ show, onHide }: { show: boolean; onHide: () => void }) {
    return (
        <DarkModal
            show={show} onHide={onHide} dialogClassName="sim-settings-modal" title="Battle Settings"
            footer={<Button variant="outline-light" onClick={onHide}>Close</Button>}
        >
            <Tabs defaultActiveKey="maths" className="mb-3" fill>
                <Tab eventKey="maths" title="How the maths is done"><MathsSettings /></Tab>
                <Tab eventKey="assistance" title="What the app does for me"><AssistanceSettings /></Tab>
            </Tabs>
        </DarkModal>
    );
}

export default SettingsModal;
