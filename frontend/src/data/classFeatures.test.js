import { describe, test, expect } from "vitest";
import { getEligibleStrikeRider, traitSpendKey } from "./classFeatures";

/*
    What the confirm-time rider modal is offered, and why.

    This file used to open with a parity block, because the registry was kept twice and a class present
    on one side only is the expensive kind of drift. There is one copy now (see classFeatures.js), so
    comparing the two would be comparing a module to itself: worse than no test, because it reads like
    a guard and guards nothing. The registry's own shape is checked in
    backend/test/data/classFeatures.test.js; what it decides is checked here.
*/

describe("which rider the confirm-time modal offers", () => {
    const greatsword = { name: "Greatsword", group: "sword", traits: [{ name: "attack" }] };
    const fighter = (mapAttacks = 0) => ({ mapAttacks, effects: [], classOption: { feature: "fighter" } });

    test("a fighter is asked about Vicious Swing on the opening swing", () => {
        const rider = getEligibleStrikeRider(fighter(0), greatsword);
        expect(rider?.options.map(o => o.id)).toEqual(["normal", "powerAttack"]);
    });

    test("and is asked again on a later swing, because Strike then Vicious Swing is a legal turn", () => {
        const rider = getEligibleStrikeRider(fighter(1), greatsword);
        expect(rider?.options.map(o => o.id)).toEqual(["normal", "powerAttack"]);
    });

    //resolveTurn reads this to charge the turn, so a plain Strike must stay on the weapon's own cost
    test("Vicious Swing declares the two actions it costs, and a normal Strike declares none", () => {
        const rider = getEligibleStrikeRider(fighter(0), greatsword);
        expect(rider?.options.find(o => o.id === "powerAttack")?.actionCost).toBe(2);
        expect(rider?.options.find(o => o.id === "normal")?.actionCost).toBeUndefined();
    });

    describe("one flourish action per turn", () => {
        const spentFighter = () => ({ ...fighter(1), spentRiders: [traitSpendKey("flourish")] });

        test("a second Vicious Swing is still offered, so the modal can say why it is closed", () => {
            const rider = getEligibleStrikeRider(spentFighter(), greatsword);
            expect(rider?.options.map(o => o.id)).toEqual(["normal", "powerAttack"]);
            expect(rider?.options.find(o => o.id === "powerAttack")?.spentReason)
                .toBe("already taken this turn: one flourish action per turn");
        });

        test("and the plain Strike beside it stays pickable", () => {
            const rider = getEligibleStrikeRider(spentFighter(), greatsword);
            expect(rider?.options.find(o => o.id === "normal")?.spentReason).toBeUndefined();
        });

        test("an untouched turn closes nothing", () => {
            const rider = getEligibleStrikeRider(fighter(0), greatsword);
            expect(rider?.options.every(o => o.spentReason === undefined)).toBe(true);
        });
    });

    test("a swashbuckler with no panache has nothing to choose, so is not asked at all", () => {
        const rapier = { name: "Rapier", group: "sword", traits: [{ name: "attack" }, { name: "finesse" }] };
        const actor = { mapAttacks: 0, effects: [], classOption: { feature: "swashbuckler" } };
        expect(getEligibleStrikeRider(actor, rapier)).toBeNull();
    });

    test("a class with no rider at all is never asked", () => {
        expect(getEligibleStrikeRider({ effects: [], classOption: { feature: "wizard" } }, greatsword)).toBeNull();
    });
});
