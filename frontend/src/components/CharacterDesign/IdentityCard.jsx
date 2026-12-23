import { Card, CardBody, Form, OverlayTrigger, Tooltip } from "react-bootstrap";
import newCharacterPicture from "../../images/characterImages/blank character.png";

function IdentityCard({ values, setCharacterName, setLevel, nameLocked, setNameLocked, errors, portrait }) {
    const { characterName, level, imgUrl } = values;
    const { previewUrl, uploading, selectImage } = portrait;
    return (
        <Card style={{ width: "200px" }}>
            <CardBody className="text-center">
                {nameLocked ? (
                    <h1 style={{ cursor: "pointer" }} onClick={() => setNameLocked(false)}>
                        {characterName}
                    </h1>
                ) : (
                    <Form.Control
                        type="text"
                        value={characterName}
                        onChange={(e) => setCharacterName(e.target.value)}
                        onBlur={() => { if (characterName.trim() !== "") setNameLocked(true); }}
                        onKeyDown={(e) => { if (e.key === "Enter" && characterName.trim() !== "") setNameLocked(true); }}
                        autoFocus
                    />
                )}

                {errors.characterName && (<div className="text-danger">{errors.characterName}</div>)}
                {errors.duplicate && (<div className="text-danger">{errors.duplicate}</div>)}
                {errors.server && (<div className="text-danger mt-2">{errors.server}</div>)}

                <div className="d-flex align-items-center justify-content-center gap-2 mt-2">
                    <OverlayTrigger
                        placement="top"
                        overlay={<Tooltip>Creature level. PF2e runs -1 to 25; player characters are 1 to 20. Used to compare like with like, and by rules that weigh a spell against the target's level.</Tooltip>}
                    >
                        <span className="small text-muted" style={{ cursor: "help" }}>Level</span>
                    </OverlayTrigger>
                    <Form.Control
                        type="number"
                        size="sm"
                        style={{ width: "70px" }}
                        min={-1}
                        max={25}
                        value={level}
                        onChange={(e) => setLevel(e.target.value === "" ? "" : Number(e.target.value))}
                        onBlur={() => setLevel(l => Math.max(-1, Math.min(25, Number(l) || 1)))}
                    />
                </div>

                {/* Uploads are cropped to this frame's 4:5; the placeholder is not, so it is shown whole */}
                <img
                    style={{
                        width: "160px", height: "200px", marginTop: "12px",
                        objectFit: (previewUrl || imgUrl) ? "cover" : "contain",
                        borderRadius: "8px", background: "#0d2547",
                        border: "1px solid rgba(255, 255, 255, 0.12)",
                    }}
                    src={previewUrl || imgUrl || newCharacterPicture}
                    alt="Character"
                />

                {uploading && (<div className="text-warning mt-2">Uploading image...</div>)}

                {/* The native file control's text does not fit a card this narrow */}
                <div className="mt-2">
                    <Form.Label className="btn btn-outline-primary btn-sm w-100 mb-0">
                        Choose Image
                        <Form.Control type="file" accept="image/*" onChange={selectImage} className="d-none" />
                    </Form.Label>
                </div>
            </CardBody>
        </Card>
    );
}

export default IdentityCard;
