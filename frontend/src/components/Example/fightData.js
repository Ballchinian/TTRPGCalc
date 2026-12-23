import blankPicture from '../../images/characterImages/blank character.png';
import { buildConditionSource } from '../../utils/conditionSource';

//A finished fight written by hand, so a visitor can read one without an account or a server

const LIRIAN = { id: "example-lirian", name: "Lirian Vess", side: "hero" };
const BRANDT = { id: "example-brandt", name: "Brandt Ironhale", side: "hero" };
const WARCALLER = { id: "example-warcaller", name: "Ogre Warcaller", side: "foe" };
const SKELETON = { id: "example-skeleton", name: "Skeletal Champion", side: "foe" };

function character({ id, name, level, side, hp, currentHp, ac, dc = 0, perception, saves, str = 0, strHit = 0, dexHit = 0, classOption = null, resistances = [], effects = [] }) {
    return {
        id,
        sourceID: id + "-sheet",
        baseName: name,
        name,
        level,
        image: blankPicture,
        side,
        effects,
        offGuardSources: [],
        mapAttacks: 0,
        critSpec: false,
        actionsRemaining: [true, true, true],
        stats: {
            attributes: { ac, dc, hp, str, strHit, dexHit, resilient: 0 },
            saves,
            perception,
            skills: {},
            maxHealth: hp,
            currentHealth: currentHp,
        },
        resistances,
        weaknesses: [],
        immunities: [],
        classOption,
        resources: { focus: { max: 0, current: 0 }, slots: {} },
    };
}

const parties = {
    heroes: [
        character({
            ...LIRIAN, level: 5, hp: 68, currentHp: 36, ac: 21, dc: 21, perception: 11,
            saves: { fortitude: 9, reflex: 12, will: 14 },
            classOption: { feature: "bard", style: "", config: {} },
        }),
        character({
            ...BRANDT, level: 5, hp: 92, currentHp: 87, ac: 23, perception: 12,
            saves: { fortitude: 14, reflex: 11, will: 9 },
            str: 5, strHit: 14,
            classOption: { feature: "fighter", style: "", config: {} },
        }),
    ],
    foes: [
        character({
            ...WARCALLER, level: 5, hp: 58, currentHp: 0, ac: 21, perception: 10,
            saves: { fortitude: 14, reflex: 8, will: 9 },
            str: 6, strHit: 15,
            //Frightened has ticked itself off by round 3; sickened has no clock of its own
            effects: [{
                slug: "sickened", value: 1, description: "Sickened 1", duration: { type: "manual" },
                source: buildConditionSource("sickened", { actor: LIRIAN, round: 2, actionName: "Phantom Pain" }),
            }],
        }),
        character({
            ...SKELETON, level: 4, hp: 55, currentHp: 42, ac: 20, perception: 9,
            saves: { fortitude: 10, reflex: 12, will: 8 },
            str: 4, strHit: 13,
            resistances: [{ damageType: "slashing", value: 5 }],
        }),
    ],
};

//What one condition added to an attack, or took off it when negative
const effect = (condition, damage, castBy) => ({ condition, damage, castBy: castBy.name });
const byFear = (damage) => effect("frightened", damage, LIRIAN);
const byPhantomPain = (damage) => effect("sickened", damage, LIRIAN);
const byDemoralize = (damage) => effect("frightened", damage, BRANDT);

const act = (actor, action, target, { damage = 0, healing = 0, resisted = 0, ifOffGuard = 0, killed = false, effects = [] } = {}) =>
    ({ actor, action, target: target.name, damage, healing, resisted, ifOffGuard, killed, effects });

export const EXAMPLE_ROUNDS = [
    [
        act(LIRIAN, "Fear", WARCALLER),
        act(BRANDT, "Greatsword Strike", WARCALLER, { damage: 21, ifOffGuard: 5, effects: [byFear(4)] }),
        act(WARCALLER, "Ogre Hook", BRANDT, { damage: 12, ifOffGuard: 4, effects: [byFear(-3)] }),
        act(SKELETON, "Longsword Strike", LIRIAN, { damage: 9, ifOffGuard: 3 }),
    ],
    [
        act(LIRIAN, "Phantom Pain", WARCALLER, { damage: 14, effects: [byFear(2)] }),
        act(BRANDT, "Demoralize", SKELETON),
        act(BRANDT, "Greatsword Strike", SKELETON, { damage: 13, resisted: 5, ifOffGuard: 3, effects: [byDemoralize(2)] }),
        act(WARCALLER, "Ogre Hook", LIRIAN, { damage: 13, ifOffGuard: 4, effects: [byFear(-1), byPhantomPain(-1)] }),
        act(SKELETON, "Longsword Strike", BRANDT, { damage: 8, ifOffGuard: 3, effects: [byDemoralize(-2)] }),
    ],
    [
        act(LIRIAN, "Soothe", BRANDT, { healing: 15 }),
        act(BRANDT, "Greatsword Strike", WARCALLER, { damage: 23, ifOffGuard: 6, killed: true, effects: [byPhantomPain(3)] }),
        act(SKELETON, "Longsword Strike", LIRIAN, { damage: 10, ifOffGuard: 3 }),
    ],
];

const board = {
    parties,
    round: 4,
    initiative: {
        order: [
            { side: "hero", id: LIRIAN.id, sourceID: LIRIAN.id + "-sheet", name: LIRIAN.name, perception: 11, roll: 11, total: 22 },
            { side: "hero", id: BRANDT.id, sourceID: BRANDT.id + "-sheet", name: BRANDT.name, perception: 12, roll: 7, total: 19 },
            { side: "foe", id: WARCALLER.id, sourceID: WARCALLER.id + "-sheet", name: WARCALLER.name, perception: 10, roll: 4, total: 14 },
            { side: "foe", id: SKELETON.id, sourceID: SKELETON.id + "-sheet", name: SKELETON.name, perception: 9, roll: 2, total: 11 },
        ],
        turnIndex: 0,
    },
};

//A copy each time, so playing the loaded fight on never alters the example
export const exampleBoard = () => structuredClone(board);

export const EXAMPLE_BATTLE_NAME = "Ogre ambush: what the Fear was worth";

export const EXAMPLE_BATTLE_NOTES =
    "Three rounds of a level 5 party against an ogre and a skeleton, resolved on average dice. " +
    "Lirian opens with Fear, to see what one debuff is worth across a whole fight.";

export const EXAMPLE_BATTLE_TAGS = ["example", "fear", "level 5"];

export const EXAMPLE_HIGHLIGHTS = [
    {
        heading: "One Fear, followed round by round",
        body: "Lirian's Fear in round 1 added 6 damage to the attacks that followed it and took 4 off the Ogre's own, then wore off before round 3.",
    },
    {
        heading: "The same condition from two casters",
        body: "Brandt's Demoralize applies frightened as well, to the Skeleton. The table's frightened line adds the two together.",
    },
    {
        heading: "Damage that never reached anyone",
        body: "The Skeleton's resistance absorbed 5, and the party's debuffs cost the foes another 7 they would otherwise have dealt.",
    },
];
