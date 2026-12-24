import { useState, type ReactNode } from "react";
import { Button, Form } from "react-bootstrap";
import { capitalise } from "../../utils/capitalise";
import DarkModal from "../utility/DarkModal";
import PlainButton from "../utility/PlainButton";
import "./Loadout.css";
import type { PickerItem } from "./pickerItems";

interface TagFilterProps {
    tags: string[];
    active: string | null;
    onPick: (tag: string | null) => void;
}

interface ItemRowProps {
    item: PickerItem;
    selected: boolean;
    onToggle: () => void;
}

interface ItemPickerModalProps {
    show: boolean;
    onHide: () => void;
    title: string;
    items: PickerItem[];
    selectedItems: string[];
    onToggle: (name: string) => void;
    children?: ReactNode;
}

const TagFilter = ({ tags, active, onPick }: TagFilterProps) => (
    <div className="d-flex flex-wrap gap-2 mb-3">
        {[null, ...tags].map(tag => (
            <Button
                key={tag ?? "all"} size="sm" aria-pressed={active === tag}
                variant={active === tag ? "primary" : "outline-secondary"}
                onClick={() => onPick(active === tag ? null : tag)}
            >
                {tag ? capitalise(tag) : "All"}
            </Button>
        ))}
    </div>
);

const ItemRow = ({ item, selected, onToggle }: ItemRowProps) => (
    <PlainButton className="item-row" aria-pressed={selected} onClick={onToggle}>
        <span>
            {item.name}
            {item.description && <span className="item-description">{item.description}</span>}
        </span>
        <span style={{ fontSize: "0.75rem", opacity: 0.8 }}>
            {item.tags.map(capitalise).join(" / ")}{selected ? " ✓" : ""}
        </span>
    </PlainButton>
);

function ItemPickerModal({ show, onHide, title, items, selectedItems, onToggle, children }: ItemPickerModalProps) {
    const [tag, setTag] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const tags = [...new Set(items.flatMap(item => item.tags))].sort();
    const shown = items.filter(item =>
        (!tag || item.tags.includes(tag)) && item.name.toLowerCase().includes(search.toLowerCase()));
    const close = () => { setTag(null); setSearch(""); onHide(); };
    return (
        <DarkModal show={show} onHide={close} size="lg" centered={false} title={title} footer={<Button variant="outline-secondary" onClick={close}>Done</Button>}>
            <TagFilter tags={tags} active={tag} onPick={setTag} />
            <Form.Control
                type="text" className="mb-3" placeholder="Search by name..." aria-label="Search by name"
                value={search} onChange={e => setSearch(e.target.value)}
            />
            <div style={{ maxHeight: "350px", overflowY: "auto" }}>
                {shown.length === 0 && <p className="text-muted">No items found.</p>}
                {shown.map(item => (
                    <ItemRow key={item.name} item={item} selected={selectedItems.includes(item.name)} onToggle={() => onToggle(item.name)} />
                ))}
            </div>
            {children}
        </DarkModal>
    );
}

export default ItemPickerModal;
