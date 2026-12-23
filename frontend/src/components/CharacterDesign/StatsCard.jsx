import { Card, CardBody, Form, OverlayTrigger, Tooltip } from "react-bootstrap";
import { ABILITIES, ABILITY_LABELS, PROFICIENCY_RANKS } from "../../utils/proficiency";
import StatField from "./StatField";

function StatsCard({ characterStats, builder, onStatChange, renderDerivedStat, errors }) {
    const { proficiencies, setRank, dcAbility, setDcAbility } = builder;
    return (
        <Card style={{ width: "250px" }}>
            <CardBody>
                <h3 className="text-center">Stats</h3>
                <div className="derived-stat">
                    <OverlayTrigger placement="top" overlay={<Tooltip>Your proficiency with the weapons you fight with. One rank covers them all: the sheet keeps a single melee and ranged bonus, so there is nowhere for a simple/martial/advanced split to land.</Tooltip>}>
                        <p className="derived-stat-label" style={{ cursor: "help" }}>
                            <span style={{ borderBottom: "1px dotted currentColor" }}>Weapon proficiency</span>
                        </p>
                    </OverlayTrigger>
                    <Form.Select size="sm" value={proficiencies.attack} onChange={e => setRank("attack", e.target.value)}>
                        {PROFICIENCY_RANKS.map(r => (<option key={r.id} value={r.id}>{r.label}</option>))}
                    </Form.Select>
                </div>
                {renderDerivedStat("strHit", { rankKey: null })}
                {renderDerivedStat("dexHit", { rankKey: null })}
                {renderDerivedStat("intHit", { rankKey: null })}
                <div className="derived-stat">
                    <p className="derived-stat-label">DC ability</p>
                    <Form.Select size="sm" value={dcAbility} onChange={e => setDcAbility(e.target.value)}>
                        {ABILITIES.map(a => (<option key={a} value={a}>{ABILITY_LABELS[a]}</option>))}
                    </Form.Select>
                </div>
                {renderDerivedStat("dc")}
                <StatField stat="speed" value={characterStats.speed} onChange={onStatChange} error={errors.speed} />
            </CardBody>
        </Card>
    );
}

export default StatsCard;
