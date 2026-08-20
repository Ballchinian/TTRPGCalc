import { Card, CardBody, Form, OverlayTrigger, Tooltip } from "react-bootstrap";
import { MAX_RANK } from "../../utils/resources";
import { rankLabel } from "../../data/spellRanks";

/*
    What a caster can spend in a fight. Left empty for everyone else: an empty pool is what turns the
    tracking off, so a fighter is never stopped from doing anything by a slot they do not have.
*/
const rowStyle = { display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" };
const rankLabelStyle = { width: "48px", fontSize: "13px", color: "var(--app-text)" };
const listStyle = { maxHeight: "220px", overflowY: "auto", paddingRight: "4px" };

const RANKS = Array.from({ length: MAX_RANK }, (_, i) => i + 1);

export function SpellResources({ resources, setResources }) {
    const focusPoints = resources?.focusPoints ?? 0;
    const slotsByRank = Object.fromEntries((resources?.spellSlots ?? []).map(s => [s.rank, s.slots]));

    const setSlots = (rank, value) => {
        const count = Math.max(0, Math.min(20, Number(value) || 0));
        const kept = (resources?.spellSlots ?? []).filter(s => s.rank !== rank);
        //A rank with nothing in it is dropped rather than stored as zero, so the pool lists only what exists
        const next = count > 0 ? [...kept, { rank, slots: count }] : kept;
        setResources({ ...resources, spellSlots: next.sort((a, b) => a.rank - b.rank) });
    };

    return (
        <Card style={{ width: "220px" }}>
            <CardBody>
                <h3 className="text-center">Spellcasting</h3>
                <Form.Group className="mb-3">
                    <Form.Label>
                        <OverlayTrigger
                            placement="top"
                            overlay={<Tooltip>Focus points pay for focus spells. Leave at 0 for anyone who has none: an empty pool is never checked.</Tooltip>}
                        >
                            <span style={{ cursor: "help" }}>Focus points ?</span>
                        </OverlayTrigger>
                    </Form.Label>
                    <Form.Control
                        type="number" min={0} max={3} value={focusPoints}
                        onChange={e => setResources({ ...resources, focusPoints: Math.max(0, Math.min(3, Number(e.target.value) || 0)) })}
                    />
                </Form.Group>

                <Form.Label>
                    <OverlayTrigger
                        placement="top"
                        overlay={<Tooltip>Slots per rank, per day. A rank left at 0 is not tracked at all, so casting from it is never blocked.</Tooltip>}
                    >
                        <span style={{ cursor: "help" }}>Spell slots ?</span>
                    </OverlayTrigger>
                </Form.Label>
                <div style={listStyle}>
                    {RANKS.map(rank => (
                        <div key={rank} style={rowStyle}>
                            <span style={rankLabelStyle}>{rankLabel(rank)}</span>
                            <Form.Control
                                type="number" size="sm" min={0} max={20}
                                value={slotsByRank[rank] ?? 0}
                                onChange={e => setSlots(rank, e.target.value)}
                            />
                        </div>
                    ))}
                </div>
            </CardBody>
        </Card>
    );
}

export default SpellResources;
