import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import express from "express";
import { installFakeDatabase } from "./fakeDatabase.js";
import { actor, target } from "../modules/resolveActionHelper/resolveActionHelper/fixtures.js";

const PLAYER = "64b000000000000000000001";
const database = installFakeDatabase();
const { default: battleRoutes } = await import("../../routes/battleRoutes.ts");

let server;
before(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { req.userID = PLAYER; next(); });
    app.use("/battles", battleRoutes);
    server = await new Promise(resolve => { const started = app.listen(0, () => resolve(started)); });
});
after(() => server.close());
beforeEach(() => database.clear());

async function act(actionType, actionData) {
    const res = await fetch(`http://localhost:${server.address().port}/battles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            activeActor: actor(), targetCharacters: [target()], diceMode: "avg", action: { actionType, actionData },
        }),
    });
    return { status: res.status, body: await res.json() };
}

test("a ready-made spell resolves without the player saving it", async () => {
    //DC 24 against Reflex +9: critical failure 25%, failure 45%, success 25%, critical success 5%, of 21 damage
    const { status, body } = await act("spell", { _id: "library:Fireball" });
    assert.equal(status, 200);
    const lost = 60 - body.updatedTargetCharacters[0].stats.currentHealth;
    assert.ok(Math.abs(lost - 21 * (0.25 * 2 + 0.45 + 0.25 * 0.5)) <= 1, `lost ${lost}`);
});

test("a ready-made weapon resolves without the player saving it", async () => {
    const { status, body } = await act("weapon", { _id: "library:Longsword" });
    assert.equal(status, 200);
    assert.ok(body.updatedTargetCharacters[0].stats.currentHealth < 60);
});

test("the ready-made action used is the server's own, whatever the request says about it", async () => {
    const honest = await act("weapon", { _id: "library:Dagger" });
    const forged = await act("weapon", { _id: "library:Dagger", name: "Longsword", potency: 3, striking: 3 });
    assert.equal(honest.status, 200);
    assert.deepEqual(forged.body.updatedTargetCharacters, honest.body.updatedTargetCharacters);
});

test("a ready-made item asked for as the other kind, or one that does not exist, is not found", async () => {
    assert.equal((await act("weapon", { _id: "library:Fireball" })).status, 404);
    assert.equal((await act("spell", { _id: "library:Longsword" })).status, 404);
    assert.equal((await act("spell", { _id: "library:Wish" })).status, 404);
});