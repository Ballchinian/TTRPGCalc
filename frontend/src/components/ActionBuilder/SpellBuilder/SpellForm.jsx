import { useState } from "react";
import { Form, Row, Col, OverlayTrigger, Tooltip, Button, Modal, ButtonGroup } from "react-bootstrap";
import SpellActionTypeController from "./SpellActionTypeController";
import SpellTraitController from "./SpellTraitController";
import AddDamage from "./AddDamage";
import { SPELL_TRADITIONS } from "../../../data/spellTraditions";
import { SPELL_RANKS, rankLabel, isCantrip } from "../../../data/spellRanks";

//Static tier lists defined at module level to avoid recreating them on every render
const AC_TIERS = [
    { identity: "criticalSuccess", label: "Crit Success" },
    { identity: "success", label: "Success" },
    { identity: "failure", label: "Failure" },
    { identity: "criticalFailure", label: "Crit Failure" },
];

//Save rolls use target's POV: criticalFailure = failed badly (max damage), criticalSuccess = resisted (no damage)
const SAVE_TIERS = [
    { identity: "criticalFailure", label: "Crit Failure" },
    { identity: "failure", label: "Failure" },
    { identity: "success", label: "Success" },
    { identity: "criticalSuccess", label: "Crit Success" },
];

function SpellForm({ spellData, setSpellData, traitDefs, handleSpellChange, handleTraditionToggle, handleSaveTypeChange, handleActionClick, handleRankChange, handleHeighteningChange, setEffectsByTier, errors }) {
    const { basicSave, check, targetType, outcomes, actionCost, tradition, rank, heightening } = spellData;
    //Derive which pips are active from actionCost; no need for a separate constant since it's 3 elements
    const actionCostArray = [0, 1, 2].map(i => i < actionCost);
    const [open, setOpen] = useState(false);

    function handleBasicDamageConfirm(damageData) {
        //Target's POV: crit failure = target failed badly = double, crit success = target resisted = no damage
        setEffectsByTier({
            criticalFailure: [{ ...damageData, multiplier: 2 }],
            failure: [{ ...damageData, multiplier: 1 }],
            success: [{ ...damageData, multiplier: 0.5 }],
            criticalSuccess: [],
        });
        setOpen(false);
    }

    return (
        <div>
            {/* Basic Save Toggle, hidden for automatic spells */}
            {check.targetStat !== "none" && <Form.Group as={Row} className="mb-4">
                <Col>
                    <Form.Label style={{ textAlign: "center", width: "100%" }}>
                        <OverlayTrigger
                            placement="top"
                            overlay={
                                <Tooltip>
                                    Marks this spell as a basic save. Use "Set Basic Damage" to auto-fill standard PF2e scaling: Crit Failure *2, Failure *1, Success *0.5, Crit Success *0.
                                </Tooltip>
                            }
                        >
                            <span>Basic Spell ?</span>
                        </OverlayTrigger>
                    </Form.Label>
                    <Form.Check
                        style={{ textAlign: "start", marginLeft: "5px" }}
                        type="switch"
                        id="basicSave"
                        name="basicSave"
                        checked={basicSave}
                        onChange={handleSpellChange}
                    />
                </Col>

                {basicSave && (
                    <Col>
                        <Form.Label style={{ textAlign: "center", width: "100%" }}>Basic Damage</Form.Label>
                        <Button
                            style={{ width: "100%", padding: "4px 8px", fontSize: "0.85rem" }}
                            variant="primary"
                            onClick={() => setOpen(true)}
                        >
                            Set Basic Damage
                        </Button>
                        <Modal show={open} onHide={() => setOpen(false)}>
                            <Modal.Body>
                                <AddDamage
                                    onConfirm={handleBasicDamageConfirm}
                                    onCancel={() => setOpen(false)}
                                />
                            </Modal.Body>
                        </Modal>
                    </Col>
                )}
            </Form.Group>}

            {/* Action Point Cost */}
            <Form.Group>
                <Form.Label style={{ textAlign: "center", width: "100%" }}>Action Point Cost</Form.Label>
                <div className="d-flex justify-content-center mb-4">
                    {actionCostArray.map((active, i) => (
                        <div
                            key={i}
                            onClick={() => handleActionClick(i)}
                            style={{
                                width: "20px",
                                height: "20px",
                                margin: "5px",
                                backgroundColor: active ? "limegreen" : "gray",
                                cursor: "pointer",
                            }}
                        />
                    ))}
                </div>
            </Form.Group>

            {/* Save Type and Targeting */}
            <Form.Group as={Row} className="mb-4">
                <Col md={6}>
                    <Form.Label>Save Type</Form.Label>
                    <Form.Control
                        as="select"
                        name="targetStat"
                        value={check.targetStat}
                        onChange={handleSaveTypeChange}
                    >
                        {["none", "ac", "will", "reflex", "fortitude"].map(type => (
                            <option key={type} value={type}>
                                {type.charAt(0).toUpperCase() + type.slice(1)}
                            </option>
                        ))}
                    </Form.Control>
                </Col>
                <Col md={6}>
                    <Form.Label>Target</Form.Label>
                    <Form.Control
                        as="select"
                        name="targetType"
                        value={targetType}
                        onChange={handleSpellChange}
                    >
                        {["self", "single", "aoe"].map(type => (
                            <option key={type} value={type}>
                                {type.charAt(0).toUpperCase() + type.slice(1)}
                            </option>
                        ))}
                    </Form.Control>
                </Col>
            </Form.Group>

            {/* Tradition */}
            <Form.Group className="mb-4">
                <Form.Label>Tradition</Form.Label>
                <div>
                    <ButtonGroup>
                        {SPELL_TRADITIONS.map(t => (
                            <Button
                                key={t}
                                size="sm"
                                variant={tradition.includes(t) ? "primary" : "outline-secondary"}
                                onClick={() => handleTraditionToggle(t)}
                            >
                                {t.charAt(0).toUpperCase() + t.slice(1)}
                            </Button>
                        ))}
                    </ButtonGroup>
                </div>
            </Form.Group>

            {/* Rank and heightening: what the spell costs and what a higher slot buys */}
            <Form.Group as={Row} className="mb-4">
                <Col md={4}>
                    <Form.Label>
                        <OverlayTrigger
                            placement="top"
                            overlay={<Tooltip>The rank the spell is written at. A cantrip is always cast at half the caster's level rounded up, so it is never chosen at cast time.</Tooltip>}
                        >
                            <span>Rank ?</span>
                        </OverlayTrigger>
                    </Form.Label>
                    <Form.Control as="select" name="rank" value={rank} onChange={handleRankChange}>
                        {SPELL_RANKS.map(r => <option key={r} value={r}>{rankLabel(r)}</option>)}
                    </Form.Control>
                </Col>
                <Col md={8}>
                    <Form.Label>
                        <OverlayTrigger
                            placement="top"
                            overlay={<Tooltip>What one step up the ranks adds, e.g. "Heightened (+1) the damage increases by 2d6". The dice and the flat amount are added to the spell's first damage effect, or its first healing effect when it deals no damage.</Tooltip>}
                        >
                            <span>Heightening ?</span>
                        </OverlayTrigger>
                    </Form.Label>
                    <Row>
                        <Col xs={4}>
                            <Form.Control
                                as="select" value={heightening?.interval ?? 1}
                                onChange={e => handleHeighteningChange("interval", Number(e.target.value))}
                            >
                                <option value={1}>Every rank</option>
                                <option value={2}>Every 2 ranks</option>
                            </Form.Control>
                        </Col>
                        <Col xs={4}>
                            <Form.Control
                                type="text" placeholder="e.g. 2d6"
                                value={heightening?.dice ?? ""}
                                onChange={e => handleHeighteningChange("dice", e.target.value)}
                            />
                        </Col>
                        <Col xs={4}>
                            <Form.Control
                                type="number" min={0} placeholder="flat"
                                value={heightening?.flat ?? ""}
                                onChange={e => handleHeighteningChange("flat", e.target.value)}
                            />
                        </Col>
                    </Row>
                    {isCantrip(Number(rank)) && (
                        <div className="text-muted mt-1" style={{ fontSize: "0.8em" }}>
                            A cantrip's rank rises with the caster's level, so this is applied at cast time without anyone picking it.
                        </div>
                    )}
                    {errors.heightening && <div className="text-danger">{errors.heightening}</div>}
                </Col>
            </Form.Group>

            {/* Traits - lets a spell carry any PF2e trait so condition gates (manipulate/concentrate/...) fire on it */}
            <Form.Group className="mb-4">
                <Form.Label>Traits</Form.Label>
                <ul style={{ listStyle: "none", paddingLeft: 0, margin: 0 }}>
                    <SpellTraitController spellData={spellData} setSpellData={setSpellData} traitDefs={traitDefs} />
                </ul>
            </Form.Group>

            {/* Effects: single guaranteed section for automatic spells, full tier list otherwise */}
            <Form.Group as={Row}>
                <Col>
                    {check.targetStat === "none" ? (
                        <>
                            <Form.Label style={{ textAlign: "center", width: "100%", margin: "0" }}>Guaranteed Effects</Form.Label>
                            <ol style={{ paddingLeft: "1rem" }}>
                                <SpellActionTypeController
                                    identity="success"
                                    label="Effects"
                                    effectsByTier={outcomes}
                                    setEffectsByTier={setEffectsByTier}
                                />
                            </ol>
                        </>
                    ) : (
                        <>
                            <Form.Label style={{ textAlign: "center", width: "100%", margin: "0" }}>Effects by Save Result</Form.Label>
                            <div className="text-muted text-center mb-2" style={{ fontSize: "0.8em" }}>
                                {check.targetStat === "ac"
                                    ? "Crit Success = critical hit, Success = hit, Failure/Crit Failure = miss."
                                    : "Target's save result. Crit Failure = failed badly (max damage). Crit Success = resisted fully (no damage)."
                                }
                            </div>
                            <ol style={{ paddingLeft: "1rem" }}>
                                {(check.targetStat === "ac" ? AC_TIERS : SAVE_TIERS).map(({ identity, label }) => (
                                    <SpellActionTypeController
                                        key={identity}
                                        identity={identity}
                                        label={label}
                                        effectsByTier={outcomes}
                                        setEffectsByTier={setEffectsByTier}
                                    />
                                ))}
                            </ol>
                        </>
                    )}
                    {errors.effects && <div className="text-danger">{errors.effects}</div>}
                </Col>
            </Form.Group>
        </div>
    );
}

export default SpellForm;
