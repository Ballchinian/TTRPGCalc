import { Card, CardBody, Form } from "react-bootstrap";
import newCharacterPicture from "../../images/characterImages/blank character.png";
import Hint from "../utility/Hint";
import PlainButton from "../utility/PlainButton";
import { clampLevel, type TypedNumber } from "./characterForm";
import { LEVEL_TOOLTIP } from "./statText";
import type { SheetProps } from "./useCharacterForm";
import type { PortraitUpload } from "./usePortraitUpload";

interface NameFieldProps {
    name: string;
    locked: boolean;
    onLocked: (locked: boolean) => void;
    onChange: (name: string) => void;
}

interface LevelFieldProps {
    level: TypedNumber;
    onChange: (level: TypedNumber) => void;
}

interface PortraitProps {
    imgUrl?: string | null;
    portrait: PortraitUpload;
}

export interface IdentityProps {
    portrait: PortraitUpload;
    nameLocked: boolean;
    setNameLocked: (locked: boolean) => void;
}

function NameField({ name, locked, onLocked, onChange }: NameFieldProps) {
    if (locked) return <h1><PlainButton title="Rename" onClick={() => onLocked(false)}>{name}</PlainButton></h1>;
    const lock = () => { if (name.trim() !== "") onLocked(true); };
    return (
        <Form.Control
            type="text" aria-label="Character name" value={name} autoFocus onChange={e => onChange(e.target.value)}
            onBlur={lock} onKeyDown={e => { if (e.key === "Enter") lock(); }}
        />
    );
}

const LevelField = ({ level, onChange }: LevelFieldProps) => (
    <div className="d-flex align-items-center justify-content-center gap-2 mt-2">
        <span className="small text-muted"><Hint text={LEVEL_TOOLTIP}>Level</Hint></span>
        <Form.Control
            type="number" size="sm" aria-label="Level" style={{ width: "70px" }} min={-1} max={25} value={level}
            onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))} onBlur={() => onChange(clampLevel(level))}
        />
    </div>
);

function Portrait({ imgUrl, portrait: { previewUrl, uploading, selectImage } }: PortraitProps) {
    const picture = previewUrl || imgUrl;
    return (
        <>
            <img className="portrait" style={{ objectFit: picture ? "cover" : "contain" }} src={picture || newCharacterPicture} alt="Character" />
            {uploading && <div role="status" className="text-warning mt-2">Uploading image...</div>}
            <Form.Label className="file-button btn btn-outline-primary btn-sm w-100 mt-2 mb-0">
                Choose Image
                <Form.Control type="file" accept="image/*" onChange={selectImage} className="visually-hidden" />
            </Form.Label>
        </>
    );
}

function IdentityCard({ sheet: { form, change, errors }, portrait, nameLocked, setNameLocked }: SheetProps & IdentityProps) {
    const problems = [errors.characterName, errors.duplicate, errors.server].filter(Boolean);
    return (
        <Card style={{ width: "200px" }}>
            <CardBody className="text-center">
                <NameField name={form.characterName} locked={nameLocked} onLocked={setNameLocked} onChange={characterName => change({ characterName })} />
                {problems.map(problem => <div key={problem} role="alert" className="text-danger">{problem}</div>)}
                <LevelField level={form.level} onChange={level => change({ level })} />
                <Portrait imgUrl={form.imgUrl} portrait={portrait} />
            </CardBody>
        </Card>
    );
}

export default IdentityCard;
