import { useState } from "react";
import { Button, Card, CardBody, Col, Row } from "react-bootstrap";
import PlainButton from "../utility/PlainButton";
import AddModifierModal from "./AddModifierModal";

const KINDS = {
    resistances: { heading: "Resistances", title: "Add Resistance", hasValue: true },
    weaknesses: { heading: "Weaknesses", title: "Add Weakness", hasValue: true },
    immunities: { heading: "Immunities", title: "Add Immunity", hasValue: false },
};
const typeOf = (modifier) => modifier.damageType ?? modifier;

function ModifierCard({ heading, modifiers, onRemove, onAdd }) {
    return (
        <Card style={{ maxWidth: "215px" }}>
            <CardBody>
                <h4>{heading}</h4>
                {modifiers.map(modifier => {
                    const type = typeOf(modifier);
                    return (
                        <PlainButton
                            key={type} className="list-choice d-block w-100 text-start text-capitalize text-truncate"
                            title={`Remove ${type}`} onClick={() => onRemove(type)}
                        >
                            {type}{modifier.value !== undefined && ` (${modifier.value})`}
                        </PlainButton>
                    );
                })}
                <Button size="sm" variant="outline-primary" className="w-100 mt-1" aria-label={`Add to ${heading.toLowerCase()}`} onClick={onAdd}>+ Add</Button>
            </CardBody>
        </Card>
    );
}

function DamageModifiers({ sheet: { form, change } }) {
    const [adding, setAdding] = useState(null);
    const without = (kind, type) => form[kind].filter(m => typeOf(m) !== type);
    const add = (type, value) => change({
        [adding]: [...without(adding, type), KINDS[adding].hasValue ? { damageType: type, value } : type],
    });

    return (
        <>
            <Row className="gx-3">
                {Object.entries(KINDS).map(([kind, { heading }]) => (
                    <Col xs={4} key={kind}>
                        <ModifierCard
                            heading={heading} modifiers={form[kind]} onAdd={() => setAdding(kind)}
                            onRemove={type => change({ [kind]: without(kind, type) })}
                        />
                    </Col>
                ))}
            </Row>
            {adding && <AddModifierModal {...KINDS[adding]} taken={form[adding].map(typeOf)} onAdd={add} onClose={() => setAdding(null)} />}
        </>
    );
}

export default DamageModifiers;
