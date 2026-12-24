import { useState } from "react";
import { Button } from "react-bootstrap";
import { useSignedIn } from "../../signedIn";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import LinkButton from "../utility/LinkButton";
import SearchbarToggle from "../utility/searchbarToggle";
import { SIDE_NAMES } from "./sideNames";
import type { Side } from "../../../../backend/types/condition.ts";

function AddFighter({ side }: { side: Side }) {
    const [adding, setAdding] = useState(false);
    const signedIn = useSignedIn();
    const characters = useGameDataStore(state => state.characterList);
    const add = useBattleStore(state => (side === "hero" ? state.addHero : state.addFoe));
    const { one, many, color } = SIDE_NAMES[side];

    if (!signedIn || characters.length === 0) return null;
    if (!adding) return <Button size="sm" variant={`outline-${color}`} onClick={() => setAdding(true)}>Add {one}</Button>;
    return (
        <SearchbarToggle
            placeholder={`Search ${many.toLowerCase()}...`} list={characters}
            getLabel={c => c.characterName} getImage={c => c.image}
            onSelect={character => { add(character); setAdding(false); }} onBlur={() => setAdding(false)}
        />
    );
}

export function WhereFightersComeFrom() {
    const signedIn = useSignedIn();
    const hasCharacters = useGameDataStore(state => state.characterList.length > 0);
    if (signedIn === null || (signedIn && hasCharacters)) return null;
    return (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
            <span>To use your own characters:</span>
            {signedIn
                ? <LinkButton variant="outline-light" to="/character-selection">Make a character</LinkButton>
                : <LinkButton variant="outline-light" to="/sign-in">Sign in</LinkButton>}
        </div>
    );
}

export default AddFighter;
