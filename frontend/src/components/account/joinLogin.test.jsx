// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SocialLogin from "./SocialLogin";

vi.mock("@react-oauth/google", () => ({
    useGoogleLogin: ({ onSuccess }) => () => onSuccess({ access_token: "google-token" }),
}));
vi.mock("./facebookToken", () => ({ facebookToken: async () => "facebook-token" }));

const RIGHT_PASSWORD = "longsword";
const PROVIDERS = [["Google", "google-token"], ["Facebook", "facebook-token"]];

const answer = ({ password }) => {
    if (password === RIGHT_PASSWORD) return Response.json({ success: true, accessToken: "token" });
    const message = password ? "Incorrect password" : "This email already has a password";
    return Response.json({ success: false, needsPassword: true, message }, { status: 409 });
};
const sent = () => fetch.mock.calls.map(([url, { body }]) => ({ url, ...JSON.parse(body) }));

let user;
let onLogin;
beforeEach(() => {
    user = userEvent.setup();
    onLogin = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (_url, { body }) => answer(JSON.parse(body))));
    render(<MemoryRouter><SocialLogin onLogin={onLogin} remember /></MemoryRouter>);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const signInWith = (provider) => user.click(screen.getByRole("button", { name: new RegExp(`with ${provider}`, "i") }));
const passwordField = () => screen.findByLabelText("Password");

describe.each(PROVIDERS)("joining a %s login to an account with a password", (provider, token) => {
    it("asks for the password and signs in once it is right", async () => {
        await signInWith(provider);
        await user.type(await passwordField(), `${RIGHT_PASSWORD}{Enter}`);
        await waitFor(() => expect(onLogin).toHaveBeenCalledOnce());
        const [first, second] = sent();
        expect(second).toEqual({ ...first, password: RIGHT_PASSWORD });
        expect(second).toMatchObject({ access_token: token, remember: true });
    });

    it("says so when the password is wrong, and lets the person try again", async () => {
        await signInWith(provider);
        await user.type(await passwordField(), "shortbow{Enter}");
        await screen.findByText("Incorrect password");
        expect(onLogin).not.toHaveBeenCalled();
        const field = await passwordField();
        await user.clear(field);
        await user.type(field, `${RIGHT_PASSWORD}{Enter}`);
        await waitFor(() => expect(onLogin).toHaveBeenCalledOnce());
    });
});

it("closes on cancel without signing in", async () => {
    await signInWith("Google");
    await passwordField();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByLabelText("Password")).toBeNull());
    expect(fetch).toHaveBeenCalledOnce();
    expect(onLogin).not.toHaveBeenCalled();
});

it("offers a password reset to someone who does not know the password", async () => {
    await signInWith("Google");
    await passwordField();
    expect(screen.getByRole("button", { name: /forgot password/i })).toBeTruthy();
});
