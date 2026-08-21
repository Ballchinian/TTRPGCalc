import { describe, test, expect } from "vitest";
import { CLASS_FEATURES, getFeatureConfigFields, getFeatureActions, featureFocusPoints, getEligibleStrikeRider, traitSpendKey } from "./classFeatures";
import * as backend from "../../../backend/data/classFeatures.js";

/*
    This file is a hand-kept copy of the backend registry: the character sheet and the confirm-time
    rider modal read it, while the resolver reads the other one. A class present on one side only is
    the expensive kind of drift, because the sheet offers an ability the resolver will not apply, or
    the resolver applies one the sheet never let anyone configure.
*/

const backendFeatures = backend.CLASS_FEATURES;

describe("parity with the resolver's registry", () => {
    test("both sides list the same classes", () => {
        expect(Object.keys(CLASS_FEATURES).sort()).toEqual(Object.keys(backendFeatures).sort());
    });

    test("both sides label them the same", () => {
        for (const [id, feature] of Object.entries(CLASS_FEATURES)) {
            expect(feature.label, id).toBe(backendFeatures[id].label);
        }
    });

    test("both sides grant the same actions", () => {
        for (const id of Object.keys(CLASS_FEATURES)) {
            expect(getFeatureActions({ feature: id }), id)
                .toEqual(backend.getFeatureActions({ feature: id }));
        }
    });

    test("both sides offer the same config fields, so nothing is read that cannot be set", () => {
        //optionsFrom is part of the field: a select drawing on a different list is a different field
        const shape = f => `${f.key}:${f.type}:${f.optionsFrom ?? ""}`;
        for (const id of Object.keys(CLASS_FEATURES)) {
            const here = getFeatureConfigFields(id).map(shape);
            const there = (backendFeatures[id].configFields ?? []).map(shape);
            expect(here, id).toEqual(there);
        }
    });

    test("both sides agree on which classes come with a focus pool", () => {
        for (const id of Object.keys(CLASS_FEATURES)) {
            expect(featureFocusPoints(id), id).toBe(backend.featureFocusPoints(id));
        }
    });

    test("both sides offer the same strike rider options in the same order", () => {
        for (const id of Object.keys(CLASS_FEATURES)) {
            const here = CLASS_FEATURES[id].strikeRider;
            const there = backendFeatures[id].strikeRider;
            expect(!!here, `${id} strike rider`).toBe(!!there);
            if (!here) continue;
            expect(here.options.map(o => o.id), id).toEqual(there.options.map(o => o.id));
            expect(here.weaponFilter, id).toEqual(there.weaponFilter);
            expect(here.requiresCondition, id).toBe(there.requiresCondition);
            expect(here.onlyFirstAttack, id).toBe(there.onlyFirstAttack);
            //A rider that charges extra MAP on one side but not the other is silent drift in the numbers
            expect(here.options.map(o => o.mapCost), id).toEqual(there.options.map(o => o.mapCost));
            //Same for the actions it spends, which only this side charges but both sides have to declare
            expect(here.options.map(o => o.actionCost), id).toEqual(there.options.map(o => o.actionCost));
            expect(here.options.map(o => o.oncePerTurnTrait), id).toEqual(there.options.map(o => o.oncePerTurnTrait));
        }
    });
});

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
