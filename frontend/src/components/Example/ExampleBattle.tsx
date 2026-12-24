import TitledCard from "../utility/TitledCard";
import AccountNotice from "./AccountNotice";
import { EXAMPLE_BATTLE_NAME, EXAMPLE_BATTLE_NOTES, EXAMPLE_BATTLE_TAGS, EXAMPLE_HIGHLIGHTS, EXAMPLE_ROUNDS } from "./fightData";
import { exampleBoard } from "./exampleFight";
import FightReadout from "./FightReadout";
import LoadExampleCard from "./LoadExampleCard";

const Highlights = () => (
    <TitledCard className="mb-4" title="What this fight is here to show">
        {EXAMPLE_HIGHLIGHTS.map(({ heading, body }) => (
            <div key={heading} className="mb-3">
                <div className="fw-semibold">{heading}</div>
                <div className="text-muted small">{body}</div>
            </div>
        ))}
    </TitledCard>
);

const ExampleBattle = ({ authed = false }: { authed?: boolean }) => (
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
