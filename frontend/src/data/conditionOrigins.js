/*
    Where a condition came from when no resolved action applied it.

    The distinction the recap needs is whether a player made it happen. Flanking and cover cost
    nobody an action, so the damage they enable belongs to no combatant and crediting one would
    overstate that player's contribution; before this list existed they all fell into the same "no
    recorded source" heap as conditions applied by hand for no stated reason, which is what made the
    source chart dishonest. Aid is deliberately not here: it is a combatant doing something, and is
    recorded by naming them as the applier.
*/

//Applied by a combatant, whether the app resolved the action or the player named them afterwards
export const ACTOR_ORIGIN = "actor";

//Nothing said about where it came from, which is what a hand application defaults to
export const UNRECORDED_ORIGIN = "unrecorded";

export const NEUTRAL_ORIGINS = [
    {
        id: "flanking",
        label: "Flanking",
        detail: "Two creatures on opposite sides of the target. Positioning rather than an action, so nobody is credited with what it enabled.",
    },
    {
        id: "cover",
        label: "Cover or concealment",
        detail: "Something on the battlefield rather than anyone's turn.",
    },
    {
        id: "terrain",
        label: "Terrain or hazard",
        detail: "The environment acting on its own: difficult ground, a trap, a spreading fire.",
    },
    {
        id: "other",
        label: "Other neutral source",
        detail: "Nobody's turn caused it, but none of the above fits.",
    },
];

export const neutralOrigin = (id) => NEUTRAL_ORIGINS.find(o => o.id === id) ?? null;

//What to call a source that credits nobody. Used wherever the recap groups unattributed damage.
export const UNRECORDED_LABEL = "No recorded source";

export function originLabel(origin) {
    if (!origin || origin === UNRECORDED_ORIGIN || origin === ACTOR_ORIGIN) return UNRECORDED_LABEL;
    return neutralOrigin(origin)?.label ?? UNRECORDED_LABEL;
}
