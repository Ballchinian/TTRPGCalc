import { cloneElement, useRef, useState } from "react";
import { OverlayTrigger } from "react-bootstrap";

const HOVER_FOCUS = ["hover", "focus"];
const LEAVE_MS = 150;

//WCAG 1.4.13: a tooltip stays open under the pointer, and Escape closes it
function Tip({ overlay, placement = "top", children, ...rest }) {
    const [show, setShow] = useState(false);
    const leaving = useRef(null);
    const toggle = (open) => {
        clearTimeout(leaving.current);
        if (open) setShow(true);
        else leaving.current = setTimeout(() => setShow(false), LEAVE_MS);
    };

    return (
        <OverlayTrigger
            trigger={HOVER_FOCUS} placement={placement} show={show} onToggle={toggle} rootClose
            overlay={cloneElement(overlay, { onMouseEnter: () => toggle(true), onMouseLeave: () => toggle(false) })}
            {...rest}
        >
            {children}
        </OverlayTrigger>
    );
}

export default Tip;
