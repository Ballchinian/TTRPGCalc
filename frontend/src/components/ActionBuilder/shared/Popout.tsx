import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type CSSProperties } from "react";
import { Overlay, Popover } from "react-bootstrap";
import PlainButton from "../../utility/PlainButton";

interface PopoutProps {
    label: string;
    items: string[];
    onRemove: (index: number) => void;
}

const labelStyle: CSSProperties = { minWidth: "60px" };
const triggerStyle: CSSProperties = { ...labelStyle, textDecoration: "underline dotted" };
const rowStyle: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" };
const LEAVE_MS = 80;

function Popout({ label, items, onRemove }: PopoutProps) {
    const [show, setShow] = useState(false);
    const wrapper = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(leaving.current), []);

    if (!items.length) return <span style={labelStyle}>{label}</span>;

    const open = () => { clearTimeout(leaving.current); setShow(true); };
    const close = () => {
        clearTimeout(leaving.current);
        leaving.current = setTimeout(() => setShow(false), LEAVE_MS);
    };
    const onBlur = ({ relatedTarget }: FocusEvent) => { if (!wrapper.current?.contains(relatedTarget)) close(); };
    const onKeyDown = ({ key }: KeyboardEvent) => { if (key === "Escape") setShow(false); };

    return (
        <div ref={wrapper} role="group" aria-label={label} onMouseEnter={open} onMouseLeave={close} onBlur={onBlur} onKeyDown={onKeyDown}>
            <button type="button" ref={trigger} className="hint-button" style={triggerStyle} aria-expanded={show} onFocus={open} onClick={open}>
                {label}
            </button>
            <Overlay target={trigger} container={wrapper} show={show} placement="right">
                <Popover>
                    <Popover.Body style={{ backgroundColor: "var(--app-panel)", color: "white" }}>
                        {items.map((item, i) => (
                            <div key={i} style={rowStyle}>
                                <span>{item}</span>
                                <PlainButton aria-label={`Remove ${item}`} style={{ color: "#ff7b7b" }} onClick={() => onRemove(i)}>✕</PlainButton>
                            </div>
                        ))}
                    </Popover.Body>
                </Popover>
            </Overlay>
        </div>
    );
}

export default Popout;
