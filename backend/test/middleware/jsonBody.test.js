import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { jsonBody } from "../../middleware/jsonBody.js";

let server;
let url;

before(async () => {
    const app = express();
    app.use(jsonBody("1kb"));
    app.post("/", (req, res) => res.json({ received: req.body }));
    app.use((err, _req, res, _next) => res.status(err.status).end());
    await new Promise((resolve) => { server = app.listen(0, resolve); });
    url = `http://localhost:${server.address().port}/`;
});

after(() => server.close());

const post = (body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body });

test("jsonBody: a request with no body reaches the handler as an empty object", async () => {
    const res = await fetch(url, { method: "POST" });
    assert.deepEqual(await res.json(), { received: {} });
});

test("jsonBody: a JSON body reaches the handler unchanged", async () => {
    const res = await post(JSON.stringify({ name: "Valeros" }));
    assert.deepEqual(await res.json(), { received: { name: "Valeros" } });
});

test("jsonBody: a body over the limit is refused as too large", async () => {
    const res = await post(JSON.stringify({ name: "a".repeat(2000) }));
    assert.equal(res.status, 413);
});
