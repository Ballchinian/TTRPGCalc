import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { addUser, Browser, changeProfile, forgetEverything, passTime, resetTokenFor, START, startServer } from "./authHarness.js";

const MINUTE = 60 * 1000;
const REMEMBERED_END = START.getTime() + 30 * 24 * 60 * MINUTE;

const EMAIL = "social@example.com";
//Digits only, so the same password can also be sent as a number
const PASSWORD = "4815162342";
const OWNER = { email: EMAIL, password: PASSWORD };

const PROVIDERS = {
    google: { name: "google", path: "/auth/google", accountField: "googleId", profileField: "sub", id: "google-1" },
    facebook: { name: "facebook", path: "/auth/facebook", accountField: "facebookId", profileField: "id", id: "facebook-1" },
};

let server;
before(async () => { server = await startServer(); });
after(() => server.close());
beforeEach(() => forgetEverything());

const signIn = (provider, details, browser = new Browser(server.url)) =>
    browser.post(provider.path, { access_token: "any", ...details });
const passwordSignIn = (details = OWNER, browser = new Browser(server.url)) => browser.post("/auth/login", details);
const joinedTo = (provider, id = provider.id) => ({ [provider.accountField]: id });

async function accountOpenedBy({ status, body, cookies }, message) {
    assert.equal(status, 200, message);
    assert.equal(body.success, true, message);
    assert.equal(cookies.length, 1, message);
    const opened = await new Browser(server.url).get("/private", body.accessToken);
    assert.equal(opened.status, 200, message);
    return opened.body.userID;
}

async function assertOpens(reply, userID, message) {
    assert.equal(await accountOpenedBy(reply, message), userID, message);
}

function assertRefused({ status, body, cookies }, message) {
    assert.ok(status >= 400 && status < 500, `${message ?? "refusal"}: got ${status}`);
    assert.equal(body.needsPassword, true, message);
    assert.equal(body.accessToken, undefined, message);
    assert.deepEqual(cookies, [], message);
}

function assertAsksForPassword(reply, message) {
    assert.equal(reply.status, 409, message);
    assertRefused(reply, message);
}

