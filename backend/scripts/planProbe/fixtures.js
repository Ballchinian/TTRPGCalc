/*
    Two level 4 heroes, one level 4 foe, and the weapons they swing. Plain objects in the shape the
    battle store persists and the resolver reads, so nothing here needs a database.

    The foe's numbers stand in for the moderate level 4 row of the PF2e creature building table.
    They are close rather than checked, and phase 0 does not need them exact: it is asking whether an
    effect is worth two percent or twenty, and a point of AC does not move that answer. Anything that
    survives into phase 9's shipped presets gets read off the table properly first.

    The heroes are competent rather than optimised: a level 4 character with a +1 striking weapon and
    an 18 in its attacking ability, which is what most level 4 characters are.
*/

const HERO_TEMPLATE = {
    side: "hero",
    //Both heroes stand in the same slot, which is what a class comparison holds still (planMode 8)
    slotId: "striker",
    level: 4,
    effects: [],
    immunities: [],
    resistances: [],
    weaknesses: [],
    mapAttacks: 0,
    spentRiders: [],
    offGuardSources: [],
};

export const swashbuckler = () => ({
    ...HERO_TEMPLATE,
    id: "hero-swash",
    sourceID: "src-swash",
    name: "Swashbuckler",
    //Braggart, so Demoralize is its own panache engine as well as Tumble Through
    classOption: {
        feature: "swashbuckler",
        style: "braggart",
        config: { preciseStrike: 2, finisherDice: { numRolled: 2, diceRolled: 6 } },
    },
    stats: {
        attributes: { ac: 21, dc: 20, hp: 52, str: 2, strHit: 8, dexHit: 10 },
        saves: { fortitude: 9, reflex: 12, will: 9 },
        perception: 9,
        skills: { acrobatics: 12, athletics: 8, intimidation: 12 },
        currentHealth: 52,
        maxHealth: 52,
        tempHP: 0,
    },
});

export const fighter = () => ({
    ...HERO_TEMPLATE,
    id: "hero-fighter",
    sourceID: "src-fighter",
    name: "Fighter",
    classOption: {
        feature: "fighter",
        config: { powerAttackDice: { numRolled: 1, diceRolled: 8 } },
    },
    stats: {
        //Expert in weapons from level 1, which is the whole of what a fighter is
        attributes: { ac: 22, dc: 20, hp: 56, str: 4, strHit: 12, dexHit: 7 },
        saves: { fortitude: 12, reflex: 9, will: 9 },
        perception: 9,
        skills: { acrobatics: 5, athletics: 12, intimidation: 10 },
        currentHealth: 56,
        maxHealth: 56,
        tempHP: 0,
    },
});

export const moderateFoe = () => ({
    id: "foe-1",
    sourceID: "src-foe-1",
    side: "foe",
    slotId: "foe-1",
    name: "Moderate level 4 creature",
    level: 4,
    classOption: null,
    effects: [],
    immunities: [],
    resistances: [],
    weaknesses: [],
    mapAttacks: 0,
    spentRiders: [],
    offGuardSources: [],
    stats: {
        attributes: { ac: 21, dc: 20, hp: 60, str: 5, strHit: 12, dexHit: 10 },
        saves: { fortitude: 11, reflex: 10, will: 8 },
        perception: 10,
        skills: { acrobatics: 8, athletics: 11, intimidation: 8 },
        currentHealth: 60,
        maxHealth: 60,
        tempHP: 0,
    },
});

/*
    Weapons as the resolver reads them: a DB action document without the database. `striking` is the
    rune's extra die and `potency` the rune's attack bonus, both of which a level 4 character has.
*/
const weaponBase = {
    type: "roll",
    category: "weapon",
    targetType: "single",
    check: { actorStat: "strHit", targetStat: "ac" },
};

const damageOutcomes = (damageType, numRolled, diceRolled) => ({
    criticalSuccess: { text: "", effects: [{ type: "damage", damageType, number: { numRolled, diceRolled, modifier: 0 }, multiplier: 2 }] },
    success: { text: "", effects: [{ type: "damage", damageType, number: { numRolled, diceRolled, modifier: 0 }, multiplier: 1 }] },
    failure: { text: "", effects: [] },
    criticalFailure: { text: "", effects: [] },
});

export const WEAPONS = {
    Rapier: {
        ...weaponBase,
        _id: "wpn-rapier",
        name: "Rapier",
        group: "sword",
        striking: 1,
        potency: 1,
        traits: [{ name: "attack" }, { name: "finesse" }, { name: "deadly", data: { die: "d8" } }],
        outcomes: damageOutcomes("piercing", 1, 6),
    },
    Longsword: {
        ...weaponBase,
        _id: "wpn-longsword",
        name: "Longsword",
        group: "sword",
        striking: 1,
        potency: 1,
        traits: [{ name: "attack" }],
        outcomes: damageOutcomes("slashing", 1, 8),
    },
    //The foe's attack. Str 5 rides onto the damage the same way a hero's does.
    Claw: {
        ...weaponBase,
        _id: "wpn-claw",
        name: "Claw",
        group: "brawling",
        striking: 0,
        potency: 0,
        traits: [{ name: "attack" }],
        outcomes: damageOutcomes("slashing", 2, 6),
    },
};

