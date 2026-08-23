/*
    Seeded dice for the encounter engine.

    Two properties are wanted and one global sequence cannot give both: a run has to reproduce, and two
    runs being compared have to be able to share dice. The moment two arms of a comparison consume a
    different number of draws, which is the entire point of an ablation, a single sequence is
    misaligned from that point on and the pairing is gone.

    So a stream is addressed rather than drawn in order. Its address is the seed, the run, the round,
    the slot and what is being rolled, and the counter lives inside the address, which bounds the
    damage of a divergence to the round and the purpose it happened in.

    Nothing here is reached in live play: every consumer defaults to Math.random and only the loop
    passes an rng in.
*/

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

//sfc32: small state, fast, and far better distributed than anything a die needs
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

/*
    The purposes, which are not a tidy-up: they are what decides whether pairing works. If a
    Demoralize's Intimidation check drew on the same stream as a Strike's attack roll, removing the
    Demoralize would shift every attack roll after it, and the ablation the split exists for would be
    measuring its own noise. So the taxonomy is set by what an ablation removes, and a save is drawn on
    the stream of the creature rolling it rather than the one who forced it.
*/
export const PURPOSES = Object.freeze({
    ATTACK: "attack",
    SPELL_ATTACK: "spellAttack",
    SKILL: "skill",
    SAVE: "save",
    DAMAGE: "damage",
    FLAT_CHECK: "flatCheck",
    RECOVERY: "recovery",
    CRIT_SPEC: "critSpec",
    INITIATIVE: "initiative",
    TARGET_PICK: "targetPick",
    ASSUMPTION: "assumption",
});

/*
    Which slot a creature stands in, which is the half of the address that lets a class comparison
    pair at all: a swashbuckler and a fighter in the same slot have different creature ids, and
    addressing by the id hands the two arms unrelated dice. Live play has no slots, so a creature
    addresses itself.
*/
export const slotOf = (combatant) => combatant?.slotId ?? combatant?.id ?? "unknown";

//The streams for one round. Rebuilt by endRound, so a divergence cannot reach across a round boundary.
export function roundStreams(seed, runIndex, round) {
    const made = new Map();
    return {
        seed, runIndex, round,
        for(slotId, purpose) {
            const key = `${slotId}|${purpose}`;
            let stream = made.get(key);
            if (!stream) {
                const [a, b, c, d] = cyrb128(`${seed}|${runIndex}|${round}|${key}`);
                const next = sfc32(a, b, c, d);
                stream = {
                    next,
                    int: (faces) => Math.floor(next() * faces) + 1,
                    d20: () => Math.floor(next() * 20) + 1,
                };
                made.set(key, stream);
            }
            return stream;
        },
    };
}
