import type { ChangeEvent } from "react";
import { CLASS_FEATURES, featureFocusPoints, getFeatureConfigFields } from "../../data/classFeatures";
import { useGameDataStore } from "../../store/gameDataStore";
import InputField from "../utility/InputField";
import SelectField from "../utility/SelectField";
import { buildClassConfig, type CharacterForm, type ConfigValue } from "./characterForm";
import SheetCard from "./SheetCard";
import type { ConfigField as ConfigFieldDef } from "../../../../backend/types/classFeature.ts";
import type { SheetProps } from "./useCharacterForm";

interface ConfigFieldProps {
    field: ConfigFieldDef;
    value: ConfigValue | undefined;
    onChange: (value: string) => void;
}

const PLACEHOLDERS: Partial<Record<ConfigFieldDef["type"], string>> = { dmgDie: "e.g. 2d6", text: "e.g. fire" };
const named = (entries: Record<string, { label: string }>) => Object.entries(entries).map(([value, { label }]) => ({ value, label }));

function ConfigField({ field, value, onChange }: ConfigFieldProps) {
    const lists = { damageTypes: useGameDataStore(state => state.damageTypes) };
    const shared = {
        label: field.label, className: "mb-2", value: value ?? "",
        onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange(e.target.value),
    };
    if (field.type !== "select") {
        return <InputField {...shared} type={field.type === "number" ? "number" : "text"} placeholder={PLACEHOLDERS[field.type] ?? ""} />;
    }
    const options = new Set([...(field.optionsFrom ? lists[field.optionsFrom] : []), ...(field.default ? [field.default] : [])]);
    return <SelectField {...shared} arrow options={[...options]} />;
}

function chooseFeature(feature: string, { resources }: CharacterForm): Partial<CharacterForm> {
    const focusPoints = resources.focusPoints || featureFocusPoints(feature);
    return {
        classFeature: feature, classStyle: "", classConfig: feature ? buildClassConfig(feature) : {},
        ...(focusPoints > 0 && { resources: { ...resources, focusPoints } }),
    };
}

function ClassOptionCard({ sheet: { form, change } }: SheetProps) {
    const { classFeature, classStyle, classConfig } = form;
    const styles = classFeature && CLASS_FEATURES[classFeature]?.styles;
    return (
        <SheetCard width="220px" title="Class Option">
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
        </SheetCard>
    );
}

export default ClassOptionCard;
