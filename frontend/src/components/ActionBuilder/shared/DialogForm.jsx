import { Button } from "react-bootstrap";

const DialogForm = ({ onConfirm, onCancel, disabled, children }) => (
    <div style={{ border: "1px solid #ccc", padding: "8px", marginTop: "4px" }}>
        {children}
        <div className="d-flex justify-content-around mt-3">
            <Button variant="success" onClick={onConfirm} disabled={disabled}>Confirm</Button>
            <Button variant="outline-secondary" onClick={onCancel}>Cancel</Button>
        </div>
    </div>
);

export default DialogForm;
