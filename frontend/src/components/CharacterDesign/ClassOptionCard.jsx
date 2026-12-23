import { Card, CardBody, Form } from "react-bootstrap";
import { CLASS_FEATURES, getFeatureConfigFields } from "../../data/classFeatures";

/*
    What a select config field offers. optionsFrom names one of the lists the app fetches on mount,
    so the choices are the backend's own and cannot drift; the field's default is kept in the list
    even before that fetch lands, or the form would show an empty box over a stored value.
*/
const configFieldOptions = (field, lists) => {
    const from = lists[field.optionsFrom] ?? [];
    const options = from.length > 0 ? from : (field.default ? [field.default] : []);
    return options.some(o => o === field.default) || !field.default ? options : [field.default, ...options];
};

function ConfigField({ field, value, onChange, lists }) {
    return (
        <Form.Group className="mb-2">
            <Form.Label>{field.label}</Form.Label>
            {field.type === "select" ? (
                <Form.Select value={value ?? ""} onChange={e => onChange(e.target.value)}>
                    {configFieldOptions(field, lists).map(o => (<option key={o} value={o}>{o}</option>))}
                </Form.Select>
            ) : (
                <Form.Control
                    type={field.type === "number" ? "number" : "text"}
                    value={value ?? ""}
                    placeholder={field.type === "dmgDie" ? "e.g. 2d6" : field.type === "text" ? "e.g. fire" : ""}
                    onChange={e => onChange(e.target.value)}
                />
            )}
        </Form.Group>
    );
}

function ClassOptionCard({ values, chooseFeature, setClassStyle, setClassConfig, damageTypes }) {
    const { classFeature, classStyle, classConfig } = values;
    const styles = classFeature && CLASS_FEATURES[classFeature].styles;
    return (
        <Card style={{ width: "220px" }}>
            <CardBody>
                <h3 className="text-center">Class Option</h3>
                <Form.Group className="mb-2">
                    <Form.Label>Ability</Form.Label>
                    <Form.Select value={classFeature} onChange={e => chooseFeature(e.target.value)}>
                        <option value="">-- None --</option>
                        {Object.entries(CLASS_FEATURES).map(([id, f]) => (<option key={id} value={id}>{f.label}</option>))}
                    </Form.Select>
                </Form.Group>
                {styles && (
                    <Form.Group className="mb-2">
                        <Form.Label>Style</Form.Label>
                        <Form.Select value={classStyle} onChange={e => setClassStyle(e.target.value)}>
                            <option value="">-- Select style --</option>
                            {Object.entries(styles).map(([id, s]) => (<option key={id} value={id}>{s.label}</option>))}
                        </Form.Select>
                    </Form.Group>
                )}
                {classFeature && getFeatureConfigFields(classFeature).map(f => (
                    <ConfigField
                        key={f.key}
                        field={f}
                        value={classConfig[f.key]}
                        onChange={value => setClassConfig(prev => ({ ...prev, [f.key]: value }))}
                        lists={{ damageTypes }}
                    />
                ))}
            </CardBody>
        </Card>
    );
}

export default ClassOptionCard;
