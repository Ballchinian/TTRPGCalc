import type { CSSProperties } from "react";
import { Button, Card } from "react-bootstrap";
import { capitalise } from "../../../utils/capitalise";
import { trainedSkillAllowance, trainedSkillCount } from "../../../utils/proficiency";
import DerivedStatRow from "../DerivedStatRow";
import type { CharacterForm, SkillStatName } from "../characterForm";
import type { SheetProps } from "../useCharacterForm";

const gridStyle: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "16px", marginTop: "20px" };

function TrainedCount({ form: { proficiencies, classFeature, level, characterStats } }: { form: CharacterForm }) {
    const trained = trainedSkillCount(proficiencies);
    const { total, parts } = trainedSkillAllowance({ classFeature, level, intMod: characterStats.int });
    const over = trained - total;
    return (
        <p className={over > 0 ? "text-warning" : "text-muted"}>
            Trained in {trained} of {total} skills ({parts.map(part => `${part.value} ${part.label}`).join(" + ")})
            {over > 0 && `, ${over} more than PF2e allows`}
        </p>
    );
}

const CharacterSkills = ({ sheet, onHide }: SheetProps & { onHide: () => void }) => (
    <Card style={{ width: "90%", margin: "20px auto" }}>
        <Card.Body>
            <h3>Skills</h3>
            <TrainedCount form={sheet.form} />
            <Button variant="secondary" className="mt-2" onClick={onHide}>↪ Hide Skills</Button>
            <div style={gridStyle}>
                {(Object.keys(sheet.form.characterStats.skills) as SkillStatName[]).map(skill => (
                    <DerivedStatRow key={skill} stat={skill} label={capitalise(skill)} sheet={sheet} />
                ))}
            </div>
        </Card.Body>
    </Card>
);

export default CharacterSkills;
