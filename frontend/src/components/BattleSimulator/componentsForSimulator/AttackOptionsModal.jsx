import { useState } from "react";
import { Modal, Button, Form } from "react-bootstrap";

/*
    Every confirm-time attack choice in one non-assuming modal, so options that line up at once do
    not stack up as separate popups: the versatile damage type, a class strike rider like Precise
    Strike, the grip, the range increment, and the movement jousting buys its die with. The last
    three are the questions a board would answer, which is why they are asked rather than assumed.

    Each section only renders when it applies. The rider only reaches here when at least two of its
    options are available to the actor (see getEligibleStrikeRider), so every option shown is real.
*/

//Suffixes for the range increment labels; nothing past the sixth is a legal shot
const ORDINALS = { 1: "st", 2: "nd", 3: "rd" };

function AttackOptionsModal({ versatile, rider, jousting, grip, range, onConfirm, onCancel }) {
    const options = rider?.options ?? [];
    //An option spent this turn (one flourish action per turn) is shown with its reason, never preselected
    const pickable = options.filter(o => !o.spentReason);
    const defaultOption = pickable.find(o => o.default) ?? pickable[0];

    const [damageType, setDamageType] = useState(versatile?.default ?? null);
    const [riderOptionId, setRiderOptionId] = useState(defaultOption?.id ?? null);
    //Off by default: the app models no movement, so the extra die is never assumed
    const [moved, setMoved] = useState(false);
    //Seeded from the weapon for anything built before the grip was asked for per Strike
    const [gripChoice, setGripChoice] = useState(grip?.default ?? "one");
    //Inside the first increment, which is the only one that costs nothing
    const [increment, setIncrement] = useState(1);
    if (!versatile && !rider && !jousting && !grip && !range) return null;

    const confirm = () => onConfirm({
        damageType: versatile ? damageType : null,
        riderOption: pickable.find(o => o.id === riderOptionId) ?? null,
        moved: jousting ? moved : false,
        grip: grip ? gripChoice : null,
        rangeIncrement: range ? increment : null,
    });

    return (
        <Modal show onHide={onCancel} centered>
            <Modal.Header closeButton className="bg-dark text-white border-secondary">
                <Modal.Title>Attack Options</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                {versatile && (
                    <Form.Group className="mb-3">
                        <Form.Label className="small text-muted">Damage type (versatile)</Form.Label>
                        <div className="d-flex gap-2 flex-wrap">
                            {versatile.damageTypes.map(dt => (
                                <Button key={dt} size="sm" variant={damageType === dt ? "warning" : "outline-light"} onClick={() => setDamageType(dt)}>
                                    {dt}
                                </Button>
                            ))}
                        </div>
                    </Form.Group>
                )}
                {grip && (
                    <Form.Group className="mb-3">
                        <Form.Label className="small text-muted">Grip</Form.Label>
                        <div className="d-flex gap-2 flex-wrap">
                            {grip.options.map(o => (
                                <Button
                                    key={o.id}
                                    size="sm"
                                    variant={gripChoice === o.id ? "warning" : "outline-light"}
                                    onClick={() => setGripChoice(o.id)}
                                >
                                    {o.label}
                                    {o.note && <span className="d-block small fst-italic">{o.note}</span>}
                                </Button>
                            ))}
                        </div>
                    </Form.Group>
                )}
                {range && (
                    <Form.Group className="mb-3">
                        <Form.Label className="small text-muted">Range increment</Form.Label>
                        <Form.Select value={increment} onChange={e => setIncrement(Number(e.target.value))}>
                            {range.increments.map(n => (
                                <option key={n} value={n}>
                                    {n === 1 ? "1st (no penalty)" : `${n}${ORDINALS[n] ?? "th"} (-${2 * (n - 1)} to hit)`}
                                </option>
                            ))}
                        </Form.Select>
                    </Form.Group>
                )}
                {jousting && (
                    <Form.Group className="mb-3">
                        <Form.Label className="small text-muted">Movement (jousting)</Form.Label>
                        <Form.Check
                            type="checkbox"
                            id="jousting-moved"
                            checked={moved}
                            onChange={e => setMoved(e.target.checked)}
                            label={`Moved at least 10 feet first (+1${jousting.die} damage)`}
                        />
                    </Form.Group>
                )}
                {rider && (
                    <Form.Group className="mb-1">
                        <Form.Label className="small text-muted">Precise Strike</Form.Label>
                        <div className="d-flex flex-column gap-2">
                            {options.map(opt => (
                                <Button
                                    key={opt.id}
                                    size="sm"
                                    disabled={!!opt.spentReason}
                                    variant={riderOptionId === opt.id ? "warning" : "outline-light"}
                                    onClick={() => setRiderOptionId(opt.id)}
                                >
                                    {opt.label}{opt.default && !opt.spentReason ? " (default)" : ""}
                                    {opt.spentReason && <span className="d-block small fst-italic">{opt.spentReason}</span>}
                                </Button>
                            ))}
                        </div>
                    </Form.Group>
                )}
            </Modal.Body>
            <Modal.Footer className="bg-dark border-secondary">
                <Button variant="outline-light" onClick={onCancel}>Cancel</Button>
                <Button variant="warning" onClick={confirm}>Confirm Attack</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default AttackOptionsModal;
