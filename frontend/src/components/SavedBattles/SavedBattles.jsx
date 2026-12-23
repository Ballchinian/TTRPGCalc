import { useState } from "react";
import { Card, Spinner, Table } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { hasUnsavedChanges, restoreBattle } from "./battleSnapshot";
import ComparePanel from "./ComparePanel";
import NoSavedBattles from "./NoSavedBattles";
import { SIMULATOR_PATH } from "./paths";
import { DeleteBattleDialog, EditBattleDialog, LoadBattleDialog } from "./SavedBattleDialogs";
import SavedBattleRow from "./SavedBattleRow";
import { MAX_SAVED_BATTLES, getSavedBattle, parseTags, shareLinkFor } from "./savedBattlesApi";
import { useBattleComparison } from "./useBattleComparison";
import { useBattlePreviews } from "./useBattlePreviews";
import { useSavedBattles } from "./useSavedBattles";

function SavedBattles() {
    const navigate = useNavigate();
    const saved = useSavedBattles();
    const { battles, busy, setError } = saved;
    const { previews, expanded, toggleExpanded } = useBattlePreviews();
    const comparison = useBattleComparison({ setError });
    const [selectedIds, setSelectedIds] = useState([]);
    const [pendingLoad, setPendingLoad] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [editing, setEditing] = useState(null);
    const [editFields, setEditFields] = useState({ name: "", notes: "", tags: "" });
    const [copiedId, setCopiedId] = useState("");

    const toggleSelected = (id) => setSelectedIds(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));

    const load = async (id) => {
        setPendingLoad(null);
        const loaded = await saved.run(async () => {
            const battle = await getSavedBattle(id);
            restoreBattle(battle.data, { id: battle._id, name: battle.name });
        });
        if (loaded) navigate(SIMULATOR_PATH);
    };

    const requestLoad = (battle) => {
        if (hasUnsavedChanges()) setPendingLoad(battle);
        else load(battle._id);
    };

    const confirmDelete = async () => {
        const id = pendingDelete._id;
        setPendingDelete(null);
        if (!await saved.remove(id)) return;
        setSelectedIds(ids => ids.filter(x => x !== id));
        comparison.clear();
    };

    const openEditor = (battle) => {
        setEditing(battle);
        setEditFields({ name: battle.name, notes: battle.notes ?? "", tags: (battle.tags ?? []).join(", ") });
    };

    const saveEdits = async () => {
        const name = editFields.name.trim();
        if (!name) { setError("A battle needs a name."); return; }
        const fields = { name, notes: editFields.notes, tags: parseTags(editFields.tags) };
        if (await saved.edit(editing._id, fields)) setEditing(null);
    };

    const copyLink = async (id, token) => {
        try {
            await navigator.clipboard.writeText(shareLinkFor(token));
            setCopiedId(id);
        } catch {
            //Clipboard access can be refused; the link is on screen to copy by hand either way
            setError("Could not copy automatically - the link is shown above.");
        }
    };

    return (
        <div className="container py-4" style={{ maxWidth: "1100px" }}>
            <h2 className="mb-3">Saved Battles</h2>

            {saved.error && <div className="alert alert-danger py-2">{saved.error}</div>}

            <p className="text-muted">Save battles from the simulator's Recap. Here you can load, compare, and delete them.</p>

            <Card className="mb-4">
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">Your battles</h5>
                        <span className="text-muted small">{battles.length}/{MAX_SAVED_BATTLES} slots used</span>
                    </div>
                    {saved.loading && <Spinner animation="border" size="sm" />}
                    {!saved.loading && battles.length === 0 && <NoSavedBattles />}
                    {!saved.loading && battles.length > 0 && (
                        <Table hover responsive variant="dark" className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th style={{ width: "1%" }}>Compare</th>
                                    <th>Name</th>
                                    <th>Saved</th>
                                    <th className="text-end">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {battles.map(b => (
                                    <SavedBattleRow
                                        key={b._id}
                                        battle={b}
                                        busy={busy}
                                        slotsFull={battles.length >= MAX_SAVED_BATTLES}
                                        selected={selectedIds.includes(b._id)}
                                        expanded={expanded.includes(b._id)}
                                        preview={previews[b._id]}
                                        copied={copiedId === b._id}
                                        onToggleSelected={() => toggleSelected(b._id)}
                                        onToggleExpanded={() => toggleExpanded(b._id)}
                                        onLoad={() => requestLoad(b)}
                                        onDuplicate={() => saved.duplicate(b)}
                                        onEdit={() => openEditor(b)}
                                        onDelete={() => setPendingDelete(b)}
                                        onShare={() => saved.share(b._id)}
                                        onUnshare={() => saved.unshare(b._id)}
                                        onCopyLink={() => copyLink(b._id, b.shareToken)}
                                    />
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>

            <ComparePanel selectedIds={selectedIds} comparison={comparison} />

            <LoadBattleDialog battle={pendingLoad} busy={busy} onCancel={() => setPendingLoad(null)} onConfirm={() => load(pendingLoad._id)} />
            <EditBattleDialog
                battle={editing}
                fields={editFields}
                setFields={setEditFields}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={saveEdits}
            />
            <DeleteBattleDialog battle={pendingDelete} busy={busy} onCancel={() => setPendingDelete(null)} onConfirm={confirmDelete} />
        </div>
    );
}

export default SavedBattles;
