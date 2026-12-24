import { ToggleButton, ToggleButtonGroup } from "react-bootstrap";
import { GAMES } from "../../data/games";
import { useGameStore, type GameName } from "../../store/gameStore";

function GameSwitch() {
    const { game, setGame } = useGameStore();
    return (
        <ToggleButtonGroup type="radio" name="game" value={game} onChange={(picked: GameName) => setGame(picked)} aria-label="Which game's rules" className="mb-3">
            {Object.entries(GAMES).map(([name, { label }]) => (
                <ToggleButton key={name} id={`game-${name}`} value={name} variant="outline-light">{label}</ToggleButton>
            ))}
        </ToggleButtonGroup>
    );
}

export default GameSwitch;
