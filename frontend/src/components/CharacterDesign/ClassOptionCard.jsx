import { Card, CardBody } from "react-bootstrap";
import { CLASS_FEATURES, featureFocusPoints, getFeatureConfigFields } from "../../data/classFeatures";
import { useGameDataStore } from "../../store/gameDataStore";
import InputField from "../utility/InputField";
import SelectField from "../utility/SelectField";
import { buildClassConfig } from "./characterForm";

const PLACEHOLDERS = { dmgDie: "e.g. 2d6", text: "e.g. fire" };
const named = (entries) => Object.entries(entries).map(([value, { label }]) => ({ value, label }));

function ConfigField({ field, value, onChange }) {
    const lists = { damageTypes: useGameDataStore(state => state.damageTypes) };
    const shared = { label: field.label, className: "mb-2", value: value ?? "", onChange: e => onChange(e.target.value) };
    if (field.type !== "select") {
        return <InputField {...shared} type={field.type === "number" ? "number" : "text"} placeholder={PLACEHOLDERS[field.type] ?? ""} />;
    }
    const options = new Set([...(lists[field.optionsFrom] ?? []), ...(field.default ? [field.default] : [])]);
    return <SelectField {...shared} arrow options={[...options]} />;
}

function chooseFeature(feature, { resources }) {
    const focusPoints = resources.focusPoints || featureFocusPoints(feature);
    return {
        classFeature: feature, classStyle: "", classConfig: feature ? buildClassConfig(feature) : {},
        ...(focusPoints > 0 && { resources: { ...resources, focusPoints } }),
    };
}

function ClassOptionCard({ sheet: { form, change } }) {
    const { classFeature, classStyle, classConfig } = form;
    const styles = classFeature && CLASS_FEATURES[classFeature].styles;
    return (
        <Card style={{ width: "220px" }}>
            <CardBody>
                <h3 className="text-center">Class Option</h3>
                <SelectField
                    arrow label="Ability" className="mb-2" options={[{ value: "", label: "-- None --" }, ...named(CLASS_FEATURES)]}
                    value={classFeature} onChange={e => change(chooseFeature(e.target.value, form))}
                />
                {styles && (
                    <SelectField
                        arrow label="Style" className="mb-2" options={[{ value: "", label: "-- Select style --" }, ...named(styles)]}
                        value={classStyle} onChange={e => change({ classStyle: e.target.value })}
                    />
                )}
                {classFeature && getFeatureConfigFields(classFeature).map(field => (
                    <ConfigField
                        key={field.key} field={field} value={classConfig[field.key]}
                        onChange={value => change({ classConfig: { ...classConfig, [field.key]: value } })}
                    />
                ))}
            </CardBody>
        </Card>
    );
}

export default ClassOptionCard;
