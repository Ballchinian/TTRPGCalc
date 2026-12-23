import { Button, Form } from "react-bootstrap";
import BattlePreview from "./BattlePreview";
import { battleToJSON, downloadFile, safeFilename } from "./exportComparison";
import { shareLinkFor } from "./savedBattlesApi";

const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "");

function ExpandedRow({ battle, preview, busy, copied, onShare, onUnshare, onCopyLink }) {
    //The battle fetched for its preview, so exporting it does not fetch the same blob again
    const download = () => downloadFile(`${safeFilename(battle.name)}.json`, "application/json", battleToJSON(preview.battle));
    return (
        <tr>
            <td colSpan={4} className="bg-black bg-opacity-25">
                <BattlePreview state={preview} />
                <div className="mt-3 d-flex flex-wrap gap-2 align-items-center">
                    <Button
                        size="sm"
                        variant="outline-secondary"
                        disabled={!preview?.battle}
                        onClick={download}
                    >
                        Download JSON
                    </Button>
                    {battle.shareToken ? (
                        <>
                            <Button size="sm" variant="outline-secondary" disabled={busy} onClick={onCopyLink}>
                                {copied ? "Copied" : "Copy share link"}
                            </Button>
                            <Button size="sm" variant="outline-danger" disabled={busy} onClick={onUnshare}>
                                Stop sharing
                            </Button>
                            <code className="small text-muted text-break">{shareLinkFor(battle.shareToken)}</code>
                        </>
                    ) : (
                        <Button size="sm" variant="outline-secondary" disabled={busy} onClick={onShare}>
                            Create share link
                        </Button>
                    )}
                </div>
                {battle.shareToken && (
                    <div className="text-muted small mt-2">
                        Anyone with this link can read this battle without an account. Stop sharing to
                        revoke it.
                    </div>
                )}
            </td>
        </tr>
    );
}

function SavedBattleRow({
    battle, busy, slotsFull, selected, expanded, preview, copied,
    onToggleSelected, onToggleExpanded, onLoad, onDuplicate, onEdit, onDelete, onShare, onUnshare, onCopyLink,
}) {
    return (
        <>
            <tr>
                <td>
                    <Form.Check
                        type="checkbox"
                        id={`cmp-${battle._id}`}
                        aria-label={`Include ${battle.name} in the comparison`}
                        checked={selected}
                        onChange={onToggleSelected}
                    />
                </td>
                <td>
                    <div>
                        <Button
                            size="sm"
                            variant="link"
                            className="p-0 me-2 text-decoration-none"
                            aria-expanded={expanded}
                            aria-label={`Preview ${battle.name}`}
                            onClick={onToggleExpanded}
                        >
                            {expanded ? "-" : "+"}
                        </Button>
                        {battle.name}
                    </div>
                    {battle.notes && <div className="text-muted small">{battle.notes}</div>}
                    {(battle.tags ?? []).length > 0 && (
                        <div className="mt-1 d-flex flex-wrap gap-1">
                            {battle.tags.map(t => <span key={t} className="badge bg-secondary">{t}</span>)}
                        </div>
                    )}
                </td>
                <td className="text-muted small">{fmtDate(battle.updatedAt || battle.createdAt)}</td>
                <td className="text-end text-nowrap">
                    <Button size="sm" variant="outline-success" className="me-2" disabled={busy} onClick={onLoad}>Load</Button>
                    <Button size="sm" variant="outline-secondary" className="me-2" disabled={busy || slotsFull} onClick={onDuplicate}>Duplicate</Button>
                    <Button size="sm" variant="outline-secondary" className="me-2" disabled={busy} onClick={onEdit}>Edit</Button>
                    <Button size="sm" variant="outline-danger" disabled={busy} onClick={onDelete}>Delete</Button>
                </td>
            </tr>
            {expanded && (
                <ExpandedRow
                    battle={battle}
                    preview={preview}
                    busy={busy}
                    copied={copied}
                    onShare={onShare}
                    onUnshare={onUnshare}
                    onCopyLink={onCopyLink}
                />
            )}
        </>
    );
}

export default SavedBattleRow;
