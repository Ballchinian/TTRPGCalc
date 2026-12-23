import { Button } from "react-bootstrap";

const DialogButtons = ({ cancel = "Cancel", onCancel, confirm, onConfirm, variant = "success", disabled, busy }) => (
    <>
        <Button variant="outline-secondary" onClick={onCancel} disabled={busy}>{cancel}</Button>
        <Button variant={variant} onClick={onConfirm} disabled={busy || disabled}>{confirm}</Button>
    </>
);

export default DialogButtons;
