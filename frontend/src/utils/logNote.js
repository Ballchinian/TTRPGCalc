import { useBattleStore } from "../store/battleStore";

export function logNote(title, body) {
    useBattleStore.getState().setLog({ lines: [{ name: title, body }], mainLine: `${title}: ${body}` });
}
