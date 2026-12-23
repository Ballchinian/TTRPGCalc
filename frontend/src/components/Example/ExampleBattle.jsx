import { Card } from "react-bootstrap";
import AccountNotice from "./AccountNotice";
import { EXAMPLE_BATTLE_NAME, EXAMPLE_BATTLE_NOTES, EXAMPLE_BATTLE_TAGS, EXAMPLE_HIGHLIGHTS, EXAMPLE_ROUNDS, exampleBoard } from "./fightData";
import FightReadout from "./FightReadout";
import LoadExampleCard from "./LoadExampleCard";

const Highlights = () => (
    <Card className="mb-4">
        <Card.Body>
            <h5 className="mb-3">What this fight is here to show</h5>
            {EXAMPLE_HIGHLIGHTS.map(({ heading, body }) => (
                <div key={heading} className="mb-3">
                    <div className="fw-semibold">{heading}</div>
                    <div className="text-muted small">{body}</div>
                </div>
            ))}
        </Card.Body>
    </Card>
);

const ExampleBattle = ({ authed = false }) => (
    <div className="container py-4 text-white" style={{ maxWidth: "900px" }}>
        <h2 className="mb-1">{EXAMPLE_BATTLE_NAME}</h2>
        <div className="text-muted small mb-3">An example battle, already played out</div>
        <p className="lead">{EXAMPLE_BATTLE_NOTES}</p>
        <div className="mb-4 d-flex flex-wrap gap-1">
            {EXAMPLE_BATTLE_TAGS.map(t => <span key={t} className="badge bg-secondary">{t}</span>)}
        </div>
        <Highlights />
        <FightReadout parties={exampleBoard().parties} rounds={EXAMPLE_ROUNDS} />
        <div className="mt-4">{authed ? <LoadExampleCard /> : <AccountNotice />}</div>
    </div>
);

export default ExampleBattle;
