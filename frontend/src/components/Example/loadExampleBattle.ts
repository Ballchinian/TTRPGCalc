import { useBattleStore } from "../../store/battleStore";
import { initialState } from "../../store/battle/initialState";
import { useRewindStore } from "../../store/rewindStore";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";
import { exampleBoard, EXAMPLE_ARSENALS } from "./exampleFight";

export function loadExampleBattle() {
    const { resetBattle, settings: { compactCards } } = useBattleStore.getState();
    resetBattle();
    useBattleStore.setState({ ...exampleBoard(), settings: { ...initialState.settings, compactCards } });
    writeBattleSession({ ...readBattleSession(), ...EXAMPLE_ARSENALS });
    useRewindStore.getState().clearRewind();
}
