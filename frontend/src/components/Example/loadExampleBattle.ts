import { useBattleStore } from "../../store/battleStore";
import { initialState } from "../../store/battle/initialState";
import { persistence } from "../../store/battle/persistence";
import { useRewindStore } from "../../store/rewindStore";
import { useWorthStore } from "../../store/worthStore";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";
import { exampleBoard, EXAMPLE_ARSENALS, EXAMPLE_OPTIONS, LIRIAN } from "./exampleFight";

export function loadExampleBattle() {
    const { resetBattle, settings: { compactCards } } = useBattleStore.getState();
    const board = exampleBoard();
    const activeActor = board.parties.heroes.find(h => h.id === LIRIAN.id) ?? null;
    resetBattle();
    useBattleStore.setState({
        ...board,
        settings: { ...initialState.settings, compactCards },
        target: { ...initialState.target, activeActor },
    });
    writeBattleSession({ ...readBattleSession(), ...EXAMPLE_ARSENALS });
    useWorthStore.setState({ heroId: LIRIAN.id, options: EXAMPLE_OPTIONS, usual: {}, foesOffGuard: false });
    useRewindStore.getState().clearRewind();
}

//A board that was cleared on purpose is still saved, so it stays clear
export function loadExampleOnFirstVisit() {
    if (localStorage.getItem(persistence.name) === null) loadExampleBattle();
}
