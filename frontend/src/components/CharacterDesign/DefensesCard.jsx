import { Card, CardBody, Form } from "react-bootstrap";
import { NO_DEX_CAP } from "../../utils/proficiency";
import StatField from "./StatField";

function DefensesCard({ characterStats, builder, onStatChange, renderDerivedStat, errors }) {
    const { armour, setArmour } = builder;
    return (
        <Card style={{ width: "250px" }}>
            <CardBody>
                <h3 className="text-center">Defenses</h3>
                {renderDerivedStat("ac")}
                <div className="d-flex gap-2 mb-2">
                    <div style={{ flex: 1 }}>
                        <p className="derived-stat-label">Armour bonus</p>
                        <Form.Control
                            type="number"
                            size="sm"
                            value={armour.bonus}
                            onChange={e => setArmour(prev => ({ ...prev, bonus: e.target.value === "" ? 0 : Number(e.target.value) }))}
                        />
                    </div>
                    <div style={{ flex: 1 }}>
                        <p className="derived-stat-label">Dex cap</p>
                        <Form.Select
                            size="sm"
                            value={armour.dexCap}
                            onChange={e => setArmour(prev => ({ ...prev, dexCap: Number(e.target.value) }))}
                        >
                            <option value={NO_DEX_CAP}>None</option>
                            {[0, 1, 2, 3, 4, 5].map(cap => (<option key={cap} value={cap}>+{cap}</option>))}
                        </Form.Select>
                    </div>
                </div>
                <StatField stat="health" value={characterStats.health} onChange={onStatChange} error={errors.health} />
                {renderDerivedStat("fortitude")}
                {renderDerivedStat("reflex")}
                {renderDerivedStat("will")}
                <div>
                    <p style={{ marginBottom: "4px" }}>Resilient Rune</p>
                    <Form.Control as="select" name="resilient" value={characterStats.resilient ?? 0} onChange={onStatChange}>
                        <option value={0}>None</option>
                        <option value={1}>+1 saves</option>
                        <option value={2}>+2 saves</option>
                        <option value={3}>+3 saves</option>
                    </Form.Control>
                </div>
            </CardBody>
        </Card>
    );
}

export default DefensesCard;
