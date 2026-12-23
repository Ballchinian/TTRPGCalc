import { Card, Table } from "react-bootstrap";
import { summarizeFight } from "./summarizeFight";

const RESULTS = [
    { key: "rounds", label: "Rounds" },
    { key: "actions", label: "Actions taken" },
    { key: "totalDamage", label: "Total damage (both sides)" },
    { key: "heroDamage", label: "Hero party damage" },
    { key: "foeDamage", label: "Foe party damage" },
    { key: "addedByConditions", label: "Damage added by conditions (already in the total)" },
    { key: "ifOffGuard", label: "Extra damage if every target had been off-guard (not in the total)" },
    { key: "kills", label: "Kills" },
];

const Row = ({ label, value, indent = false }) => (
    <tr>
        <td className={indent ? "ps-4" : undefined}>{label}</td>
        <td className="text-end">{value}</td>
    </tr>
);

const SectionRow = ({ children }) => (
    <tr><td colSpan={2} className="text-muted small pt-3">{children}</td></tr>
);

const capitalize = (name) => name.charAt(0).toUpperCase() + name.slice(1);
const names = (side) => side.map(c => c.name).join(", ");

function FightReadout({ parties, rounds }) {
    const summary = summarizeFight(rounds);

    return (
        <>
            <Card className="mb-4">
                <Card.Body>
                    <h5 className="mb-3">The fight</h5>
                    <div className="small">
                        <div><span className="text-muted">Heroes:</span> {names(parties.heroes)}</div>
                        <div><span className="text-muted">Foes:</span> {names(parties.foes)}</div>
                        <div><span className="text-muted">Resolved as:</span> Average dice</div>
                    </div>
                </Card.Body>
            </Card>

            <Card>
                <Card.Body>
                    <h5 className="mb-3">What happened</h5>
                    <Table bordered responsive variant="dark" className="mb-0">
                        <tbody>
                            {RESULTS.map(m => <Row key={m.key} label={m.label} value={summary[m.key]} />)}
                            <SectionRow>Damage removed from the fight</SectionRow>
                            <Row indent label="By resistance" value={summary.preventedByResistance} />
                            <Row indent label="By debuffs on the attacker" value={summary.preventedByDebuffs} />
                            <SectionRow>Damage added per condition</SectionRow>
                            {summary.byCondition.map(c => <Row key={c.name} indent label={capitalize(c.name)} value={c.damage} />)}
                            <SectionRow>Damage dealt per combatant</SectionRow>
                            {summary.byActor.map(a => <Row key={a.name} indent label={a.name} value={a.damage} />)}
                        </tbody>
                    </Table>
                </Card.Body>
            </Card>
        </>
    );
}

export default FightReadout;
