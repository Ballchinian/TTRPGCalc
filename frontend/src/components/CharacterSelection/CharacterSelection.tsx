import { useState } from "react";
import { Button, Form } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import LinkButton from "../utility/LinkButton";
import CharacterCarousel from "./CharacterCarousel";
import ImportCharacterModal from "./ImportCharacterModal";
import { useRoster, type RosterEntry } from "./useRoster";
import "./CharacterSelection.css";
import type { ImportedCharacter } from "../../utils/importedCharacter";

function CharacterSelection() {
    const navigate = useNavigate();
    const { characters, remove } = useRoster();
    const [search, setSearch] = useState("");
    const [index, setIndex] = useState(0);
    const [importing, setImporting] = useState(false);
    const shown = characters.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));

    const open = (id: string, state?: { imported: ImportedCharacter }) => navigate(`/character-selection/character-design/${id}`, { state });
    const confirmDelete = async ({ id, name }: RosterEntry) => {
        if (window.confirm(`Are you sure you want to delete "${name}"?`) && await remove(id)) setIndex(0);
    };

    return (
        <div className="d-flex flex-column align-items-center gap-4 py-4">
            <h1 className="text-white fs-2 mb-0">Your characters</h1>
            {characters.length > 0 && <Form.Control
                type="text" placeholder="Search characters..." aria-label="Search characters" style={{ width: "300px" }}
                value={search} onChange={e => { setSearch(e.target.value); setIndex(0); }}
            />}
            <CharacterCarousel characters={shown} index={index} onIndex={setIndex} onOpen={c => open(c.id)} onDelete={confirmDelete} />
            <div className="d-flex flex-wrap justify-content-center gap-3">
                <Button variant="success" onClick={() => open("newCharacterIdentifier")}>Create a new character</Button>
                <Button variant="outline-light" onClick={() => setImporting(true)}>Import character</Button>
            </div>
            <div className="d-flex flex-wrap justify-content-center align-items-center gap-2">
                <span>Need a weapon or spell that is not in the ready-made list?</span>
                <LinkButton variant="outline-light" to="/action-builder/weapon">Make a weapon</LinkButton>
                <LinkButton variant="outline-light" to="/action-builder/spell">Make a spell</LinkButton>
            </div>
            <ImportCharacterModal
                show={importing} onHide={() => setImporting(false)}
                onImported={imported => open("newCharacterIdentifier", { imported })}
            />
        </div>
    );
}

export default CharacterSelection;
