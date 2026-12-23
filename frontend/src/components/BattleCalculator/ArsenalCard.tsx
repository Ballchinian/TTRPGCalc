import { useState, type CSSProperties } from "react";
import { Button, Card } from "react-bootstrap";
import PlainButton from "../utility/PlainButton";
import { cardStyle } from "./cardStyle";
import ItemPickerModal from "./ItemPickerModal";
import type { ArsenalControls } from "./useArsenal";
import type { PickerItem } from "./useCalculatorData";

interface ArsenalListProps {
    title: string;
    items: PickerItem[];
    selected: string[];
    onToggle: (name: string) => void;
    onReset: () => void;
}

interface ArsenalCardProps extends Pick<ArsenalControls, "arsenal" | "toggle" | "reset"> {
    weapons: PickerItem[];
    spells: PickerItem[];
}

const listStyle: CSSProperties = { listStylePosition: "inside", paddingLeft: "0.75rem", marginBottom: 0 };

function ArsenalList({ title, items, selected, onToggle, onReset }: ArsenalListProps) {
    const [picking, setPicking] = useState(false);
    return (
        <div className="mb-4">
            <div className="d-flex justify-content-between align-items-center gap-3 mb-1">
                <p className="mb-0">{title}s</p>
                <Button size="sm" variant="outline-danger" onClick={onReset}>Reset</Button>
            </div>
            <ul style={listStyle}>
                {selected.map(name => (
                    <li key={name} className="mb-2">
                        <PlainButton className="list-choice" title={`Remove ${name}`} onClick={() => onToggle(name)}>{name}</PlainButton>
                    </li>
                ))}
            </ul>
            <Button size="sm" variant="outline-primary" className="mt-2" onClick={() => setPicking(true)}>+ Add {title}</Button>
            <ItemPickerModal
                show={picking} onHide={() => setPicking(false)} title={`Add ${title}`}
                items={items} selectedItems={selected} onToggle={onToggle}
            />
        </div>
    );
}

const ArsenalCard = ({ weapons, spells, arsenal, toggle, reset }: ArsenalCardProps) => (
    <Card style={cardStyle}>
        <h2 className="text-center mb-4">Select Arsenal</h2>
        <ArsenalList
            title="Weapon" items={weapons} selected={arsenal.selectedWeapons}
            onToggle={name => toggle("selectedWeapons", name)} onReset={() => reset("selectedWeapons")}
        />
        <ArsenalList
            title="Spell" items={spells} selected={arsenal.selectedSpells}
            onToggle={name => toggle("selectedSpells", name)} onReset={() => reset("selectedSpells")}
        />
    </Card>
);

export default ArsenalCard;
