import { Button, ButtonGroup, Col, Form, Row } from "react-bootstrap";
import { SPELL_TRADITIONS } from "../../../data/spellTraditions";
import { capitalise } from "../../../utils/capitalise";
import Pip from "../../utility/Pip";
import SelectField from "../../utility/SelectField";
import TraitEditor from "../shared/TraitEditor";
import BasicSaveFields from "./BasicSaveFields";
import EffectTiers from "./EffectTiers";
import RankFields from "./RankFields";
import { withSaveType } from "./spellData";

const named = (values) => values.map(value => ({ value, label: capitalise(value) }));
const SAVE_TYPES = named(["none", "ac", "will", "reflex", "fortitude"]);
const TARGET_TYPES = named(["self", "single", "aoe"]);

const ActionCost = ({ cost, onChange }) => (
    <fieldset className="mb-4">
        <legend className="fs-6 text-center">Action Point Cost</legend>
        <div className="d-flex justify-content-center">
            {[0, 1, 2].map(i => (
                <Pip key={i} lit={i < cost} label={`Action ${i + 1}: ${i < cost ? "used" : "not used"}`} onClick={() => onChange(cost + (i < cost ? -1 : 1))} />
            ))}
        </div>
    </fieldset>
);

const Traditions = ({ chosen, onChange }) => (
    <fieldset className="mb-4">
        <legend className="fs-6">Tradition</legend>
        <ButtonGroup>
            {SPELL_TRADITIONS.map(t => {
                const on = chosen.includes(t);
                return (
                    <Button
                        key={t} size="sm" variant={on ? "primary" : "outline-secondary"} aria-pressed={on}
                        onClick={() => onChange(on ? chosen.filter(x => x !== t) : [...chosen, t])}
                    >
                        {capitalise(t)}
                    </Button>
                );
            })}
        </ButtonGroup>
    </fieldset>
);

function SpellForm({ form, change, errors }) {
    const { targetStat } = form.check;
    const lockReason = ({ name }) => name === "attack" && targetStat === "ac"
        && "The Attack trait comes from the spell-attack save type and can't be removed here.";
    return (
        <>
            {targetStat !== "none" && <BasicSaveFields form={form} change={change} />}
            <ActionCost cost={form.actionCost} onChange={actionCost => change({ actionCost })} />
            <Row>
                <SelectField
                    as={Col} md={6} label="Save Type" name="targetStat" options={SAVE_TYPES}
                    value={targetStat} onChange={e => change(withSaveType(e.target.value, form))}
                />
                <SelectField
                    as={Col} md={6} label="Target" name="targetType" options={TARGET_TYPES}
                    value={form.targetType} onChange={e => change({ targetType: e.target.value })}
                />
            </Row>
            <Traditions chosen={form.tradition} onChange={tradition => change({ tradition })} />
            <RankFields form={form} change={change} error={errors.heightening} />
            <Form.Text as="div" className="fs-6">Traits</Form.Text>
            <TraitEditor traits={form.traits} onChange={traits => change({ traits })} lockReason={lockReason} context="spell" />
            <EffectTiers targetStat={targetStat} outcomes={form.outcomes} onChange={outcomes => change({ outcomes })} error={errors.effects} />
        </>
    );
}

export default SpellForm;
