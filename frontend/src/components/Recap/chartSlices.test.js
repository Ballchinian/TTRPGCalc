import { describe, test, expect } from "vitest";
import { damageSourceSlices, damagePreventedSlices, sliceTotal } from "./chartSlices";

/*
    The one way these pies can lie is by counting a condition's damage twice: once inside the total
    the attacker dealt, and again as the applier's slice. The source pie must always add up to the
    damage actually dealt.
*/

const instance = (overrides = {}) => ({
    conditionName: "frightened",
    appliedBy: { id: "ezren", name: "Ezren", side: "hero" },
    damageGain: 0,
    ...overrides,
});

const entry = (overrides = {}) => ({
    actorId: "valeros",
    actorName: "Valeros",
    actionName: "Strike",
    targets: [],
    totalDamage: 0,
    totalOffGuardGain: null,
    totalDamagePrevented: { resistance: 0, immunity: 0, tempHP: 0, debuffs: 0 },
    conditionInstances: {},
    ...overrides,
});

const slice = (slices, name) => slices.find(s => s.name === name);

describe("damageSourceSlices", () => {
    test("takes the condition's share out of the attacker's own slice", () => {
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 30, conditionInstances: { "f-1": instance({ damageGain: 7 }) } })],
        });

        expect(slice(slices, "Valeros").value).toBe(23);
        expect(slice(slices, "Ezren").value).toBe(7);
        expect(sliceTotal(slices)).toBe(30);
    });

    test("adds up to the damage dealt across several actions", () => {
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 30, conditionInstances: { "f-1": instance({ damageGain: 7 }) } })],
            2: [entry({ actorId: "merisiel", actorName: "Merisiel", totalDamage: 18 })],
        });

        expect(sliceTotal(slices)).toBe(48);
    });

    test("marks the two kinds apart so they can be coloured apart", () => {
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 20, conditionInstances: { "f-1": instance({ damageGain: 5 }) } })],
        });

        expect(slice(slices, "Valeros").kind).toBe("damage");
        expect(slice(slices, "Ezren").kind).toBe("conditions");
        expect(slice(slices, "Valeros").colour).not.toBe(slice(slices, "Ezren").colour);
    });

    test("gives each combatant its own shade", () => {
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 30 }), entry({ actorId: "m", actorName: "Merisiel", totalDamage: 10 })],
        });

        expect(slice(slices, "Valeros").colour).not.toBe(slice(slices, "Merisiel").colour);
    });

    test("pools a condition with no applier rather than crediting anyone", () => {
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 20, conditionInstances: { x: instance({ appliedBy: null, damageGain: 6 }) } })],
        });

        expect(slice(slices, "No recorded source").value).toBe(6);
        expect(slice(slices, "Valeros").value).toBe(14);
    });

    test("ignores a negative gain here: that damage never landed", () => {
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 12, conditionInstances: { "f-1": instance({ damageGain: -8 }) } })],
        });

        expect(slice(slices, "Valeros").value).toBe(12);
        expect(slice(slices, "Ezren")).toBeUndefined();
    });

    test("never gives an attacker a negative slice when the gains exceed the total", () => {
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 4, conditionInstances: { "f-1": instance({ damageGain: 9 }) } })],
        });

        expect(slice(slices, "Valeros")).toBeUndefined();
        expect(slice(slices, "Ezren").value).toBe(9);
    });

    test("draws only the hypothesis it was asked for, so alternatives never stack up", () => {
        const history = { 1: [entry({ totalDamage: 20, counterfactualTotals: {
            offGuard: { key: "offGuard", label: "if off-guard", damageGain: 6 },
            frightened1: { key: "frightened1", label: "if frightened 1", damageGain: 3 },
        } })] };

        expect(damageSourceSlices(history).filter(s => s.kind === "hypothetical")).toEqual([]);
        const drawn = damageSourceSlices(history, { hypothetical: "offGuard" }).filter(s => s.kind === "hypothetical");
        expect(drawn).toHaveLength(1);
        expect(drawn[0].value).toBe(6);
        expect(drawn[0].name).toBe("if off-guard (never happened)");
    });

    test("reads a recap saved before hypotheses had keys as the off-guard one", () => {
        const history = { 1: [entry({ totalDamage: 20, totalOffGuardGain: 6 })] };
        const [drawn] = damageSourceSlices(history, { hypothetical: "offGuard" }).filter(s => s.kind === "hypothetical");
        expect(drawn.value).toBe(6);
    });

    test("gives a neutral source its own slice instead of heaping it with the unstamped ones", () => {
        //Flanking costs nobody a turn, so it credits no combatant, but it is still a real answer
        const slices = damageSourceSlices({
            1: [entry({ totalDamage: 30, conditionInstances: {
                "og-1": instance({ appliedBy: null, conditionName: "off-guard", origin: "flanking", damageGain: 9 }),
                "fr-1": instance({ appliedBy: null, damageGain: 4 }),
            } })],
        });

        expect(slice(slices, "Flanking").value).toBe(9);
        expect(slice(slices, "Flanking").kind).toBe("neutral");
        expect(slice(slices, "No recorded source").value).toBe(4);
        //Neither is credited to a player, so the attacker's own slice loses both
        expect(slice(slices, "Valeros").value).toBe(17);
        expect(sliceTotal(slices)).toBe(30);
    });

    test("has nothing to draw for an empty recap", () => {
        expect(damageSourceSlices({})).toEqual([]);
    });
});

describe("damagePreventedSlices", () => {
    test("credits a negative gain to whoever applied the condition", () => {
        const slices = damagePreventedSlices({
            1: [entry({ conditionInstances: { "f-1": instance({ damageGain: -9 }) } })],
        });

        expect(slice(slices, "Ezren").value).toBe(9);
        expect(slice(slices, "Ezren").kind).toBe("debuffs");
    });

    test("does not count debuff prevention twice from the entry rollup", () => {
        const slices = damagePreventedSlices({
            1: [entry({
                totalDamagePrevented: { resistance: 0, immunity: 0, tempHP: 0, debuffs: 9 },
                conditionInstances: { "f-1": instance({ damageGain: -9 }) },
            })],
        });

        expect(sliceTotal(slices)).toBe(9);
    });

    test("keeps the targets' own defences separate from anyone's turn", () => {
        const slices = damagePreventedSlices({
            1: [entry({ totalDamagePrevented: { resistance: 5, immunity: 12, tempHP: 3, debuffs: 0 } })],
        });

        expect(slice(slices, "Resistance").value).toBe(5);
        expect(slice(slices, "Immunity").value).toBe(12);
        expect(slice(slices, "Temporary HP").value).toBe(3);
        expect(slices.every(s => s.kind === "defence")).toBe(true);
    });

    test("leaves out a defence that stopped nothing", () => {
        const slices = damagePreventedSlices({
            1: [entry({ totalDamagePrevented: { resistance: 5, immunity: 0, tempHP: 0, debuffs: 0 } })],
        });

        expect(slices.map(s => s.name)).toEqual(["Resistance"]);
    });

    test("reads biggest first", () => {
        const slices = damagePreventedSlices({
            1: [entry({
                totalDamagePrevented: { resistance: 4, immunity: 0, tempHP: 0, debuffs: 0 },
                conditionInstances: { "f-1": instance({ damageGain: -11 }) },
            })],
        });

        expect(slices.map(s => s.value)).toEqual([11, 4]);
    });
});
