import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { addUser, Browser, forgetEverything, passTime, resetTokenFor, START, startServer } from "./authHarness.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const REMEMBERED_END = START.getTime() + 30 * DAY;

const ANNA = { email: "anna@example.com", password: "annas-password-1" };
const BEN = { email: "ben@example.com", password: "bens-password-1" };
const PROVIDERS = {
    password: { path: "/auth/login", details: ANNA },
    google: { path: "/auth/google", details: { access_token: "any" } },
    facebook: { path: "/auth/facebook", details: { access_token: "any" } },
};
const LENGTHS = [
    { kind: "remembered", remember: true, endsAt: REMEMBERED_END },
    { kind: "unremembered", remember: false, endsAt: null },
];

let server;
before(async () => { server = await startServer(); });
after(() => server.close());
beforeEach(async () => {
    forgetEverything();
    await addUser(ANNA);
    await addUser(BEN);
});

async function signIn(browser, { path, details } = PROVIDERS.password, remember = true) {
    const reply = await browser.post(path, { ...details, remember });
    assert.equal(reply.status, 200);
    return reply;
}

async function signedIn(provider, remember) {
    const browser = new Browser(server.url);
    await signIn(browser, provider, remember);
    return browser;
}

const loginCookie = (browser) => [...browser.cookies.values()][0];
const keepReply = (browser, reply) => reply.cookies.forEach(cookie => browser.cookies.set(cookie.name, cookie));

async function assertLive(browser, message) {
    const { status } = await browser.post("/auth/refresh");
    assert.equal(status, 200, message);
}

async function assertEnded(browser, message) {
    assert.ok(browser.cookies.size, "the browser must have a cookie to present");
    const { status } = await browser.post("/auth/refresh");
    assert.equal(status, 401, message);
}

//Presents its cookie whatever the end date, so only the server can refuse it
function ignoringEndDate(browser) {
    const copy = browser.copy();
    for (const [name, cookie] of copy.cookies) copy.cookies.set(name, { ...cookie, endsAt: null });
    return copy;
}

for (const [name, provider] of Object.entries(PROVIDERS)) {
    test(`${name}: a remembered login survives closing the browser and its cookie ends 30 days after signing in, also after refreshes`, async () => {
        const browser = await signedIn(provider, true);
        assert.equal(loginCookie(browser).endsAt, REMEMBERED_END);
        for (const wait of [HOUR, 10 * DAY]) {
            passTime(wait);
            browser.restart();
            await assertLive(browser);
            assert.equal(loginCookie(browser).endsAt, REMEMBERED_END);
        }
    });

    test(`${name}: daily use does not extend a remembered login past 30 days on the server`, async () => {
        const browser = await signedIn(provider, true);
        for (let day = 1; day < 30; day++) {
            passTime(DAY);
            await assertLive(browser, `day ${day}`);
        }
        passTime(DAY - MINUTE);
        await assertLive(browser, "a minute before 30 days");
        passTime(2 * MINUTE);
        await assertEnded(ignoringEndDate(browser), "a minute after 30 days");
    });

    test(`${name}: hourly use does not extend an unremembered login past 12 hours on the server`, async () => {
        const browser = await signedIn(provider, false);
        for (let hour = 1; hour < 12; hour++) {
            passTime(HOUR);
            await assertLive(browser, `hour ${hour}`);
        }
        passTime(HOUR - MINUTE);
        await assertLive(browser, "a minute before 12 hours");
        passTime(2 * MINUTE);
        await assertEnded(ignoringEndDate(browser), "a minute after 12 hours");
    });

    test(`${name}: anything but exactly true gives a cookie with no end date, also after a refresh`, async () => {
        for (const remember of [false, undefined, null, "true", 1, [true]]) {
            const browser = new Browser(server.url);
            await browser.post(provider.path, { ...provider.details, remember });
            assert.equal(loginCookie(browser).endsAt, null, `signed in with ${JSON.stringify(remember)}`);
            await assertLive(browser);
            assert.equal(loginCookie(browser).endsAt, null, `refreshed with ${JSON.stringify(remember)}`);
        }
    });

    test(`${name}: signing in again in the same browser ends the login it replaces and no other`, async () => {
        const elsewhere = await signedIn(provider);
        const browser = await signedIn(provider);
        const replaced = browser.copy();
        await signIn(browser, provider);
        await assertLive(browser, "the new login");
        await assertLive(elsewhere, "another browser");
        await assertEnded(replaced, "the replaced login");
    });

    test(`${name}: the cookie, and the one that clears it, are HttpOnly, Secure, SameSite=None and Partitioned`, async () => {
        const browser = new Browser(server.url);
        const replies = {
            "signing in": await signIn(browser, provider),
            "refreshing": await browser.post("/auth/refresh"),
            "logging out": await browser.post("/auth/logout"),
        };
        const signInCookie = replies["signing in"].cookies[0];
        for (const [action, { cookies }] of Object.entries(replies)) {
            assert.equal(cookies.length, 1, action);
            const { httponly, secure, samesite, partitioned, path, domain } = cookies[0].attributes;
            assert.deepEqual({ httponly, secure, samesite, partitioned }, { httponly: true, secure: true, samesite: "None", partitioned: true }, action);
            //A browser only clears a cookie whose name, path and domain all match
            assert.deepEqual([cookies[0].name, path, domain], [signInCookie.name, signInCookie.attributes.path, signInCookie.attributes.domain], action);
        }
        assert.ok(replies["logging out"].cookies[0].endsAt <= Date.now(), "logging out clears the cookie");
    });
}

