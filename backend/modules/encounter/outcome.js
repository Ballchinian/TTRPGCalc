/*
    When a creature stops fighting and when a fight stops.

    Nothing in the app has ever answered either. A creature at zero hit points keeps taking turns:
    `dying` is applied by hand and says so in its own description, and `wasKilled` is a recap flag
    derived from the hit point crossing rather than a state anything reads back. Live that is correct,
    because a person sees the zero and stops. In a loop nobody sees it, so every run carries on
    swinging with the dead and every number downstream is wrong in the direction that flatters whoever
    died first.

    Rounds to kill, damage taken and how often the party wins are the answers to the fear question and
    to both build questions, and none of them exists until a run knows how to stop.
*/

export const OUT_RULES = Object.freeze({
    //Out of the fight at zero, which is what a person at the table does
    ZERO_HP: "zeroHP",
    //Out only once dying, for anyone who wants the recovery checks modelled
    DYING: "dying",
});

//Dying 4 is death (see modules/effects/dying.js)
const DYING_OUT = 4;

const valueOf = (combatant, slug) => (combatant?.effects ?? []).find(e => e.slug === slug)?.value ?? 0;

export function isOut(combatant, outRule = OUT_RULES.ZERO_HP) {
    if (!combatant) return true;
    const hp = combatant.stats?.currentHealth ?? 0;
    if (outRule === OUT_RULES.DYING) {
        //Unconscious is out whether or not the dying value has been tracked
        if (valueOf(combatant, "dying") >= DYING_OUT) return true;
        return (combatant.effects ?? []).some(e => e.slug === "unconscious");
    }
    return hp <= 0;
}

export const standing = (combatants, side, outRule) =>
    combatants.filter(c => c.side === side && !isOut(c, outRule));

export const sideIsOut = (combatants, side, outRule) => standing(combatants, side, outRule).length === 0;

//One side entirely out. A fight with nobody left on either side is over too, not a draw to keep playing.
export const isOver = (combatants, outRule = OUT_RULES.ZERO_HP) =>
    sideIsOut(combatants, "hero", outRule) || sideIsOut(combatants, "foe", outRule);

/*
    What a finished run is called. A run that reaches the cap is unfinished and counted separately,
    because averaging it in as a loss is a lie about a fight that was still going.
*/
export function outcomeOf({ combatants, round, roundCap, outRule = OUT_RULES.ZERO_HP }) {
    const heroesOut = sideIsOut(combatants, "hero", outRule);
    const foesOut = sideIsOut(combatants, "foe", outRule);
    if (foesOut && !heroesOut) return "heroesWin";
    if (heroesOut && !foesOut) return "foesWin";
    //Both sides down in the same exchange is not a win for anyone
    if (heroesOut && foesOut) return "mutualDefeat";
    return round > roundCap ? "unfinished" : "ongoing";
}
