import { Card, CardBody, Form, OverlayTrigger, Tooltip } from "react-bootstrap";
import { ABILITIES, ABILITY_LABELS } from "../../utils/proficiency";
import { ABILITY_TOOLTIP } from "./statText";

function AbilitiesCard({ characterStats, onStatChange, errors }) {
    return (
        <Card style={{ width: "200px" }}>
            <CardBody>
                <OverlayTrigger placement="top" overlay={<Tooltip>{ABILITY_TOOLTIP}</Tooltip>}>
                    <h3 className="text-center" style={{ cursor: "help" }}>Abilities</h3>
                </OverlayTrigger>
                <div className="ability-grid">
                    {ABILITIES.map(ability => (
                        <div key={ability}>
                            <p>{ABILITY_LABELS[ability]}</p>
                            <Form.Control
                                type="number"
                                size="sm"
                                name={ability}
                                value={characterStats[ability] ?? 0}
                                onChange={onStatChange}
                            />
                            {errors[ability] && (<div className="text-danger">{errors[ability]}</div>)}
                        </div>
                    ))}
                </div>
            </CardBody>
        </Card>
    );
}

export default AbilitiesCard;