for (const { kind, remember, endsAt } of LENGTHS) {
    test(`logging out ends the ${kind} login for a copy of its latest cookie`, async () => {
        const browser = await signedIn(PROVIDERS.password, remember);
        await assertLive(browser);
        const copy = browser.copy();
        assert.equal((await browser.post("/auth/logout")).status, 200);
        await assertEnded(copy);
    });

    test(`logging out ends the ${kind} login for the copy from just before the latest refresh`, async () => {
        const browser = await signedIn(PROVIDERS.password, remember);
        const copy = browser.copy();
        await assertLive(browser);
        await browser.post("/auth/logout");
        await assertEnded(copy);
    });

    test(`the ${kind} login keeps its cookie's end when a refresh is repeated after a lost reply`, async () => {
        const browser = await signedIn(PROVIDERS.password, remember);
        passTime(HOUR);
        await browser.post("/auth/refresh", undefined, { keepCookies: false });
        passTime(HOUR);
        await assertLive(browser);
        assert.equal(loginCookie(browser).endsAt, endsAt);
    });
}

test("a remembered login left unused still works just before 30 days", async () => {
    const browser = await signedIn(PROVIDERS.password, true);
    passTime(30 * DAY - MINUTE);
    await assertLive(browser);
});

test("an unremembered login left unused still works just before 12 hours", async () => {
    const browser = await signedIn(PROVIDERS.password, false);
    passTime(12 * HOUR - MINUTE);
    await assertLive(browser);
});

test("several browsers stay signed in to one account when others sign in or out", async () => {
    const browsers = [];
    for (let i = 0; i < 5; i++) browsers.push(await signedIn());
    for (const browser of browsers) await assertLive(browser, "after the others signed in");
    await browsers.pop().post("/auth/logout");
    for (const browser of browsers) await assertLive(browser, "after one signed out");
});

test("a remembered and an unremembered login of one account each keep their own length", async () => {
    const remembered = await signedIn(PROVIDERS.password, true);
    const unremembered = await signedIn(PROVIDERS.password, false);
    passTime(12 * HOUR + MINUTE);
    await assertLive(remembered);
    await assertEnded(unremembered);
});

test("logging out with the cookie from before a lost reply ends the login for the newer cookie too", async () => {
    const browser = await signedIn();
    const newer = browser.copy();
    keepReply(newer, await browser.post("/auth/refresh", undefined, { keepCookies: false }));
    await browser.post("/auth/logout");
    await assertEnded(newer);
});

