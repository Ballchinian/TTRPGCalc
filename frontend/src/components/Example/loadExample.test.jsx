// @vitest-environment jsdom
import { expect, it } from "vitest";
import { useBattleStore } from "../../store/battleStore";
import { loadExampleBattle } from "./loadExampleBattle";

it("lets whoever's turn it is act straight away", () => {
    loadExampleBattle();
    const { target, initiative } = useBattleStore.getState();
    expect(target.activeActor?.name).toBe(initiative.order[initiative.turnIndex].name);
});
