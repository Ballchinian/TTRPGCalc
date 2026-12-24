import { Card } from "react-bootstrap";
import CharacterSection from "./CharacterSection";
import { BattleSection, ConditionsSection, DndSection, WorthSection } from "./GuideSections";

const SECTIONS = {
    worth: "Which action is worth it?",
    battle: "Playing a battle out",
    conditions: "Damage and conditions",
    character: "Your character",
    dnd: "D&D rules",
};

const Guide = () => (
    <div className="container py-4 text-white" style={{ maxWidth: "900px" }}>
        <h2 className="mb-3">How it works</h2>
        <Card className="mb-4">
            <Card.Body className="d-flex flex-wrap gap-3 small py-2">
                {Object.entries(SECTIONS).map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
            </Card.Body>
        </Card>
        <WorthSection />
        <BattleSection />
        <ConditionsSection />
        <CharacterSection />
        <DndSection />
    </div>
);

export default Guide;
