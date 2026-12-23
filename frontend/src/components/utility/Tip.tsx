import { cloneElement, useRef, useState, type HTMLAttributes, type ReactElement, type ReactNode } from "react";
import { OverlayTrigger, Tooltip, type OverlayTriggerProps } from "react-bootstrap";

export interface TipProps extends Partial<Omit<OverlayTriggerProps, "overlay" | "children">> {
    text?: ReactNode;
    overlay?: ReactElement<HTMLAttributes<HTMLElement>>;
    children: ReactElement;
}

const HOVER_FOCUS: OverlayTriggerProps["trigger"] = ["hover", "focus"];
const LEAVE_MS = 150;

//WCAG 1.4.13: a tooltip stays open under the pointer, and Escape closes it
function Tip({ text, overlay = <Tooltip>{text}</Tooltip>, placement = "top", children, ...rest }: TipProps) {
    const [show, setShow] = useState(false);
    const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
    const toggle = (open: boolean) => {
        clearTimeout(leaving.current);
        if (open) setShow(true);
        else leaving.current = setTimeout(() => setShow(false), LEAVE_MS);
    };

    return (
        <OverlayTrigger
            trigger={HOVER_FOCUS} placement={placement} show={show} onToggle={toggle} rootClose
            overlay={cloneElement(overlay, { onMouseEnter: () => toggle(true), onMouseLeave: () => toggle(false) }) as OverlayTriggerProps["overlay"]}
            {...rest}
        >
            {children}
        </OverlayTrigger>
    );
}

export default Tip;
