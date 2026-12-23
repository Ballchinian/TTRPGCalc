import { useState } from "react";
import { Button, Card, CardBody, Col, Row } from "react-bootstrap";
import PlainButton from "../utility/PlainButton";
import AddModifierModal from "./AddModifierModal";
import type { DamageAdjustment } from "../../../../backend/types/combatant.ts";
import type { SheetProps } from "./useCharacterForm";

type Modifier = DamageAdjustment | string;

type ModifierKind = "resistances" | "weaknesses" | "immunities";

interface ModifierCardProps {
    heading: string;
    modifiers: Modifier[];
    onRemove: (type: string) => void;
    onAdd: () => void;
}

const KINDS: Record<ModifierKind, { heading: string; title: string; hasValue: boolean }> = {
    resistances: { heading: "Resistances", title: "Add Resistance", hasValue: true },
    weaknesses: { heading: "Weaknesses", title: "Add Weakness", hasValue: true },
    immunities: { heading: "Immunities", title: "Add Immunity", hasValue: false },
};
const KIND_NAMES = Object.keys(KINDS) as ModifierKind[];
const typeOf = (modifier: Modifier) => (typeof modifier === "string" ? modifier : modifier.damageType);

function ModifierCard({ heading, modifiers, onRemove, onAdd }: ModifierCardProps) {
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
                            {type}{typeof modifier !== "string" && ` (${modifier.value})`}
                        </PlainButton>
                    );
                })}
                <Button size="sm" variant="outline-primary" className="w-100 mt-1" aria-label={`Add to ${heading.toLowerCase()}`} onClick={onAdd}>+ Add</Button>
            </CardBody>
        </Card>
    );
}

function DamageModifiers({ sheet: { form, change } }: SheetProps) {
    const [adding, setAdding] = useState<ModifierKind | null>(null);
    const modifiersOf = (kind: ModifierKind): Modifier[] => form[kind];
    const without = (kind: ModifierKind, type: string) => modifiersOf(kind).filter(m => typeOf(m) !== type);
    const add = (kind: ModifierKind, type: string, value: number) => change({
        [kind]: [...without(kind, type), KINDS[kind].hasValue ? { damageType: type, value } : type],
    });

    return (
        <>
            <Row className="gx-3">
                {KIND_NAMES.map(kind => (
                    <Col xs={4} key={kind}>
                        <ModifierCard
                            heading={KINDS[kind].heading} modifiers={form[kind]} onAdd={() => setAdding(kind)}
                            onRemove={type => change({ [kind]: without(kind, type) })}
                        />
                    </Col>
                ))}
            </Row>
            {adding && (
                <AddModifierModal
                    {...KINDS[adding]} taken={modifiersOf(adding).map(typeOf)}
                    onAdd={(type, value) => add(adding, type, value)} onClose={() => setAdding(null)}
                />
            )}
        </>
    );
}

export default DamageModifiers;