for (const provider of Object.values(PROVIDERS)) {
    const { name } = provider;
    const other = provider === PROVIDERS.google ? PROVIDERS.facebook : PROVIDERS.google;

    test(`${name}: an account with a password asks for it every time until the login is joined`, async () => {
        await addUser(OWNER);
        for (const time of ["first time", "second time"]) {
            const reply = await signIn(provider);
            assertAsksForPassword(reply, time);
            assert.equal(reply.body.success, false, time);
            assert.ok(typeof reply.body.message === "string" && reply.body.message, time);
        }
    });

    test(`${name}: the right password joins the login to that account, which then opens with either`, async () => {
        const owner = await addUser(OWNER);
        const joining = await signIn(provider, { password: PASSWORD });
        await assertOpens(joining, owner, "joining");
        assert.equal(joining.body.user.email, EMAIL);
        await assertOpens(await signIn(provider), owner, "the provider alone");
        await assertOpens(await passwordSignIn(), owner, "the password login");
    });

    test(`${name}: a wrong, empty or non-text password is refused and joins nothing`, async () => {
        await addUser(OWNER);
        const wrongPasswords = ["wrong-password", "", null, true, Number(PASSWORD), [PASSWORD], { $ne: null }];
        for (const password of wrongPasswords) {
            const sent = JSON.stringify(password);
            assertRefused(await signIn(provider, { password }), sent);
            assertAsksForPassword(await signIn(provider), `after ${sent}`);
        }
    });

    test(`${name}: joining it does not join ${other.name}, which asks for the password once itself`, async () => {
        const owner = await addUser(OWNER);
        await assertOpens(await signIn(provider, { password: PASSWORD }), owner, `joining ${name}`);
        assertAsksForPassword(await signIn(other), `${other.name} before joining`);
        await assertOpens(await signIn(other, { password: PASSWORD }), owner, `joining ${other.name}`);
        await assertOpens(await signIn(other), owner, `${other.name} once joined`);
        await assertOpens(await signIn(provider), owner, `${name} afterwards`);
    });

    test(`${name}: an account with a password that is already joined opens unasked, also after the provider's email changes`, async () => {
        const owner = await addUser({ ...OWNER, ...joinedTo(provider) });
        await assertOpens(await signIn(provider), owner, "same email");
        changeProfile(name, { email: "moved@example.com" });
        await assertOpens(await signIn(provider), owner, "changed email");
    });

    for (const firstCreated of ["joined account", "account with the email"]) {
        test(`${name}: the joined account opens, not the one with the provider's email, when the ${firstCreated} was created first`, async () => {
            const joinedAccount = { email: "joined@example.com", ...joinedTo(provider) };
            let joined;
            if (firstCreated === "joined account") joined = await addUser(joinedAccount);
            await addUser(OWNER);
            joined ??= await addUser(joinedAccount);
            await assertOpens(await signIn(provider), joined);
        });
    }

    test(`${name}: a new login that only shares the email of an account joined to another ${name} login asks for the password`, async () => {
        const owner = await addUser({ ...OWNER, ...joinedTo(provider) });
        changeProfile(name, { [provider.profileField]: `${name}-2` });
        assertAsksForPassword(await signIn(provider), "the new login");
        changeProfile(name, { [provider.profileField]: provider.id });
        await assertOpens(await signIn(provider), owner, "the login already joined");
    });

    test(`${name}: an account made through ${other.name} with no password is joined without asking`, async () => {
        const owner = await addUser({ email: EMAIL, ...joinedTo(other) });
        await assertOpens(await signIn(provider), owner, "joining");
        await assertOpens(await signIn(other), owner, `${other.name} afterwards`);
        //With another email, only a joined login can still find the account
        changeProfile(name, { email: "moved@example.com" });
        await assertOpens(await signIn(provider), owner, "once joined");
    });

    test(`${name}: a brand new email makes a new account without a question`, async () => {
        const existing = await addUser({ ...OWNER, email: "someone-else@example.com" });
        const reply = await signIn(provider);
        const created = await accountOpenedBy(reply);
        assert.notEqual(created, existing);
        assert.deepEqual(reply.body.user, { name: "Social", email: EMAIL });
        await assertOpens(await signIn(provider), created, "signing in again");
    });

    test(`${name}: after a password reset the new password joins the login, the old one does not, and earlier logins are ended`, async () => {
        const owner = await addUser(OWNER);
        const earlier = new Browser(server.url);
        await assertOpens(await passwordSignIn(OWNER, earlier), owner, "before the reset");
        passTime(MINUTE);

        const newPassword = "owners-new-password-1";
        const reset = await new Browser(server.url).post("/auth/confirm-reset-password", { token: await resetTokenFor(EMAIL), newPassword });
        assert.equal(reset.status, 200);
        passTime(MINUTE);

        assertRefused(await signIn(provider, { password: PASSWORD }), "the old password");
        await assertOpens(await signIn(provider, { password: newPassword }), owner, "the new password");
        await assertOpens(await signIn(provider), owner, "once joined");
        assert.equal((await earlier.post("/auth/refresh")).status, 401, "the login from before the reset");
    });

    test(`${name}: capitals and surrounding spaces in the provider's email do not avoid the question`, async () => {
        const owner = await addUser(OWNER);
        for (const email of ["Social@Example.COM", ` ${EMAIL} `]) {
            changeProfile(name, { email });
            assertAsksForPassword(await signIn(provider), JSON.stringify(email));
        }
        await assertOpens(await signIn(provider, { password: PASSWORD }), owner, "with the password");
    });

    test(`${name}: joining with a password gives a cookie with an end date only when remember is true`, async () => {
        for (const [remember, endsAt] of [[true, REMEMBERED_END], [false, null], ["true", null]]) {
            forgetEverything();
            const owner = await addUser(OWNER);
            const message = `remember ${JSON.stringify(remember)}`;
            const reply = await signIn(provider, { password: PASSWORD, remember });
            await assertOpens(reply, owner, message);
            assert.equal(reply.cookies[0].endsAt, endsAt, message);
        }
    });
}

test("google: an unverified email gets 401 with or without the right password, never the question, and joins nothing", async () => {
    await addUser(OWNER);
    changeProfile("google", { email_verified: false });
    for (const details of [{}, { password: PASSWORD }]) {
        const { status, body, cookies } = await signIn(PROVIDERS.google, details);
        const message = `sent ${Object.keys(details).join() || "no password"}`;
        assert.equal(status, 401, message);
        assert.ok(!body.needsPassword, message);
        assert.equal(body.accessToken, undefined, message);
        assert.deepEqual(cookies, [], message);
    }
    changeProfile("google", { email_verified: true });
    assertAsksForPassword(await signIn(PROVIDERS.google), "once verified");
});
