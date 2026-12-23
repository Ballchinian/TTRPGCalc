import type { ReactNode } from "react";
import { Button } from "react-bootstrap";

interface DialogFormProps {
    onConfirm: () => void;
    onCancel: () => void;
    disabled?: boolean;
    children: ReactNode;
}

const DialogForm = ({ onConfirm, onCancel, disabled, children }: DialogFormProps) => (
    <div style={{ border: "1px solid #ccc", padding: "8px", marginTop: "4px" }}>
        {children}
        <div className="d-flex justify-content-around mt-3">
            <Button variant="success" onClick={onConfirm} disabled={disabled}>Confirm</Button>
            <Button variant="outline-secondary" onClick={onCancel}>Cancel</Button>
        </div>
    </div>
);

export default DialogForm;
