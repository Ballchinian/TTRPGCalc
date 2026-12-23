import { memo } from "react";
import { useBattleStore } from "../../../store/battleStore";
import CharacterCard from "./CharacterCard";

const gridStyle = { display: "flex", flexWrap: "wrap", justifyContent: "center", paddingTop: "10px" };
const MemoizedCard = memo(CharacterCard);

function CharacterGrid({ side }) {
    const characters = useBattleStore(state => side === "hero" ? state.parties.heroes : state.parties.foes);

    return (
        <div style={gridStyle}>
            {characters.map(char => (
                <MemoizedCard key={char.id} character={char} />
            ))}
        </div>
    );
}

export default CharacterGrid;
