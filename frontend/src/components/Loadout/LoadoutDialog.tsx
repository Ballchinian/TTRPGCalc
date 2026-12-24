import { useState } from "react";
import { Button } from "react-bootstrap";
import { useSignedIn } from "../../signedIn";
import { useGameDataStore } from "../../store/gameDataStore";
import DarkModal from "../utility/DarkModal";
import LinkButton from "../utility/LinkButton";
import SmallButton from "../utility/SmallButton";
import ItemPickerModal from "./ItemPickerModal";
import { pickerItems } from "./pickerItems";
import StandingBonuses from "./StandingBonuses";
import { useArsenal } from "./useArsenal";
import type { Combatant } from "../../../../backend/types/combatant.ts";

export type LoadoutOwner = Pick<Combatant, "name" | "sourceID">;

type Kind = keyof typeof KINDS;

interface CarriedProps {
    kind: Kind;
    names: string[];
    onAdd: () => void;
    onRemove: (name: string) => void;
}

const KINDS = {
    weapons: { title: "Weapons", key: "selectedWeapons", make: "Make a weapon", builder: "/action-builder/weapon" },
    spells: { title: "Spells", key: "selectedSpells", make: "Make a spell", builder: "/action-builder/spell" },
} as const;

const Carried = ({ kind, names, onAdd, onRemove }: CarriedProps) => (
    <section className="mb-4">
        <h3 className="fs-6">{KINDS[kind].title}</h3>
        <ul className="list-unstyled mb-2">
            {names.map(name => (
                <li key={name} className="d-flex justify-content-between align-items-center py-1">
                    {name}
                    <SmallButton aria-label={`Remove ${name}`} onClick={() => onRemove(name)}>Remove</SmallButton>
                </li>
            ))}
        </ul>
        <Button size="sm" variant="outline-light" onClick={onAdd}>Add {kind}</Button>
    </section>
);

function LoadoutDialog({ owner, onClose }: { owner: LoadoutOwner; onClose: () => void }) {
    const [picking, setPicking] = useState<Kind | null>(null);
    const signedIn = useSignedIn();
    const allItems = useGameDataStore(state => state.allItems);
    const { arsenal, save, toggle } = useArsenal(owner.sourceID);

    if (picking) {
        const { key, make, builder } = KINDS[picking];
        return (
            <ItemPickerModal
                show onHide={() => setPicking(null)} title={`Add ${picking}`} items={pickerItems(allItems[picking])}
                selectedItems={arsenal[key]} onToggle={name => toggle(key, name)}
            >
                {signedIn && <p className="mt-3 mb-0">Not in the list? <LinkButton variant="outline-light" to={builder}>{make}</LinkButton></p>}
            </ItemPickerModal>
        );
    }
    return (
        <DarkModal show onHide={onClose} title={`${owner.name}: weapons and spells`} footer={<Button variant="outline-light" onClick={onClose}>Done</Button>}>
            {(["spells", "weapons"] as const).map(kind => (
                <Carried
                    key={kind} kind={kind} names={arsenal[KINDS[kind].key]}
                    onAdd={() => setPicking(kind)} onRemove={name => toggle(KINDS[kind].key, name)}
                />
            ))}
            <StandingBonuses arsenal={arsenal} save={save} />
        </DarkModal>
    );
}

export default LoadoutDialog;
