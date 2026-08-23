/*
    What a cast spends and what is left of it, re-exported from the server's copy.

    It was a hand-kept mirror until the turn machinery moved, held together by a parity test. Once the
    store could import across the two build roots there was no reason for a second copy at all, so this
    is the one file both sides read. Everything about it, including why the pool is per rank and why an
    untracked pool never blocks a cast, is documented there.
*/
export * from "../../../backend/utility/resources.js";
