import type { ReactNode } from "react";
import { Button, Col, Row } from "react-bootstrap";
import { useHotkey } from "../../../hooks/useHotkey";
import { useBattleStore } from "../../../store/battleStore";
import Tip from "../../utility/Tip";

interface SelectionButtonProps {
    width: number;
    hint: string;
    variant: string;
    active: boolean;
    onToggle: () => void;
    children: ReactNode;
}

const SelectionButton = ({ width, hint, variant, active, onToggle, children }: SelectionButtonProps) => (
    <Col xs={width} className="d-flex">
        <Tip text={hint}>
            <Button variant={active ? "danger" : variant} onClick={onToggle} className="w-100">
                {active ? "Stop Selecting" : children}
            </Button>
        </Tip>
    </Col>
);

function SelectionButtons() {
    const mode = useBattleStore(state => state.target.mode);
    const targetType = useBattleStore(state => state.action.targetType);
    const toggleActor = useBattleStore(state => state.toggleTargetActiveActor);
    const toggleTargets = useBattleStore(state => state.toggleTargetCharacters);
    const resetTargetMode = useBattleStore(state => state.resetTargetMode);
    const takesTargets = targetType === "single" || targetType === "aoe";

    useHotkey("c", toggleActor);
    useHotkey("t", toggleTargets, takesTargets);
    useHotkey("Escape", resetTargetMode, !!mode);

    return (
        <Row className="g-2">
            <SelectionButton
                width={takesTargets ? 6 : 12} variant="outline-info" active={mode === "activeActor"} onToggle={toggleActor}
                hint="Click a card to choose the active character. Shortcut: C"
            >
                Select Active Character
            </SelectionButton>
            {takesTargets && (
                <SelectionButton
                    width={6} variant="outline-warning" active={mode === "targetCharacters"} onToggle={toggleTargets}
                    hint="Click cards to choose targets. With an action selected you can click them without this mode. Shortcut: T"
                >
                    Select Targets
                </SelectionButton>
            )}
        </Row>
    );
}

export default SelectionButtons;
