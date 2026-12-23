import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { takeObviousAction } from "../../../../modules/encounter/turn.ts";
import { hero, scared, find } from "./fixtures.js";

describe("taking an obvious action", () => {
    const hidden = (instanceId = "hid-1") => ({
        slug: "hidden", value: 1, endsOnObviousAction: true,
        duration: { type: "manual" }, source: { instanceId },
    });

    test("drops the hidden the actor was holding", () => {
        const { combatants } = takeObviousAction({ combatants: [hero({ effects: [hidden()] })], actorId: "h1", instanceIds: ["hid-1"] });
        assert.deepEqual(find(combatants, "h1").effects, []);
    });

    test("leaves conditions that carry no such promise", () => {
        const char = hero({ effects: [hidden(), scared(2)] });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: ["hid-1"] });
        assert.deepEqual(find(combatants, "h1").effects.map(e => e.slug), ["frightened"]);
    });

    test("spares a hidden the same action just applied", () => {
        const char = hero({ effects: [hidden("hid-new")] });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: ["hid-old"] });
        assert.equal(find(combatants, "h1").effects.length, 1);
    });

    test("an actor holding none of them is left alone", () => {
        const char = hero({ effects: [scared(2)] });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: [] });
        assert.equal(find(combatants, "h1").effects.length, 1);
    });

    test("takes the off-guard the dropped condition was feeding with it", () => {
        const char = hero({
            effects: [hidden(), { slug: "off-guard", value: 1, duration: { type: "manual" } }],
            offGuardSources: ["hidden"],
        });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: ["hid-1"] });
        assert.deepEqual(find(combatants, "h1").effects, []);
    });
});
