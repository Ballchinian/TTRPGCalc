import { useState, type CSSProperties } from "react";
import { Button } from "react-bootstrap";
import SearchbarToggle from "../../utility/searchbarToggle";
import type { StoredCharacter } from "../../../../../backend/modules/encounter/combatant.ts";

interface CharacterSectionProps {
    label: string;
    buttonLabel: string;
    color: string;
    characterList: StoredCharacter[];
    onAdd: (character: StoredCharacter) => void;
}

const sectionStyle: CSSProperties = { width: "100%", textAlign: "center" };

function CharacterSection({ label, buttonLabel, color, characterList, onAdd }: CharacterSectionProps) {
    const [adding, setAdding] = useState(false);

    return (
        <div style={sectionStyle}>
            <div className="d-flex justify-content-center align-items-center mb-4">
                <h2 className="text-light m-4">{label}</h2>
                {!adding ? (
                    <Button variant={`outline-${color}`} onClick={() => setAdding(true)}>{buttonLabel}</Button>
                ) : (
                    <SearchbarToggle
                        placeholder={`Search ${label.toLowerCase()}...`}
                        list={characterList}
                        getLabel={(item) => item.characterName}
                        getImage={(c) => c.image}
                        onSelect={(char) => { onAdd(char); setAdding(false); }}
                        onBlur={() => setAdding(false)}
                    />
                )}
            </div>
        </div>
    );
}

export default CharacterSection;
