// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { exampleBoard } from "../../../Example/exampleFight";
import { useBattleStore } from "../../../../store/battleStore";
import CharacterCard from "../CharacterCard";

const FRIGHTENED = { slug: "frightened", value: 2, duration: { type: "manual" } };
const battle = () => useBattleStore.getState();

beforeEach(() => {
    const { parties, initiative } = exampleBoard();
    const [first, second] = parties.heroes;
    useBattleStore.setState({
        parties: { ...parties, heroes: [first, { ...second, effects: [FRIGHTENED] }] },
        initiative, round: 4, expiringConditions: [],
    });
});
afterEach(cleanup);

test("a condition timed to end at the start of its target's turn is announced on that turn", () => {
    const { side, id, sourceID } = battle().parties.heroes[1];
    render(<CharacterCard character={battle().parties.heroes[1]} />);
    fireEvent.click(screen.getByText("frightened (2)"));
    fireEvent.click(screen.getByText("Start of Target's Turn"));
    fireEvent.click(screen.getByText("✓"));

    useBattleStore.setState({ round: 5 });
    battle().toggleTargetActiveActor();
    battle().selectTarget(side, id, sourceID);

    expect(battle().expiringConditions).toMatchObject([{ charId: id, effectName: "frightened" }]);
});
