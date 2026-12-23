import { useBattleStore } from "../../store/battleStore";
import { initialState } from "../../store/battle/initialState";
import { useRewindStore } from "../../store/rewindStore";
import { exampleBoard } from "./fightData";

export function loadExampleBattle() {
    const { resetBattle, settings: { compactCards } } = useBattleStore.getState();
    resetBattle();
    useBattleStore.setState({ ...exampleBoard(), settings: { ...initialState.settings, compactCards } });
    useRewindStore.getState().clearRewind();
}
