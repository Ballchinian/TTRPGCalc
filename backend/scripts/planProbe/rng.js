/*
    Seeded dice for the probe, swapped in for Math.random at start-up.

    Deliberately crude. The real threading (options.rng through resolveActionHelper, diceUtils and
    formatAction) is phase 1, and doing it here would be phase 1 written twice and thrown away. What
    this buys is the two things phase 0 cannot report without: a run that reproduces, and common
    random numbers between two arms of the same comparison.

    A stream is addressed by (seed, runIndex, round, actorId, actionIndex) rather than drawn from one
    global sequence, so an arm that spends an action differently only loses alignment for that action
    instead of for every draw after it. Within one address the d20 and the damage dice share a stream,
    which a miss desynchronises; that is the approximation, and it is bounded to the one action.
*/

const realRandom = Math.random;

//Four 32 bit words from the address string
function cyrb128(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
        const k = str.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

//Small-state generator, returns a float in [0, 1)
function sfc32(a, b, c, d) {
    return function () {
        a |= 0; b |= 0; c |= 0; d |= 0;
        const t = (((a + b) | 0) + d) | 0;
        d = (d + 1) | 0;
        a = b ^ (b >>> 9);
        b = (c + (c << 3)) | 0;
        c = (c << 21) | (c >>> 11);
        c = (c + t) | 0;
        return (t >>> 0) / 4294967296;
    };
}

export function streamFor(address) {
    const [a, b, c, d] = cyrb128(String(address));
    return sfc32(a, b, c, d);
}

//Whatever Math.random reads from right now. Swapped per action by withStream.
let current = streamFor("unaddressed");

export function installSeededRandom() {
    Math.random = () => current();
}

export function restoreRandom() {
    Math.random = realRandom;
}

//Runs fn with every Math.random inside it drawn from the stream at this address
export function withStream(address, fn) {
    const previous = current;
    current = streamFor(address);
    try {
        return fn();
    } finally {
        current = previous;
    }
}

//A single draw off an address, for the things the probe rolls itself (assumptions, initiative)
export function drawAt(address) {
    return streamFor(address)();
}
