import { useId, useState, type KeyboardEvent, type CSSProperties } from "react";
import { Form } from "react-bootstrap";

interface SearchOptionProps {
    id: string;
    active: boolean;
    label: string;
    image?: string | null;
    onHover: () => void;
    onPick: () => void;
}

interface SearchProps<Item> {
    list: Item[];
    getLabel: (item: Item) => string;
    onSelect: (item: Item) => void;
    onBlur: () => void;
}

interface SearchbarToggleProps<Item> extends Omit<SearchProps<Item>, "list" | "getLabel"> {
    placeholder?: string;
    list?: Item[];
    getLabel?: (item: Item) => string;
    getImage?: (item: Item) => string | null | undefined;
}

const listStyle: CSSProperties = {
    background: "var(--app-panel)",
    color: "#dfe6e2",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: "4px",
    marginTop: "2px",
    maxHeight: "120px",
    overflowY: "auto",
};
const optionStyle = (active: boolean): CSSProperties => ({
    padding: "4px 8px", display: "flex", alignItems: "center", gap: "8px", cursor: "pointer",
    background: active ? "rgba(255,255,255,0.08)" : "transparent",
});
const imageStyle: CSSProperties = { width: "24px", height: "24px", objectFit: "cover" };
const scrollToActive = (el: HTMLElement | null) => { el?.scrollIntoView?.({ block: "nearest" }); };

function SearchOption({ id, active, label, image, onHover, onPick }: SearchOptionProps) {
    return (
        <div
            id={id} role="option" aria-selected={active} tabIndex={-1} ref={active ? scrollToActive : undefined}
            style={optionStyle(active)} onMouseEnter={onHover}
            //Pressing would blur the input, which closes the list before a click lands
            onMouseDown={e => { e.preventDefault(); onPick(); }}
        >
            {image && <img alt="" src={image} style={imageStyle} />}
            <span>{label}</span>
        </div>
    );
}

function useSearch<Item>({ list, getLabel, onSelect, onBlur }: SearchProps<Item>) {
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(-1);
    const matches = query ? list.filter(item => getLabel(item)?.toLowerCase().includes(query.toLowerCase())) : [];

    const search = (text: string) => { setQuery(text); setActive(-1); };
    const pick = (item: Item) => { onSelect(item); search(""); };
    const close = () => { search(""); onBlur(); };
    const move = (step: number) => setActive(i => (i < 0 && step < 0 ? matches.length - 1 : (i + step + matches.length) % matches.length));
    const keys: Partial<Record<string, () => void>> = {
        ArrowDown: () => move(1),
        ArrowUp: () => move(-1),
        Enter: () => {
            const item = matches[active];
            if (item) pick(item);
        },
        Escape: close,
    };
    const onKeyDown = (e: KeyboardEvent) => {
        const run = keys[e.key];
        if (!run || (matches.length === 0 && e.key !== "Escape")) return;
        e.preventDefault();
        run();
    };
    return { query, matches, active, setActive, search, pick, close, onKeyDown };
}

function SearchbarToggle<Item>({
    placeholder = "Search...", list = [], onSelect, onBlur, getLabel = String, getImage = () => null,
}: SearchbarToggleProps<Item>) {
    const id = useId();
    const { query, matches, active, setActive, search, pick, close, onKeyDown } = useSearch({ list, getLabel, onSelect, onBlur });

    return (
        <div className="mb-3">
            <Form.Control
                type="text" role="combobox" autoComplete="off" autoFocus
                placeholder={placeholder} aria-label={placeholder}
                aria-expanded={matches.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
                value={query}
                onChange={e => search(e.target.value)} onBlur={close} onKeyDown={onKeyDown}
            />
            {matches.length > 0 && (
                <div id={`${id}-list`} role="listbox" aria-label={placeholder} tabIndex={-1} style={listStyle}>
                    {matches.map((item, i) => (
                        <SearchOption
                            key={getLabel(item)} id={`${id}-${i}`} active={i === active}
                            label={getLabel(item)} image={getImage(item)}
                            onHover={() => setActive(i)} onPick={() => pick(item)}
                        />
                    ))}
                </div>
            )}
            {query && matches.length === 0 && (
                <div role="status" style={{ ...listStyle, padding: "4px 8px", color: "#8aa39a" }}>No matches</div>
            )}
        </div>
    );
}

export default SearchbarToggle;
