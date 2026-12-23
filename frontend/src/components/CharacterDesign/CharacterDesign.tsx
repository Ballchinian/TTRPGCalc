import { useState } from "react";
import { Button, Col, Row } from "react-bootstrap";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import AbilitiesCard from "./AbilitiesCard";
import CharacterSkills from "./CharacterSkills/CharacterSkills";
import ClassOptionCard from "./ClassOptionCard";
import DamageModifiers from "./DamageModifiers";
import DefensesCard from "./DefensesCard";
import IdentityCard, { type IdentityProps } from "./IdentityCard";
import ImageCropModal from "./ImageCropModal";
import ImportWeaponsModal from "./ImportWeaponsModal";
import SpellResources from "./SpellResources";
import StatsCard from "./StatsCard";
import { useCharacterForm } from "./useCharacterForm";
import { useCharacterSave } from "./useCharacterSave";
import { usePortraitUpload } from "./usePortraitUpload";
import "./CharacterDesign.css";
import type { ImportedCharacter } from "../../utils/importedCharacter";
import type { SheetProps } from "./useCharacterForm";

const CHARACTER_LIST_PATH = "/character-selection";

const SheetCards = ({ sheet, identity }: SheetProps & { identity: IdentityProps }) => (
    <div style={{ width: "100%", maxWidth: "880px" }}>
        <Row className="g-3 justify-content-center">
            <Col xs="auto"><IdentityCard sheet={sheet} {...identity} /></Col>
            <Col xs="auto"><ClassOptionCard sheet={sheet} /></Col>
            <Col xs="auto"><SpellResources sheet={sheet} /></Col>
            <Col xs="auto"><AbilitiesCard sheet={sheet} /></Col>
            <Col xs="auto"><StatsCard sheet={sheet} /></Col>
            <Col xs="auto"><DefensesCard sheet={sheet} /></Col>
        </Row>
        <div className="mx-auto mt-3 mb-2" style={{ maxWidth: "720px" }}><DamageModifiers sheet={sheet} /></div>
    </div>
);

function CharacterDesign() {
    const navigate = useNavigate();
    const { characterID = "" } = useParams();
    const isNew = characterID === "newCharacterIdentifier";
    const [imported] = useState<ImportedCharacter | undefined>(useLocation().state?.imported);
    const importedWeapons = (isNew && imported?.weapons) || [];
    const [addingWeapons, setAddingWeapons] = useState(false);
    const [nameLocked, setNameLocked] = useState(!isNew);
    const [editingSkills, setEditingSkills] = useState(false);

    const values = useCharacterForm({ characterID, isNew, imported });
    const leave = () => navigate(CHARACTER_LIST_PATH);
    const { errors, setErrors, save } = useCharacterSave({
        characterID, isNew, sheet: values, onSaved: () => (importedWeapons.length > 0 ? setAddingWeapons(true) : leave()),
    });
    const portrait = usePortraitUpload({ onUploaded: imgUrl => values.change({ imgUrl }), onError: server => setErrors({ server }) });
    const sheet = { ...values, errors };

    return (
        <div className="character-design d-flex flex-column align-items-center">
            {editingSkills
                ? <CharacterSkills sheet={sheet} onHide={() => setEditingSkills(false)} />
                : <SheetCards sheet={sheet} identity={{ portrait, nameLocked, setNameLocked }} />}
            <div className="d-flex justify-content-center gap-3 mt-4 mb-5">
                {!editingSkills && <Button variant="secondary" onClick={() => setEditingSkills(true)}>↪ Edit Skills</Button>}
                <Button
                    style={{ minWidth: "180px" }} variant="success"
                    onClick={() => (portrait.uploading ? alert("Please wait, image is still uploading...") : save())}
                >
                    {isNew ? "✔️ New Character" : "✔️ Edit Character"}
                </Button>
            </div>
            {portrait.cropSrc && <ImageCropModal src={portrait.cropSrc} onCancel={portrait.cancelCrop} onConfirm={portrait.uploadCropped} />}
            {addingWeapons && <ImportWeaponsModal weapons={importedWeapons} strMod={imported?.flatStats.str ?? 0} onDone={leave} />}
        </div>
    );
}

export default CharacterDesign;
