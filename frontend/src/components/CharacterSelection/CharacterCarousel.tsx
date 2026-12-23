import { Button, Card } from "react-bootstrap";
import { FaTrash } from "react-icons/fa";
import blankPicture from "../../images/characterImages/blank character.png";
import PlainButton from "../utility/PlainButton";
import type { RosterEntry } from "./useRoster";

interface CharacterCardProps {
    character: RosterEntry;
    hidden: boolean;
    onOpen: () => void;
    onDelete: () => void;
}

interface CharacterCarouselProps {
    characters: RosterEntry[];
    index: number;
    onIndex: (index: number) => void;
    onOpen: (character: RosterEntry) => void;
    onDelete: (character: RosterEntry) => void;
}

const CARD_WIDTH = 180;
const CARD_GAP = 12;
const STEP = CARD_WIDTH + CARD_GAP;
const VISIBLE = 4;

const CharacterCard = ({ character: { name, image }, hidden, onOpen, onDelete }: CharacterCardProps) => (
    <Card
        className="character-card d-flex flex-column align-items-center" inert={hidden}
        style={{ width: CARD_WIDTH, flex: `0 0 ${CARD_WIDTH}px`, marginRight: CARD_GAP }}
    >
        <Card.Header className="w-100 text-center text-truncate">
            <PlainButton className="open-character" onClick={onOpen}>{name}</PlainButton>
        </Card.Header>
        <Card.Img variant="top" src={image || blankPicture} alt="" style={{ objectFit: image ? "cover" : "contain" }} />
        <Button
            variant="danger" className="delete-character d-flex align-items-center gap-2 mt-auto" aria-label={`Delete ${name}`}
            onClick={onDelete}
        >
            <FaTrash /> Delete
        </Button>
    </Card>
);

function CharacterCarousel({ characters, index, onIndex, onOpen, onDelete }: CharacterCarouselProps) {
    const scrolls = characters.length > VISIBLE;
    const last = Math.max(0, characters.length - VISIBLE);
    return (
        <div className="d-flex justify-content-center align-items-center">
            {scrolls && <Button variant="secondary" onClick={() => onIndex(Math.max(0, index - 1))}>Prev</Button>}
            <div style={{ width: STEP * VISIBLE, overflow: "hidden" }}>
                <div className="d-flex" style={{ transform: `translateX(-${index * STEP}px)`, transition: "transform 0.3s ease" }}>
                    {characters.map((character, i) => (
                        <CharacterCard
                            key={character.id} character={character} hidden={i < index || i >= index + VISIBLE}
                            onOpen={() => onOpen(character)} onDelete={() => onDelete(character)}
                        />
                    ))}
                </div>
            </div>
            {scrolls && <Button variant="secondary" onClick={() => onIndex(Math.min(last, index + 1))}>Next</Button>}
        </div>
    );
}

export default CharacterCarousel;
