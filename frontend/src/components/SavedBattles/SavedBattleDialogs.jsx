import { Button, Form, Modal } from "react-bootstrap";
import { MAX_TAGS } from "./savedBattlesApi";

export function LoadBattleDialog({ battle, busy, onCancel, onConfirm }) {
    return (
        <Modal show={!!battle} onHide={onCancel} centered>
            <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                <Modal.Title>Load over unsaved work?</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                <p>
                    The battle in progress has changes that are not in any saved slot. Loading{" "}
                    <strong>{battle?.name}</strong> replaces it, and there is no undo.
                </p>
                <p className="text-muted small mb-0">
                    To keep it, cancel and save it from the simulator's Recap first. Duplicating a battle
                    here is the safe way to branch a run without touching what is loaded.
                </p>
            </Modal.Body>
            <Modal.Footer className="bg-dark border-secondary">
                <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
                <Button variant="danger" onClick={onConfirm} disabled={busy}>Discard and load</Button>
            </Modal.Footer>
        </Modal>
    );
}

export function EditBattleDialog({ battle, fields, setFields, busy, onCancel, onSave }) {
    return (
        <Modal show={!!battle} onHide={onCancel} centered>
            <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                <Modal.Title>Edit battle</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                <Form.Group className="mb-3">
                    <Form.Label className="small text-muted mb-1">Name</Form.Label>
                    <Form.Control
                        value={fields.name}
                        onChange={e => setFields(f => ({ ...f, name: e.target.value }))}
                        autoFocus
                    />
                </Form.Group>
                <Form.Group className="mb-3">
                    <Form.Label className="small text-muted mb-1">What were you testing?</Form.Label>
                    <Form.Control
                        as="textarea"
                        rows={3}
                        maxLength={1000}
                        placeholder="e.g. same party, no Fear this time, to see what the debuff was worth"
                        value={fields.notes}
                        onChange={e => setFields(f => ({ ...f, notes: e.target.value }))}
                    />
                </Form.Group>
                <Form.Group>
                    <Form.Label className="small text-muted mb-1">Tags</Form.Label>
                    <Form.Control
                        placeholder="comma separated, e.g. control, fear, level 5"
                        value={fields.tags}
                        onChange={e => setFields(f => ({ ...f, tags: e.target.value }))}
                    />
                    <Form.Text className="text-muted">Up to {MAX_TAGS}. The recorded fight is not touched.</Form.Text>
                </Form.Group>
            </Modal.Body>
            <Modal.Footer className="bg-dark border-secondary">
                <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
                <Button variant="success" onClick={onSave} disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
            </Modal.Footer>
        </Modal>
    );
}

export function DeleteBattleDialog({ battle, busy, onCancel, onConfirm }) {
    return (
        <Modal show={!!battle} onHide={onCancel} centered>
            <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                <Modal.Title>Delete battle</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                Delete <strong>{battle?.name}</strong>? The recap and both parties go with it,
                and there is no undo.
            </Modal.Body>
            <Modal.Footer className="bg-dark border-secondary">
                <Button variant="secondary" onClick={onCancel} disabled={busy}>Keep it</Button>
                <Button variant="danger" onClick={onConfirm} disabled={busy}>
                    {busy ? "Deleting..." : "Delete"}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
