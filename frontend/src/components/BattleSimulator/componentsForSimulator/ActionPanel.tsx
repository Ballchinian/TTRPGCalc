import { useState, type CSSProperties } from "react";
import { Button, Card } from "react-bootstrap";
import { useHotkey } from "../../../hooks/useHotkey";
import { useBattleStore } from "../../../store/battleStore";
import ActionQuestion from "./action/ActionQuestion";
import ActionSearch from "./action/ActionSearch";
import CastRankPicker from "./action/CastRankPicker";
import CritSpecToggle from "./action/CritSpecToggle";
import MapPicker from "./action/MapPicker";
import { castRankOf } from "./action/castRank";
import { useResolveFlow } from "./action/useResolveFlow";
import { useSelectedAction } from "./action/useSelectedAction";

const cardStyle: CSSProperties = { width: "100%", padding: "10px", height: "auto" };
const actionNameStyle: CSSProperties = { fontSize: "22px", color: "white" };
const reactionStyle: CSSProperties = { fontSize: "13px", marginLeft: "8px", color: "#9ad", verticalAlign: "middle" };

const SelectedActionName = ({ name, isReaction }: { name: string; isReaction: boolean }) => (
    <p style={actionNameStyle}>
        {name}
        {isReaction && (
            <span style={reactionStyle} title="Reaction - doesn't cost an action; trigger it manually when its trigger occurs">
                ⟳ reaction
            </span>
        )}
    </p>
);

function ActionPanel() {
    const [chosenRank, setChosenRank] = useState<number | null>(null);
    const error = useBattleStore(state => state.error);
    const promptOpen = useBattleStore(state => state.pendingNichePrompts.length > 0);
    const selected = useSelectedAction();
    const { actor, spell, weapon } = selected;
    const castRank = castRankOf(spell, chosenRank, actor?.level);
    const flow = useResolveFlow(selected, castRank);

    const canResolve = !flow.resolving && !!actor && !!selected.name && !promptOpen;
    useHotkey("Enter", flow.start, canResolve && !flow.question);

    return (
        <Card style={cardStyle}>
            <Card.Body className="text-center">
                <h4>Actions</h4>
                {selected.name && <SelectedActionName name={selected.name} isReaction={selected.isReaction} />}
                <ActionSearch actor={actor} onSelect={() => setChosenRank(null)} />
                {spell && castRank !== null && <CastRankPicker spell={spell} castRank={castRank} resources={actor?.resources} onPick={setChosenRank} />}
                <div className="d-flex align-items-center gap-2 mb-3"><MapPicker selected={selected} /></div>
                {selected.type === "weapon" && <CritSpecToggle actor={actor} group={weapon?.group} />}
                <Button variant="success" className="w-100" onClick={flow.start} disabled={!canResolve} title="Shortcut: Enter">
                    {flow.resolving ? "Resolving..." : "Resolve Action"}
                </Button>
                {error && <p className="text-danger mt-2">{error}</p>}
                <ActionQuestion flow={flow} />
            </Card.Body>
        </Card>
    );
}

export default ActionPanel;
