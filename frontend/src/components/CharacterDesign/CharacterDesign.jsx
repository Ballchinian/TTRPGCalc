import { useState } from "react";
import { Button, Col, Row } from "react-bootstrap";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import "./CharacterDesign.css";
import { useGameDataStore } from "../../store/gameDataStore";
import { DERIVED_STATS } from "../../utils/proficiency";
import AbilitiesCard from "./AbilitiesCard";
import CharacterSkills from "./CharacterSkills/CharacterSkills";
import ClassOptionCard from "./ClassOptionCard";
import { DamageModifiers } from "./DamageModifiers";
import DefensesCard from "./DefensesCard";
import DerivedStatRow from "./DerivedStatRow";
import IdentityCard from "./IdentityCard";
import ImageCropModal from "./ImageCropModal";
import ImportWeaponsModal from "./ImportWeaponsModal";
import { SpellResources } from "./SpellResources";
import StatsCard from "./StatsCard";
import { STAT_LABELS, STAT_TOOLTIPS } from "./statText";
import { useCharacterForm } from "./useCharacterForm";
import { useCharacterSave } from "./useCharacterSave";
import { usePortraitUpload } from "./usePortraitUpload";

const CHARACTER_LIST_PATH = "/character-selection";

function CharacterDesign() {
    const navigate = useNavigate();
    const { characterID } = useParams();
    const isNew = characterID === "newCharacterIdentifier";
    //An import arrives through router state, and its weapons can only be added once the character is saved
    const imported = useLocation().state?.imported;
    const [importedWeapons] = useState(isNew && imported ? (imported.weapons ?? []) : []);
    const [importedStrMod] = useState(isNew && imported ? (imported.flatStats?.str ?? 0) : 0);
    const [showWeaponsModal, setShowWeaponsModal] = useState(false);
    const [nameLocked, setNameLocked] = useState(!isNew);
    const [editingSkills, setEditingSkills] = useState(false);

    const damageTypes = useGameDataStore(state => state.damageTypes);
    const damageCategories = useGameDataStore(state => state.damageCategories);

    const form = useCharacterForm({ characterID, isNew, imported });
    const { values, builder } = form;
    const { characterStats } = values;
    const { errors, setErrors, save } = useCharacterSave({
        characterID, isNew, form,
        onSaved: () => (importedWeapons.length > 0 ? setShowWeaponsModal(true) : navigate(CHARACTER_LIST_PATH)),
    });
    const portrait = usePortraitUpload({ setImgUrl: form.setImgUrl, setErrors });

    const handleStatChange = (e) => {
        const { name, value } = e.target;
        form.setCharacterStats(prev => ({ ...prev, [name]: Number(value) }));
    };

    const handleSave = () => {
        if (portrait.uploading) alert("Please wait, image is still uploading...");
        else save();
    };

    const renderDerivedStat = (stat, { rankKey = DERIVED_STATS[stat]?.prof, label, tooltip } = {}) => (
        <DerivedStatRow
            key={stat}
            name={stat}
            label={label ?? STAT_LABELS[stat]}
            tooltip={tooltip ?? STAT_TOOLTIPS[stat]}
            dcAbility={builder.dcAbility}
            rank={rankKey ? builder.proficiencies[rankKey] : undefined}
            onRank={rankKey ? (r => builder.setRank(rankKey, r)) : undefined}
            value={stat in characterStats.skills ? characterStats.skills[stat] : characterStats[stat]}
            derived={builder.built[stat]}
            manual={!builder.derivedStats.includes(stat)}
            showBuild={builder.derivedStats.length > 0}
            onManual={(manual) => builder.setManual(stat, manual)}
            onValue={(v) => builder.setStat(stat, v)}
            error={errors[stat]}
        />
    );
    const statCardProps = { characterStats, builder, onStatChange: handleStatChange, renderDerivedStat, errors };

    return (
        <div className="character-design d-flex flex-column align-items-center" style={{ marginTop: "6vh", width: "100%", paddingTop: "24px", paddingBottom: "24px" }}>
            {!editingSkills && (
                <div style={{ width: "100%", maxWidth: "880px" }}>
                    <Row className="g-3 justify-content-center">
                        <Col xs="auto">
                            <IdentityCard
                                values={values}
                                setCharacterName={form.setCharacterName}
                                setLevel={form.setLevel}
                                nameLocked={nameLocked}
                                setNameLocked={setNameLocked}
                                errors={errors}
                                portrait={portrait}
                            />
                        </Col>
                        <Col xs="auto">
                            <ClassOptionCard
                                values={values}
                                chooseFeature={form.chooseFeature}
                                setClassStyle={form.setClassStyle}
                                setClassConfig={form.setClassConfig}
                                damageTypes={damageTypes}
                            />
                        </Col>
                        <Col xs="auto"><SpellResources resources={values.resources} setResources={form.setResources} /></Col>
                        <Col xs="auto"><AbilitiesCard characterStats={characterStats} onStatChange={handleStatChange} errors={errors} /></Col>
                        <Col xs="auto"><StatsCard {...statCardProps} /></Col>
                        <Col xs="auto"><DefensesCard {...statCardProps} /></Col>
                    </Row>
                    <div className="mx-auto mt-3 mb-2" style={{ maxWidth: "720px" }}>
                        <DamageModifiers
                            damageTypes={damageTypes}
                            damageCategories={damageCategories}
                            resistances={values.resistances}
                            setResistances={form.setResistances}
                            weaknesses={values.weaknesses}
                            setWeaknesses={form.setWeaknesses}
                            immunities={values.immunities}
                            setImmunities={form.setImmunities}
                        />
                    </div>
                </div>
            )}

            <div style={{ width: "100%" }}>
                {editingSkills && (
                    <CharacterSkills
                        skills={characterStats.skills}
                        renderStat={renderDerivedStat}
                        proficiencies={builder.proficiencies}
                        classFeature={values.classFeature}
                        level={values.level}
                        intMod={characterStats.int}
                        setEditingSkills={setEditingSkills}
                    />
                )}
            </div>

            <div className="d-flex justify-content-center gap-3 mt-4 mb-5">
                {!editingSkills && (<Button variant="secondary" onClick={() => setEditingSkills(true)}>↪ Edit Skills</Button>)}
                <Button style={{ minWidth: "180px" }} variant="success" onClick={handleSave}>
                    {isNew ? "✔️ New Character" : "✔️ Edit Character"}
                </Button>
            </div>

            {portrait.cropSrc && (
                <ImageCropModal src={portrait.cropSrc} onCancel={portrait.cancelCrop} onConfirm={portrait.uploadCropped} />
            )}
            {showWeaponsModal && (
                <ImportWeaponsModal
                    weapons={importedWeapons}
                    strMod={importedStrMod}
                    onDone={() => { setShowWeaponsModal(false); navigate(CHARACTER_LIST_PATH); }}
                />
            )}
        </div>
    );
}

export default CharacterDesign;
