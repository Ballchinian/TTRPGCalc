// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { makeCatalog } from "../../../../backend/modules/encounter/catalog.ts";
import { withLibrary } from "../../../../backend/modules/library/library.ts";
import { pathfinder } from "../../../../backend/modules/worth/pathfinder/pathfinder.ts";
import { compareWorth } from "../../../../backend/modules/worth/worth.ts";
import { useBattleStore } from "../../store/battleStore";
import { useRewindStore } from "../../store/rewindStore";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";
import { exampleBoard, EXAMPLE_ARSENALS } from "./exampleFight";
import { loadExampleBattle } from "./loadExampleBattle";

const { parties, initiative } = exampleBoard();
const everyone = [...parties.heroes, ...parties.foes];
const items = withLibrary({});

describe("the example fight", () => {
    it("starts fresh, with everyone on full health and in initiative order", () => {
        everyone.forEach(c => {
            expect(c.stats.currentHealth, c.name).toBe(c.stats.maxHealth);
            expect(c.effects, c.name).toEqual([]);
        });
        expect(initiative.order.map(e => e.id).sort()).toEqual(everyone.map(c => c.id).sort());
        const totals = initiative.order.map(e => e.total);
        expect(totals).toEqual([...totals].sort((a, b) => b - a));
    });

    it("gives everyone something to do, all of it from the ready-made list", () => {
        everyone.forEach(({ sourceID, name }) => {
            const { selectedWeapons, selectedSpells } = EXAMPLE_ARSENALS[sourceID];
            expect(selectedWeapons.length + selectedSpells.length, name).toBeGreaterThan(0);
            selectedWeapons.forEach(weapon => expect(items.weapons.map(w => w.name)).toContain(weapon));
            selectedSpells.forEach(spell => expect(items.spells.map(s => s.name)).toContain(spell));
        });
    });

    it("lets the caster weigh Fear against Fireball, with a slot for each", () => {
        const lirian = parties.heroes.find(c => c.name === "Lirian Vess");
        const known = EXAMPLE_ARSENALS[lirian.sourceID].selectedSpells;
        expect(known).toEqual(expect.arrayContaining(["Fear", "Fireball"]));
        items.spells.filter(s => known.includes(s.name) && s.rank > 0)
            .forEach(s => expect(lirian.resources.slots[s.rank].current, s.name).toBeGreaterThan(0));

        const foes = parties.foes.map(f => f.id);
        const usual = Object.fromEntries(everyone.filter(c => c !== lirian).map(c => [c.id, {
            type: "weapon", name: EXAMPLE_ARSENALS[c.sourceID].selectedWeapons[0], times: 2,
            targetId: c.side === "hero" ? foes[0] : lirian.id,
        }]));
        const { options: [fear, fireball] } = compareWorth({
            combatants: everyone, order: initiative.order.map(e => e.id), heroId: lirian.id,
            rules: pathfinder({ catalog: makeCatalog(items) }), usual,
            options: [{ type: "spell", name: "Fear", targetIds: [foes[0]] }, { type: "spell", name: "Fireball", targetIds: foes }],
        });
        expect(fear.setUp).toBeGreaterThan(0);
        expect(fear.direct).toBe(0);
        expect(fireball.direct).toBeGreaterThan(0);
    });
});

describe("loading the example", () => {
    beforeEach(() => {
        localStorage.clear();
        useBattleStore.getState().resetBattle();
        useRewindStore.getState().clearRewind();
    });

    it("replaces the board, keeps the card size and drops the steps of the old fight", () => {
        useBattleStore.getState().updateSetting("compactCards", true);
        useBattleStore.setState({ round: 9, pendingAction: { mode: "choose" } });
        useRewindStore.getState().capture("End of round 9");

        loadExampleBattle();

        const battle = useBattleStore.getState();
        expect(battle.parties.foes.map(c => c.name)).toEqual(["Ogre Warcaller", "Skeletal Champion"]);
        expect(battle.round).toBe(1);
        expect(battle.initiative.order).toHaveLength(4);
        expect(battle.pendingAction).toBeNull();
        expect(battle.settings).toMatchObject({ diceMode: "avg", compactCards: true });
        expect(useRewindStore.getState().steps).toEqual([]);
    });

    it("hands out the example's loadouts and leaves the player's own alone", () => {
        const own = { selectedWeapons: ["Trident"] };
        writeBattleSession({ mine: own });
        loadExampleBattle();
        expect(readBattleSession()).toEqual({ mine: own, ...EXAMPLE_ARSENALS });
    });
});
