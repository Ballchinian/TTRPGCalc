import { describe, it, expect, beforeEach } from "vitest";
import { exampleBoard, EXAMPLE_ROUNDS } from "./fightData";
import { loadExampleBattle } from "./loadExampleBattle";
import { summarizeFight } from "./summarizeFight";
import { useBattleStore } from "../../store/battleStore";
import { useRewindStore } from "../../store/rewindStore";

const { parties } = exampleBoard();
const everyone = [...parties.heroes, ...parties.foes];
const actions = EXAMPLE_ROUNDS.flat();
const summary = summarizeFight(EXAMPLE_ROUNDS);

describe("the example fight adds up", () => {
    it("leaves every combatant on the hit points the actions account for", () => {
        everyone.forEach(c => {
            const lost = actions.filter(a => a.target === c.name).reduce((sum, a) => sum + a.damage - a.healing, 0);
            expect(c.stats.currentHealth, c.name).toBe(Math.max(0, c.stats.maxHealth - lost));
        });
    });

    it("kills only the ogre", () => {
        expect(actions.filter(a => a.killed).map(a => a.target)).toEqual(["Ogre Warcaller"]);
        expect(everyone.filter(c => c.stats.currentHealth === 0).map(c => c.name)).toEqual(["Ogre Warcaller"]);
    });

    it("splits every point of damage between the two sides", () => {
        expect(summary.heroDamage).toBe(71);
        expect(summary.foeDamage).toBe(52);
        expect(summary.totalDamage).toBe(123);
    });

    it("counts the opening Fear at the figures the highlights quote", () => {
        const fear = actions.flatMap(a => a.effects).filter(e => e.condition === "frightened" && e.castBy === "Lirian Vess");
        const sumOf = (list) => list.reduce((sum, e) => sum + e.damage, 0);
        expect(sumOf(fear.filter(e => e.damage > 0))).toBe(6);
        expect(sumOf(fear.filter(e => e.damage < 0))).toBe(-4);
    });

    it("prevents damage through both a defence and a debuff", () => {
        expect(summary.preventedByResistance).toBe(5);
        expect(summary.preventedByDebuffs).toBe(7);
    });
});

describe("summarizeFight", () => {
    const act = (side, fields) => ({
        actor: { name: side, side }, target: "x", damage: 0, healing: 0, resisted: 0, ifOffGuard: 0, killed: false, effects: [], ...fields,
    });

    it("keeps the off-guard hypothetical and prevented damage out of the total", () => {
        const s = summarizeFight([[act("hero", { damage: 10, resisted: 100, ifOffGuard: 7 })]]);
        expect(s.totalDamage).toBe(10);
        expect(s.ifOffGuard).toBe(7);
        expect(s.preventedByResistance).toBe(100);
    });

    it("counts a condition that cost the attacker damage as negative, and as prevented", () => {
        const s = summarizeFight([[act("foe", { damage: 4, effects: [{ condition: "clumsy", damage: -5 }] })]]);
        expect(s.addedByConditions).toBe(-5);
        expect(s.preventedByDebuffs).toBe(5);
        expect(s.byCondition).toEqual([{ name: "clumsy", damage: -5 }]);
    });
});

describe("loading the example", () => {
    beforeEach(() => {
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
        expect(battle.round).toBe(4);
        expect(battle.initiative.order).toHaveLength(4);
        expect(battle.pendingAction).toBeNull();
        expect(battle.settings).toMatchObject({ diceMode: "avg", compactCards: true });
        expect(useRewindStore.getState().steps).toEqual([]);
    });
});
