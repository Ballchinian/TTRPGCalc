import { useState } from "react";
import { Button, Col, Form, Modal, Row, Tooltip } from "react-bootstrap";
import Hint from "../../utility/Hint";
import AddDamage from "./AddDamage";
import { NO_EFFECTS } from "./spellData";

const headingStyle = { display: "block", width: "100%", marginBottom: "0.5rem", textAlign: "center" };
const HINT = "Marks this spell as a basic save. Use \"Set Basic Damage\" to auto-fill standard PF2e scaling: Crit Failure *2, Failure *1, Success *0.5, Crit Success *0.";

const basicOutcomes = (damage) => ({
    ...NO_EFFECTS,
    criticalFailure: [{ ...damage, multiplier: 2 }],
    failure: [{ ...damage, multiplier: 1 }],
    success: [{ ...damage, multiplier: 0.5 }],
});

function BasicDamage({ onSet }) {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    return (
        <Col>
            <span style={headingStyle}>Basic Damage</span>
            <Button size="sm" className="w-100" variant="primary" onClick={() => setOpen(true)}>Set Basic Damage</Button>
            <Modal show={open} onHide={close} aria-label="Basic damage">
                <Modal.Body>
                    <AddDamage onConfirm={damage => { onSet(basicOutcomes(damage)); close(); }} onCancel={close} />
                </Modal.Body>
            </Modal>
        </Col>
    );
}

const BasicSaveFields = ({ form: { basicSave }, change }) => (
    <Row className="mb-4">
        <Col>
            <Hint overlay={<Tooltip>{HINT}</Tooltip>} style={headingStyle}>Basic Spell ?</Hint>
            <Form.Check
                type="switch" id="basicSave" name="basicSave" aria-label="Basic save" style={{ marginLeft: "5px" }} checked={basicSave}
                onChange={e => change(e.target.checked ? { basicSave: true } : { basicSave: false, outcomes: NO_EFFECTS })}
            />
        </Col>
        {basicSave && <BasicDamage onSet={outcomes => change({ outcomes })} />}
    </Row>
);

export default BasicSaveFields;
