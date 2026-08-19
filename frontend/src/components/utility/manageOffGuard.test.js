import { describe, test, expect } from "vitest";
import { manageOffGuardFrontend } from "./manageOffGuard";

/*
    Off-guard is not applied directly, it is fed by whatever conditions grant it (prone, grabbed,
    restrained). It has to survive while any one of them is still there and clear the moment the last
    one goes, which is why the sources are tracked as a list rather than a flag.
*/

const character = (overrides = {}) => ({
    id: "t1",
    name: "Goblin",
    side: "foe",
    effects: [],
    offGuardSources: [],
    ...overrides,
});

const proneWithSource = (appliedBy = { id: "a1", name: "Valeros", side: "hero" }) => ({
    slug: "prone",
    value: 1,
    duration: { type: "manual" },
    source: { instanceId: "prone-1", appliedBy, appliedRound: 2, appliedByAction: "Trip" },
});

const names = char => char.effects.map(e => e.slug);
const offGuardOf = char => char.effects.find(e => e.slug === "off-guard");

describe("adding a source", () => {
    test("records the source and applies off-guard", () => {
        const out = manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add");
        expect(out.offGuardSources).toEqual(["prone"]);
        expect(names(out)).toContain("off-guard");
        expect(offGuardOf(out).value).toBe(1);
    });

    test("the same source twice does not double up", () => {
        let out = manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add");
        out = manageOffGuardFrontend(out, "prone", "add");
        expect(out.offGuardSources).toEqual(["prone"]);
        expect(out.effects.filter(e => e.slug === "off-guard")).toHaveLength(1);
    });

    test("a second source is listed alongside the first, still with one off-guard", () => {
        let out = manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add");
        out = manageOffGuardFrontend(out, "grabbed", "add");
        expect(out.offGuardSources).toEqual(["prone", "grabbed"]);
        expect(out.effects.filter(e => e.slug === "off-guard")).toHaveLength(1);
    });

    test("off-guard inherits the applier of the condition feeding it", () => {
        //The damage it enables belongs to whoever knocked the target down, not to the target
        const out = manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add");
        const offGuard = offGuardOf(out);
        expect(offGuard.source.appliedBy).toEqual({ id: "a1", name: "Valeros", side: "hero" });
        expect(offGuard.source.appliedRound).toBe(2);
        expect(offGuard.source.appliedByAction).toBe("Trip");
        expect(offGuard.source.viaCondition).toBe("prone");
    });

    test("off-guard keeps an id of its own rather than sharing the feeding condition's", () => {
        //Sharing it would make the two count as a single application in the recap breakdown
        const out = manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add");
        expect(offGuardOf(out).source.instanceId).not.toBe("prone-1");
        expect(offGuardOf(out).source.instanceId).toBeTruthy();
    });

    test("a hand-toggled off-guard has no applier and no feeding condition", () => {
        const out = manageOffGuardFrontend(character(), "manual", "add");
        expect(out.offGuardSources).toEqual(["manual"]);
        expect(offGuardOf(out).source.appliedBy).toBeNull();
        expect(offGuardOf(out).source.viaCondition).toBeUndefined();
    });
});

describe("removing a source", () => {
    test("removing the only source clears off-guard", () => {
        const out = manageOffGuardFrontend(
            manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add"),
            "prone",
            "remove",
        );
        expect(out.offGuardSources).toEqual([]);
        expect(names(out)).not.toContain("off-guard");
    });

    test("off-guard survives while another source is still standing", () => {
        let out = manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add");
        out = manageOffGuardFrontend(out, "grabbed", "add");
        out = manageOffGuardFrontend(out, "prone", "remove");
        expect(out.offGuardSources).toEqual(["grabbed"]);
        expect(names(out)).toContain("off-guard");
    });

    test("removing a source that was never there changes nothing", () => {
        const start = manageOffGuardFrontend(character({ effects: [proneWithSource()] }), "prone", "add");
        const out = manageOffGuardFrontend(start, "grabbed", "remove");
        expect(out.offGuardSources).toEqual(["prone"]);
        expect(names(out)).toContain("off-guard");
    });

    test("removing from a character that never had it is harmless", () => {
        const out = manageOffGuardFrontend(character(), "prone", "remove");
        expect(out.offGuardSources).toEqual([]);
        expect(out.effects).toEqual([]);
    });
});

describe("edges", () => {
    test("an unrecognised action leaves the character exactly as it was", () => {
        const start = character({ effects: [proneWithSource()] });
        expect(manageOffGuardFrontend(start, "prone", "toggle")).toBe(start);
    });

    test("a character with no effects or sources yet is handled", () => {
        const out = manageOffGuardFrontend({ id: "t1", name: "Goblin" }, "prone", "add");
        expect(out.offGuardSources).toEqual(["prone"]);
        expect(names(out)).toEqual(["off-guard"]);
    });

    test("does not mutate the character it was given", () => {
        const start = character({ effects: [proneWithSource()] });
        manageOffGuardFrontend(start, "prone", "add");
        expect(start.offGuardSources).toEqual([]);
        expect(names(start)).toEqual(["prone"]);
    });
});
