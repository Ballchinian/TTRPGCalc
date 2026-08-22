import { Card, Button } from "react-bootstrap";
import { trainedSkillAllowance, trainedSkillCount } from "../../../utils/proficiency";

/*
    Every skill, and Perception with them, each as the rank it was trained to and the number that
    falls out. Perception is not a skill (nothing trains it, and it has its own proficiency), but it
    is rolled the same way and read off the same part of the sheet, so it sits at the top of the
    same grid rather than alone in a card of its own.
    The rows themselves come from the parent as renderStat, which is the same builder row the stats
    cards use: one place decides what a built stat looks like and where its value is written back.
*/
function CharacterSkills({ skills, renderStat, proficiencies, classFeature, level, intMod, setEditingSkills }) {
    const trained = trainedSkillCount(proficiencies);
    const { total, parts } = trainedSkillAllowance({ classFeature, level, intMod });
    const over = trained - total;

    return (
        <Card style={{ display: "flex", width: "90%", margin: "20px auto" }}>
            <Card.Body>

                <h3>Skills</h3>
                {/*
                    PF2e would let this character train `total` skills. Nothing here enforces it: a
                    simulator is where you want to try the build the rules would not let you make,
                    so the count is reported and the sheet takes any number of them.
                */}
                <p className={over > 0 ? "text-warning" : "text-muted"}>
                    Trained in {trained} of {total} skills
                    {" "}({parts.map(part => `${part.value} ${part.label}`).join(" + ")})
                    {over > 0 && `, ${over} more than PF2e allows`}
                </p>
                <Button
                    variant="secondary"
                    className="mt-2"
                    onClick={() => setEditingSkills(prev => !prev)}
                >
                    ↪ Hide Skills
                </Button>

                {/*Displays skills across more than one column*/}
                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
                        gap: "16px",
                        marginTop: "20px",
                    }}
                >
                    {Object.keys(skills || {}).map(skillName => (
                        renderStat(skillName, { label: skillName.charAt(0).toUpperCase() + skillName.slice(1) })
                    ))}
                </div>
            </Card.Body>
        </Card>
    );
}

export default CharacterSkills;
