// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import LoginPage from "./LoginPage";

vi.mock("@react-oauth/google", () => ({
    useGoogleLogin: ({ onSuccess }) => () => onSuccess({ access_token: "google-token" }),
}));
vi.mock("../account/facebookToken", () => ({ facebookToken: async () => "facebook-token" }));

const WAYS_IN = {
    password: async (user) => {
        await user.type(screen.getByLabelText("Email"), "valeros@example.com");
        await user.type(screen.getByLabelText("Password"), "longsword");
        await user.click(screen.getByRole("button", { name: "Sign In" }));
    },
    Google: (user) => user.click(screen.getByRole("button", { name: /google/i })),
    Facebook: (user) => user.click(screen.getByRole("button", { name: /facebook/i })),
};

const rememberBox = () => screen.getByRole("checkbox", { name: /remember me/i });

async function rememberSent() {
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    return JSON.parse(fetch.mock.calls[0][1].body).remember;
}

beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true, accessToken: "token" })));
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe.each(Object.entries(WAYS_IN))("signing in with %s", (_name, signIn) => {
    it("asks to be remembered only once the box is ticked", async () => {
        const user = userEvent.setup();
        await user.click(rememberBox());
        await signIn(user);
        expect(await rememberSent()).toBe(true);
    });

    it("does not ask to be remembered while the box is left alone", async () => {
        await signIn(userEvent.setup());
        expect(await rememberSent()).toBe(false);
    });
});