/*
    Plans, in the Line shape from planModeDesign.md D2, hardcoded rather than authored. Writing them
    out is the first test the shape gets: anything the probe needs and the shape has not got is a
    finding, and two of them are recorded in the probe's own comments (endsTurn, actionsLeftAtMost).
*/

const strike = (id, weapon, rider, extra = {}) => ({
    id,
    action: { name: weapon, type: "weapon" },
    targeting: "lowestHP",
    answers: rider ? { strikeRider: { optionId: rider } } : {},
    when: [],
    once: null,
    pin: null,
    onIllegal: "skip",
    ...extra,
});

export const SWASH_PLAN = {
    lines: [
        {
            id: "swash-demoralize",
            action: { name: "Demoralize", type: "global_action" },
            targeting: "lowestHP",
            answers: {},
            //Re-frightening a creature that is already frightened wastes the action, which is the
            //whole argument for a state gate over "Demoralize on turn 1"
            when: [{ subject: "target", test: "lacksCondition", arg: "frightened" }],
            /*
                PF2e makes a target temporarily immune to your Demoralize for ten minutes, which the
                engine has as description text and nothing else (modules/actions/demoralize.js). In a
                fight that means once, and `once` is the only thing in the plan language that can say
                so. The flag planMode 13.3 conceded reluctantly turns out to be the only way to write
                a rule the engine does not hold.
            */
            once: "perEncounter", pin: null, onIllegal: "skip",
        },
        {
            id: "swash-tumble",
            action: { name: "Tumble Through", type: "global_action" },
            targeting: "lowestHP",
            answers: {},
            when: [{ subject: "self", test: "lacksCondition", arg: "panache" }],
            once: null, pin: null, onIllegal: "skip",
        },
        /*
            The finisher ends the turn (PF2e finisher trait), which nothing in the engine models and
            no field on the Line can say. `endsTurn` is the probe's stand-in and is a phase 0 finding:
            either the action registry declares it or the Line needs the field.

            `actionsLeftAtMost` is the second finding. planMode's clause list has no test for the
            action economy, and a finisher plan is unwritable without one: spending panache on the
            first action of a turn throws the other two away.
        */
        {
            id: "swash-finisher",
            action: { name: "Rapier", type: "weapon" },
            targeting: "lowestHP",
            answers: { strikeRider: { optionId: "finisher" } },
            when: [
                { subject: "self", test: "hasCondition", arg: "panache" },
                { subject: "self", test: "actionsLeftAtMost", value: 1 },
            ],
            once: null, pin: null, onIllegal: "skip",
            endsTurn: true,
        },
        strike("swash-precise", "Rapier", "preciseStrike", {
            when: [{ subject: "self", test: "hasCondition", arg: "panache" }],
        }),
        strike("swash-strike", "Rapier", null),
    ],
};

export const FIGHTER_PLAN = {
    lines: [
        strike("fighter-vicious", "Longsword", "powerAttack", {
            when: [{ subject: "self", test: "mapIndexIs", value: 0 }],
            once: "perTurn",
        }),
        strike("fighter-strike", "Longsword", null),
    ],
};

//The fear question's base arm. The fighter demoralizes rather than the swashbuckler, so removing the
//line prices fear on its own instead of pricing the panache it would also have granted a braggart.
export const FIGHTER_FEAR_PLAN = {
    lines: [
        {
            id: "fear-demoralize",
            action: { name: "Demoralize", type: "global_action" },
            targeting: "lowestHP",
            answers: {},
            when: [{ subject: "target", test: "lacksCondition", arg: "frightened" }],
            //Temporary immunity, the same way the swashbuckler's line carries it
            once: "perEncounter", pin: null, onIllegal: "skip",
        },
        ...FIGHTER_PLAN.lines,
    ],
};

/*
    The same plan with the temporary immunity taken off, which is what the engine actually implements
    today. Kept as its own arm because the difference between the two is the probe's largest finding:
    an unimplemented rule does not make the answer slightly wrong, it changes its sign.
*/
export const FIGHTER_FEAR_SPAM_PLAN = {
    lines: FIGHTER_FEAR_PLAN.lines.map(l => l.id === "fear-demoralize" ? { ...l, once: null } : l),
};

export const FOE_PLAN = {
    lines: [strike("foe-strike", "Claw", null, { targeting: "lowestHP" })],
};

//Removes one line by id, which is planMode's `remove` ablation arm: the list fills the action itself
export const withoutLine = (plan, lineId) => ({ lines: plan.lines.filter(l => l.id !== lineId) });
