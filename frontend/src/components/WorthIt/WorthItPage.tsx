import { GAMES } from "../../data/games";
import { useGameStore } from "../../store/gameStore";
import DndWorth from "./dnd/DndWorth";
import GameSwitch from "./GameSwitch";
import PathfinderWorth from "./PathfinderWorth";

function WorthItPage() {
    const game = useGameStore(state => state.game);
    return (
        <div className="mx-auto" style={{ maxWidth: "1100px" }}>
            <h1 className="fs-2 text-white mb-2">Which action is worth it?</h1>
            <GameSwitch />
            <p className="mb-4">Pick two {GAMES[game].actionsOf} actions to see which one deals more damage on average, over three turns.</p>
            {game === "dnd" ? <DndWorth /> : <PathfinderWorth />}
        </div>
    );
}

export default WorthItPage;
