import { useState, type CSSProperties } from "react";
import { Button, Col, Form, Row } from "react-bootstrap";
import DarkModal from "../../utility/DarkModal";
import Hint from "../../utility/Hint";
import AddDamage from "./AddDamage";
import { NO_EFFECTS, type SpellFieldsProps, type SpellOutcomes } from "./spellData";
import type { DamageEffect } from "../../../../../backend/types/action.ts";

const headingStyle: CSSProperties = { display: "block", width: "100%", marginBottom: "0.5rem", textAlign: "center" };
const HINT = "Marks this spell as a basic save. Use \"Set Basic Damage\" to auto-fill standard PF2e scaling: Crit Failure *2, Failure *1, Success *0.5, Crit Success *0.";

const basicOutcomes = (damage: DamageEffect): SpellOutcomes => ({
    ...NO_EFFECTS,
    criticalFailure: [{ ...damage, multiplier: 2 }],
    failure: [{ ...damage, multiplier: 1 }],
    success: [{ ...damage, multiplier: 0.5 }],
});

function BasicDamage({ onSet }: { onSet: (outcomes: SpellOutcomes) => void }) {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    return (
        <Col>
            <span style={headingStyle}>Basic Damage</span>
            <Button size="sm" className="w-100" variant="primary" onClick={() => setOpen(true)}>Set Basic Damage</Button>
            <DarkModal centered={false} show={open} onHide={close} aria-label="Basic damage">
                <AddDamage onConfirm={damage => { onSet(basicOutcomes(damage)); close(); }} onCancel={close} />
            </DarkModal>
        </Col>
    );
}

const BasicSaveFields = ({ form: { basicSave }, change }: SpellFieldsProps) => (
    <Row className="mb-4">
        <Col>
            <Hint text={HINT} style={headingStyle}>Basic Spell ?</Hint>
            <Form.Check
                type="switch" id="basicSave" name="basicSave" aria-label="Basic save" style={{ marginLeft: "5px" }} checked={basicSave}
                onChange={e => change(e.target.checked ? { basicSave: true } : { basicSave: false, outcomes: NO_EFFECTS })}
            />
        </Col>
        {basicSave && <BasicDamage onSet={outcomes => change({ outcomes })} />}
    </Row>
);

export default BasicSaveFields;
