import { useGameStore } from "../../store/gameStore";

const PathfinderOnly = () => useGameStore(state => state.game) === "dnd" && (
    <p className="inset-panel p-2">This page uses Pathfinder rules. D&D works on the Compare page only for now.</p>
);

export default PathfinderOnly;
