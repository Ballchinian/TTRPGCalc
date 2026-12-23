import type { ReactNode } from "react";
import { Button } from "react-bootstrap";

interface DialogButtonsProps {
    cancel?: ReactNode;
    onCancel: () => void;
    confirm: ReactNode;
    onConfirm: () => void;
    variant?: string;
    disabled?: boolean;
    busy?: boolean;
}

const DialogButtons = ({ cancel = "Cancel", onCancel, confirm, onConfirm, variant = "success", disabled, busy }: DialogButtonsProps) => (
    <>
        <Button variant="outline-secondary" onClick={onCancel} disabled={busy}>{cancel}</Button>
        <Button variant={variant} onClick={onConfirm} disabled={busy || disabled}>{confirm}</Button>
    </>
);

export default DialogButtons;
