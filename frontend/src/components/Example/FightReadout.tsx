import type { ReactNode } from "react";
import { Table } from "react-bootstrap";
import { capitalise } from "../../utils/capitalise";
import TitledCard from "../utility/TitledCard";
import { summarizeFight } from "./summarizeFight";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Parties } from "../../store/battle/battleState";
import type { FightAction } from "./fightData";

type Summary = ReturnType<typeof summarizeFight>;

interface RowProps {
    label: string;
    value: number;
    indent?: boolean;
}

interface FightReadoutProps {
    parties: Parties;
    rounds: FightAction[][];
}

const RESULTS: { key: Exclude<keyof Summary, "byCondition" | "byActor">; label: string }[] = [
    { key: "rounds", label: "Rounds" },
    { key: "actions", label: "Actions taken" },
    { key: "totalDamage", label: "Total damage (both sides)" },
    { key: "heroDamage", label: "Hero party damage" },
    { key: "foeDamage", label: "Foe party damage" },
    { key: "addedByConditions", label: "Damage added by conditions (already in the total)" },
    { key: "ifOffGuard", label: "Extra damage if every target had been off-guard (not in the total)" },
    { key: "kills", label: "Kills" },
];

const Row = ({ label, value, indent = false }: RowProps) => (
    <tr>
        <td className={indent ? "ps-4" : undefined}>{label}</td>
        <td className="text-end">{value}</td>
    </tr>
);

const SectionRow = ({ children }: { children: ReactNode }) => (
    <tr><td colSpan={2} className="text-muted small pt-3">{children}</td></tr>
);

const names = (side: Combatant[]) => side.map(c => c.name).join(", ");

function FightReadout({ parties, rounds }: FightReadoutProps) {
    const summary = summarizeFight(rounds);

    return (
        <>
            <TitledCard className="mb-4" title="The fight">
                <div className="small">
                    <div><span className="text-muted">Heroes:</span> {names(parties.heroes)}</div>
                    <div><span className="text-muted">Foes:</span> {names(parties.foes)}</div>
                    <div><span className="text-muted">Resolved as:</span> Average dice</div>
                </div>
            </TitledCard>

            <TitledCard title="What happened">
                <Table bordered responsive variant="dark" className="mb-0">
                    <tbody>
                        {RESULTS.map(m => <Row key={m.key} label={m.label} value={summary[m.key]} />)}
                        <SectionRow>Damage removed from the fight</SectionRow>
                        <Row indent label="By resistance" value={summary.preventedByResistance} />
                        <Row indent label="By debuffs on the attacker" value={summary.preventedByDebuffs} />
                        <SectionRow>Damage added per condition</SectionRow>
                        {summary.byCondition.map(c => <Row key={c.name} indent label={capitalise(c.name)} value={c.damage} />)}
                        <SectionRow>Damage dealt per combatant</SectionRow>
                        {summary.byActor.map(a => <Row key={a.name} indent label={a.name} value={a.damage} />)}
                    </tbody>
                </Table>
            </TitledCard>
        </>
    );
}

export default FightReadout;