test("a password reset ends every login of that account, no other account's, and none made afterwards", async () => {
    const phone = await signedIn(PROVIDERS.password, true);
    const beforeRefresh = phone.copy();
    await assertLive(phone);
    const laptop = await signedIn(PROVIDERS.password, false);
    const ben = await signedIn({ path: "/auth/login", details: BEN });

    const newPassword = "annas-password-2";
    const reset = await new Browser(server.url).post("/auth/confirm-reset-password", { token: await resetTokenFor(ANNA.email), newPassword });
    assert.equal(reset.status, 200);
    passTime(MINUTE);

    await assertLive(ben, "another account");
    await assertLive(await signedIn({ path: "/auth/login", details: { ...ANNA, password: newPassword } }), "a login after the reset");
    await assertEnded(beforeRefresh, "the cookie from before the phone's refresh");
    await assertEnded(phone, "phone");
    await assertEnded(laptop, "laptop");
});

test("each refresh replaces the cookie's value, and using the replacement ends the older value", async () => {
    const browser = await signedIn();
    const older = browser.copy();
    await assertLive(browser);
    assert.notEqual(loginCookie(browser).value, loginCookie(older).value);
    await assertLive(browser);
    await assertEnded(older);
});

for (const [order, last] of [["first", 0], ["second", 1]]) {
    test(`two tabs refreshing at once both stay signed in, and the browser can refresh when the ${order} reply arrives last`, async () => {
        const browser = await signedIn();
        const refresh = () => browser.post("/auth/refresh", undefined, { keepCookies: false });
        const replies = await Promise.all([refresh(), refresh()]);
        for (const { status, body } of replies) {
            assert.equal(status, 200);
            assert.equal((await browser.get("/private", body.accessToken)).status, 200);
        }
        keepReply(browser, replies[1 - last]);
        keepReply(browser, replies[last]);
        await assertLive(browser, "the first refresh afterwards");
        await assertLive(browser, "the second refresh afterwards");
    });
}

test("a browser can still refresh with the cookie it has hours after several replies never arrived", async () => {
    const browser = await signedIn(PROVIDERS.password, false);
    for (let lost = 0; lost < 3; lost++) {
        const { status } = await browser.post("/auth/refresh", undefined, { keepCookies: false });
        assert.equal(status, 200, `lost reply ${lost + 1}`);
        passTime(3 * HOUR);
    }
    await assertLive(browser, "with the cookie it had");
    await assertLive(browser, "with the replacement that arrived");
});

test("signing in to another account in the same browser ends the login it replaces", async () => {
    const browser = await signedIn();
    const replaced = browser.copy();
    await signIn(browser, { path: "/auth/login", details: BEN });
    await assertEnded(replaced);
});

test("a failed sign-in leaves the browser's login alone", async () => {
    const browser = await signedIn();
    const { status } = await browser.post("/auth/login", { ...ANNA, password: "wrong-password", remember: true });
    assert.notEqual(status, 200);
    await assertLive(browser);
});

test("a refresh with no cookie gets 401", async () => {
    const { status } = await new Browser(server.url).post("/auth/refresh");
    assert.equal(status, 401);
});

test("a made-up cookie value gets 401", async () => {
    const browser = new Browser(server.url);
    const { body } = await signIn(browser);
    const cookie = loginCookie(browser);
    const madeUp = {
        "plain text": "made-up",
        "empty": "",
        "a real value with another start": (cookie.value[0] === "a" ? "b" : "a") + cookie.value.slice(1),
        "a real value with another ending": cookie.value.slice(0, -8) + [...cookie.value.slice(-8)].map(c => (c === "a" ? "b" : "a")).join(""),
        "an access token": body.accessToken,
        //cookie-parser turns a j: value into an object, which a database query could take as a condition
        "a query object": encodeURIComponent('j:{"$ne":null}'),
    };
    for (const [kind, value] of Object.entries(madeUp)) {
        await assertEnded(new Browser(server.url, new Map([[cookie.name, { ...cookie, value }]])), kind);
    }
});
