import { Card } from "react-bootstrap";
import { ConditionsSection, DamageSection, ModesSection, ResolutionSection, WorthSection } from "./GuideSections";

const SECTIONS = {
    worth: "Is it worth it?",
    resolution: "How an action is resolved",
    modes: "Resolution modes",
    damage: "Damage",
    conditions: "Conditions and durations",
};

const Guide = () => (
    <div className="container py-4 text-white" style={{ maxWidth: "900px" }}>
        <h2 className="mb-1">How this works</h2>
        <p className="text-muted">What the engine does with an action, and how to read what it hands back.</p>
        <Card className="mb-4">
            <Card.Body className="d-flex flex-wrap gap-3 small py-2">
                {Object.entries(SECTIONS).map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
            </Card.Body>
        </Card>
        <WorthSection />
        <ResolutionSection />
        <ModesSection />
        <DamageSection />
        <ConditionsSection />
    </div>
);

export default Guide;
