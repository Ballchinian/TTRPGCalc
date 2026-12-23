import { useBattleStore } from "../store/battleStore";

export function logNote(title: string, body: string) {
    useBattleStore.getState().setLog({ lines: [{ name: title, body }], mainLine: `${title}: ${body}` });
}
