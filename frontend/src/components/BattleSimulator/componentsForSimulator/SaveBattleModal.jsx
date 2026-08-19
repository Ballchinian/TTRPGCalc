import { useState, useEffect } from "react";
import { Modal, Button, Form, Spinner } from "react-bootstrap";
import { listSavedBattles, createSavedBattle, updateSavedBattle, MAX_SAVED_BATTLES, MAX_TAGS, parseTags } from "../../SavedBattles/savedBattlesApi";
import { serializeCurrentBattle, markBattleSaved } from "../../SavedBattles/battleSnapshot";
import { useBattleStore } from "../../../store/battleStore";

//Sentinel target meaning "create a new slot" rather than overwrite an existing battle id.
const NEW_SLOT = "__new__";
const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "");

/*
    Save dialog launched from the Recap. Saving lives here (in the simulator) rather than in Saved
    Battles, which is now management-only. One name field plus a "save to" picker handles every case:
    a new slot, or overwriting any existing one. The target defaults to the slot this battle was
    loaded from (loadedBattle), so resaving a loaded battle is one click; picking a slot prefills
    its name (editable) so an overwrite keeps the old name unless you rename it.
*/
function SaveBattleModal({ show, onHide, onSaved }) {
    const loadedBattle = useBattleStore(s => s.loadedBattle);
    const setLoadedBattle = useBattleStore(s => s.setLoadedBattle);

    const [battles, setBattles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [target, setTarget] = useState(NEW_SLOT); //NEW_SLOT or an existing battle _id
    const [name, setName] = useState("");
    //What the run was testing. Written here rather than only in Saved Battles because this is the
    //moment the answer is still in the user's head.
    const [notes, setNotes] = useState("");
    const [tagInput, setTagInput] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const full = battles.length >= MAX_SAVED_BATTLES;

    //Reload the slot list each time the dialog opens and pick a sensible default target: the loaded
    //slot if it still exists, else a new slot, else (when full) the first slot.
    useEffect(() => {
        if (!show) return;
        let cancelled = false;
        (async () => {
            setLoading(true); setError("");
            try {
                const list = await listSavedBattles();
                if (cancelled) return;
                setBattles(list);
                const loadedSlot = loadedBattle && list.find(b => b._id === loadedBattle.id);
                if (loadedSlot) {
                    fillFrom(loadedSlot);
                } else if (list.length >= MAX_SAVED_BATTLES) {
                    fillFrom(list[0]);
                } else {
                    setTarget(NEW_SLOT);
                    setName(loadedBattle?.name ?? "");
                    setNotes("");
                    setTagInput("");
                }
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [show, loadedBattle]);

    //Picking a target prefills from that slot so an overwrite keeps its name, notes and tags unless
    //they are edited; a new slot starts blank.
    const fillFrom = (slot) => {
        setTarget(slot._id);
        setName(slot.name);
        setNotes(slot.notes ?? "");
        setTagInput((slot.tags ?? []).join(", "));
    };

    const chooseTarget = (value) => {
        if (value !== NEW_SLOT) {
            const slot = battles.find(b => b._id === value);
            if (slot) { fillFrom(slot); return; }
        }
        setTarget(NEW_SLOT);
        setName("");
        setNotes("");
        setTagInput("");
    };

    const handleSave = async () => {
        setError("");
        if (!name.trim()) { setError("Give the battle a name first."); return; }
        setBusy(true);
        try {
            const data = serializeCurrentBattle();
            const meta = { notes, tags: parseTags(tagInput) };
            if (target === NEW_SLOT) {
                const created = await createSavedBattle(name.trim(), data, meta);
                setLoadedBattle({ id: created._id, name: created.name });
            } else {
                const updated = await updateSavedBattle(target, { name: name.trim(), data, ...meta });
                setLoadedBattle({ id: target, name: updated.name });
            }
            markBattleSaved();
            onSaved?.();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const saveLabel = target === NEW_SLOT
        ? "Save as new"
        : `Overwrite "${battles.find(b => b._id === target)?.name ?? ""}"`;

    return (
        <Modal show={show} onHide={onHide} centered>
            <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                <Modal.Title>Save Battle</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                {error && <div className="alert alert-danger py-2">{error}</div>}
                {loading ? (
                    <Spinner animation="border" size="sm" />
                ) : (
                    <>
                        <Form.Group className="mb-3">
                            <Form.Label className="small text-muted mb-1">Name</Form.Label>
                            <Form.Control
                                placeholder="Battle name (e.g. 'Goblin ambush - greatsword build')"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter") handleSave(); }}
                                autoFocus
                            />
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label className="small text-muted mb-1">What were you testing?</Form.Label>
                            <Form.Control
                                as="textarea"
                                rows={2}
                                maxLength={1000}
                                placeholder="e.g. same party, no Fear this time, to see what the debuff was worth"
                                value={notes}
                                onChange={e => setNotes(e.target.value)}
                            />
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label className="small text-muted mb-1">Tags</Form.Label>
                            <Form.Control
                                placeholder="comma separated, e.g. control, fear, level 5"
                                value={tagInput}
                                onChange={e => setTagInput(e.target.value)}
                            />
                            <Form.Text className="text-muted">Up to {MAX_TAGS}, for grouping runs of the same experiment.</Form.Text>
                        </Form.Group>

                        <Form.Label className="small text-muted mb-1">Save to</Form.Label>
                        {/* Scrolls because the slot cap is high enough that the full list would push the footer off-screen */}
                        <div className="d-flex flex-column gap-1 overflow-auto" style={{ maxHeight: "40vh" }}>
                            <Form.Check
                                type="radio"
                                id="save-target-new"
                                name="save-target"
                                checked={target === NEW_SLOT}
                                disabled={full}
                                onChange={() => chooseTarget(NEW_SLOT)}
                                label={
                                    <span>
                                        New slot{" "}
                                        <span className="text-muted small">
                                            ({battles.length}/{MAX_SAVED_BATTLES} used{full ? " - full, overwrite one below" : ""})
                                        </span>
                                    </span>
                                }
                            />
                            {battles.map(b => (
                                <Form.Check
                                    key={b._id}
                                    type="radio"
                                    id={`save-target-${b._id}`}
                                    name="save-target"
                                    checked={target === b._id}
                                    onChange={() => chooseTarget(b._id)}
                                    label={
                                        <span>
                                            {b.name}
                                            {loadedBattle?.id === b._id && <span className="badge bg-secondary ms-2">loaded</span>}
                                            <span className="text-muted small ms-2">{fmtDate(b.updatedAt || b.createdAt)}</span>
                                        </span>
                                    }
                                />
                            ))}
                        </div>
                    </>
                )}
            </Modal.Body>
            <Modal.Footer className="bg-dark border-secondary">
                <Button variant="secondary" onClick={onHide} disabled={busy}>Cancel</Button>
                <Button variant="success" onClick={handleSave} disabled={busy || loading}>
                    {busy ? "Saving..." : saveLabel}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

export default SaveBattleModal;
