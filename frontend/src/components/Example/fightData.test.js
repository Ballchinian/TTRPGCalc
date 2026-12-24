import { describe, it, expect } from "vitest";
import { exampleBoard } from "./exampleFight";
import { EXAMPLE_ROUNDS } from "./fightData";
import { summarizeFight } from "./summarizeFight";

const { parties } = exampleBoard();
const everyone = [...parties.heroes, ...parties.foes];
const actions = EXAMPLE_ROUNDS.flat();
const summary = summarizeFight(EXAMPLE_ROUNDS);

describe("the example fight adds up", () => {
    it("takes the ogre exactly to 0 hit points, and nobody else", () => {
        everyone.forEach(c => {
            const lost = actions.filter(a => a.target === c.name).reduce((sum, a) => sum + a.damage - a.healing, 0);
            if (c.name === "Ogre Warcaller") expect(lost).toBe(c.stats.maxHealth);
            else expect(lost, c.name).toBeLessThan(c.stats.maxHealth);
        });
        expect(actions.filter(a => a.killed).map(a => a.target)).toEqual(["Ogre Warcaller"]);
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
