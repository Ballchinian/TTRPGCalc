import AddFighter from "../../Fighters/AddFighter";
import { SIDE_NAMES } from "../../Fighters/sideNames";
import CharacterGrid from "./CharacterGrid";
import type { Side } from "../../../../../backend/types/condition.ts";

const CharacterSection = ({ side }: { side: Side }) => (
    <section className="w-100 mb-4">
        <div className="d-flex justify-content-center align-items-center gap-3 mb-3">
            <h2 className="text-light fs-3 mb-0">{SIDE_NAMES[side].many}</h2>
            <AddFighter side={side} />
        </div>
        <CharacterGrid side={side} />
    </section>
);

export default CharacterSection;
