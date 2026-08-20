import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { Spinner, Button } from "react-bootstrap";
import { getSharedBattle } from "./savedBattlesApi";
import BattleReadout from "./BattleReadout";
import AccountNotice from "../utility/AccountNotice";
import { battleToJSON, downloadFile, safeFilename } from "./exportComparison";

/*
    The read-only view a share link opens. Public: no account, no session, nothing to load into a
    simulator. It exists so a result can be discussed with someone who does not use the app, which is
    otherwise a screenshot.

    Nothing here writes: there is no Load, because loading needs somewhere to load into.
*/
function SharedBattle() {
    const { token } = useParams();
    const [battle, setBattle] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const found = await getSharedBattle(token);
                if (!cancelled) setBattle(found);
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [token]);

    if (loading) return <div className="container py-5"><Spinner animation="border" /></div>;

    if (error) {
        return (
            <div className="container py-5" style={{ maxWidth: "700px" }}>
                <h2>Shared battle</h2>
                <div className="alert alert-warning">{error}</div>
                <Link to="/">Go to the app</Link>
            </div>
        );
    }

    return (
        <div className="container py-4" style={{ maxWidth: "900px" }}>
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                <div>
                    <h2 className="mb-1">{battle.name}</h2>
                    <div className="text-muted small">Shared battle, read only</div>
                </div>
                <Button
                    variant="outline-secondary"
                    size="sm"
                    onClick={() => downloadFile(`${safeFilename(battle.name)}.json`, "application/json", battleToJSON(battle))}
                >
                    Download JSON
                </Button>
            </div>

            {battle.notes && <p className="lead">{battle.notes}</p>}
            {(battle.tags ?? []).length > 0 && (
                <div className="mb-3 d-flex flex-wrap gap-1">
                    {battle.tags.map(t => <span key={t} className="badge bg-secondary">{t}</span>)}
                </div>
            )}

            <BattleReadout data={battle.data} />

            {/* Whoever opened this link has no account by default, so the boundary is stated here
                rather than left for them to find at the moment they try to keep something. */}
            <AccountNotice variant="quiet" heading="Built with the TTRPG battle simulator" />
        </div>
    );
}

export default SharedBattle;
