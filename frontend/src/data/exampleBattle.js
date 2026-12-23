import blankPicture from '../images/characterImages/blank character.png';
import { aggregateTargets } from '../utils/buildRecapEntry';
import { ACTOR_ORIGIN } from './conditionOrigins';
import { RECAP_TOGGLE_DEFAULTS } from './recapViews';

/*
    A fight that has already happened, stored in the shape a saved battle is stored in, so the whole
    app can read it without an account and without a server.

    It exists because the point of this app is invisible from a blank board: a recap only says
    anything once somebody has spent three rounds resolving actions. Loading this puts a finished
    debuff experiment in front of a first-time visitor in one click.

    The fight is chosen to make the attribution work show: Lirian's Fear both adds damage to
    Brandt's Strikes and takes damage off the Ogre's, the same condition name is applied twice by
    two different combatants, and one instance is still paying out two rounds after it landed.

    Written at snapshot version 4. It is a recording, not live state, so it does not move to a newer
    version when the shape changes: bump SNAPSHOT_VERSION (snapshotMigration.js) and this stays where it
    is and gets migrated on load like any other battle saved that day.
*/
const EXAMPLE_SNAPSHOT_VERSION = 4;

const LIRIAN = { id: "example-lirian", name: "Lirian Vess", side: "hero" };
const BRANDT = { id: "example-brandt", name: "Brandt Ironhale", side: "hero" };
const WARCALLER = { id: "example-warcaller", name: "Ogre Warcaller", side: "foe" };
const SKELETON = { id: "example-skeleton", name: "Skeletal Champion", side: "foe" };

/*
    Fixed instance ids rather than minted ones. The recap keys attribution on these, so pinning them
    is what lets the example be exported, reloaded and compared like any other battle.
*/
const FEAR = "example-frightened-fear-r1";
const SICKENED = "example-sickened-phantom-r2";
const DEMORALIZE = "example-frightened-demoralize-r2";

/*
    The off-guard hypothesis as the resolver wrote it at the time. Duplicated from
    backend/modules/resolveActionHelper/counterfactuals.js rather than imported, the same way a real
    saved battle holds the label it was recorded under and never picks up a later rewording.
*/
const OFF_GUARD_CF = {
    key: "offGuard",
    label: "if off-guard",
    detail: "Flanked, feinted, or hit by anything else granting off-guard: -2 circumstance to AC.",
};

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

//A condition as it sits on a combatant, carrying the provenance the recap attributes damage on
const condition = (slug, value, description, instanceId, appliedBy, appliedRound, appliedByAction) => ({
    slug,
    value,
    description,
    duration: { type: "manual" },
    source: { instanceId, appliedBy, appliedRound, appliedByAction, origin: ACTOR_ORIGIN },
});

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
            effects: [condition("sickened", 1, "Sickened 1", SICKENED, LIRIAN, 2, "Phantom Pain")],
        }),
        character({
            ...SKELETON, level: 4, hp: 55, currentHp: 42, ac: 20, perception: 9,
            saves: { fortitude: 10, reflex: 12, will: 8 },
            str: 4, strHit: 13,
            resistances: [{ damageType: "slashing", value: 5 }],
        }),
    ],
};

//A condition application as the recap records it, on the entry that applied it
const applied = (targetName, conditionName, level, instanceId, appliedBy, appliedRound, appliedByAction) => ({
    targetName,
    conditionName,
    level,
    instanceId,
    appliedBy,
    appliedRound,
    appliedByAction,
    origin: ACTOR_ORIGIN,
});

//One condition's isolated share of a roll: positive when it added damage, negative when it took some off
const impact = (conditionName, damageGain, instanceId, appliedBy, appliedRound, appliedByAction, onName) => ({
    conditionName,
    damageGain,
    instanceId,
    appliedBy,
    appliedRound,
    appliedByAction,
    origin: ACTOR_ORIGIN,
    onName,
});

/*
    One recap target. Anything derived from something else is derived here rather than written out:
    damagePrevented.debuffs is the negative half of the per-condition impacts, exactly as
    buildRecapEntry computes it, so the two halves of a condition's worth cannot disagree.

    luckDelta is null rather than absent. Absent reads as a delta of nothing and would put a Session
    Luck line of +0 under a fight resolved on expected values.
*/
function target({
    name, damage = 0, healing = 0, killed = false, avgOutcomeKey = undefined,
    conditionImpacts = [], perConditionImpacts = [], counterfactualImpacts = [],
    resistance = 0, dmgModifierInfo = [], thresholds = null, mapPenalty = 0, offGuardBenefit = 0,
}) {
    return {
        name,
        damageTaken: damage,
        healingReceived: healing,
        wasKilled: killed,
        conditionImpacts,
        counterfactualImpacts,
        perConditionImpacts,
        augmentImpacts: [],
        avgOutcomeKey,
        thresholds,
        offGuardBenefit,
        mapPenalty,
        diceTooltip: null,
        healingTooltip: null,
        dmgModifierInfo,
        damagePrevented: {
            resistance,
            immunity: 0,
            tempHP: 0,
            debuffs: perConditionImpacts.filter(i => i.damageGain < 0).reduce((sum, i) => sum + -i.damageGain, 0),
        },
        damageAddedByWeakness: 0,
        luckDelta: null,
        healingLuckDelta: null,
    };
}

//One resolved action, with its totals aggregated the way a live resolution aggregates them
function entry(actor, actionName, targets, { conditionsApplied = [], actorEffects = [] } = {}) {
    return {
        actorId: actor.id,
        actorName: actor.name,
        actorSide: actor.side,
        actionName,
        actorEffects,
        targets,
        ...aggregateTargets(targets),
        critSpecImpacts: [],
        conditionsApplied,
        actionId: actor.id + "-" + actionName,
        diceMode: "avg",
    };
}

const offGuardWouldHaveAdded = (targetName, actorName, damageGain, hitMultiplier) => ({
    targetId: null,
    targetName,
    actorName,
    ...OFF_GUARD_CF,
    hitMultiplier,
    damageGain,
});

/*
    Three rounds, in initiative order every round: Lirian, Brandt, the Ogre, the Skeleton.

    Frightened steps down at the end of each creature's own turn, so the Fear that lands at 2 in
    round 1 is worth less in round 2 and gone by round 3. Sickened has no clock, which is why it is still paying out
    on the killing blow.
*/
const recap = {
    1: [
        entry(LIRIAN, "Fear", [
            target({ name: WARCALLER.name, avgOutcomeKey: "failure" }),
        ], {
            conditionsApplied: [applied(WARCALLER.name, "frightened", 2, FEAR, LIRIAN, 1, "Fear")],
        }),

        entry(BRANDT, "Greatsword Strike", [
            target({
                name: WARCALLER.name,
                damage: 21,
                avgOutcomeKey: "success",
                thresholds: { cf: -5, f: 4, s: 5, cs: 15 },
                offGuardBenefit: 2,
                conditionImpacts: [{
                    targetId: WARCALLER.id, targetName: WARCALLER.name, actorName: BRANDT.name,
                    actorConditions: [], targetConditions: ["frightened 2"],
                    actorArrow: "↑", targetArrow: "↑",
                    hitMultiplier: 1.14, damageGain: 4,
                }],
                perConditionImpacts: [impact("frightened", 4, FEAR, LIRIAN, 1, "Fear", WARCALLER.name)],
                counterfactualImpacts: [offGuardWouldHaveAdded(WARCALLER.name, BRANDT.name, 5, 1.11)],
            }),
        ]),

        entry(WARCALLER, "Ogre Hook", [
            target({
                name: BRANDT.name,
                damage: 12,
                avgOutcomeKey: "success",
                thresholds: { cf: -1, f: 8, s: 9, cs: 19 },
                offGuardBenefit: 2,
                conditionImpacts: [{
                    targetId: BRANDT.id, targetName: BRANDT.name, actorName: WARCALLER.name,
                    actorConditions: ["frightened 2"], targetConditions: [],
                    actorArrow: "↓", targetArrow: "↑",
                    hitMultiplier: 0.86, damageGain: -3,
                }],
                perConditionImpacts: [impact("frightened", -3, FEAR, LIRIAN, 1, "Fear", WARCALLER.name)],
                counterfactualImpacts: [offGuardWouldHaveAdded(BRANDT.name, WARCALLER.name, 4, 1.12)],
            }),
        ], { actorEffects: [{ slug: "frightened", value: 2 }] }),

        entry(SKELETON, "Longsword Strike", [
            target({
                name: LIRIAN.name,
                damage: 9,
                avgOutcomeKey: "success",
                thresholds: { cf: -2, f: 7, s: 8, cs: 18 },
                offGuardBenefit: 2,
                counterfactualImpacts: [offGuardWouldHaveAdded(LIRIAN.name, SKELETON.name, 3, 1.13)],
            }),
        ]),
    ],

    2: [
        entry(LIRIAN, "Phantom Pain", [
            target({
                name: WARCALLER.name,
                damage: 14,
                avgOutcomeKey: "failure",
                conditionImpacts: [{
                    targetId: WARCALLER.id, targetName: WARCALLER.name, actorName: LIRIAN.name,
                    actorConditions: [], targetConditions: ["frightened"],
                    actorArrow: "↑", targetArrow: "↑",
                    hitMultiplier: 1.09, damageGain: 2,
                }],
                perConditionImpacts: [impact("frightened", 2, FEAR, LIRIAN, 1, "Fear", WARCALLER.name)],
            }),
        ], {
            conditionsApplied: [applied(WARCALLER.name, "sickened", 1, SICKENED, LIRIAN, 2, "Phantom Pain")],
        }),

        entry(BRANDT, "Demoralize", [
            target({ name: SKELETON.name, avgOutcomeKey: "success" }),
        ], {
            conditionsApplied: [applied(SKELETON.name, "frightened", 1, DEMORALIZE, BRANDT, 2, "Demoralize")],
        }),

        entry(BRANDT, "Greatsword Strike", [
            target({
                name: SKELETON.name,
                damage: 13,
                avgOutcomeKey: "success",
                thresholds: { cf: 0, f: 9, s: 10, cs: 20 },
                mapPenalty: 5,
                offGuardBenefit: 2,
                resistance: 5,
                dmgModifierInfo: [{ damageType: "slashing", mods: [{ kind: "resistance", delta: -5 }] }],
                conditionImpacts: [{
                    targetId: SKELETON.id, targetName: SKELETON.name, actorName: BRANDT.name,
                    actorConditions: [], targetConditions: ["frightened"],
                    actorArrow: "↑", targetArrow: "↑",
                    hitMultiplier: 1.07, damageGain: 2,
                }],
                perConditionImpacts: [impact("frightened", 2, DEMORALIZE, BRANDT, 2, "Demoralize", SKELETON.name)],
                counterfactualImpacts: [offGuardWouldHaveAdded(SKELETON.name, BRANDT.name, 3, 1.09)],
            }),
        ]),

        entry(WARCALLER, "Ogre Hook", [
            target({
                name: LIRIAN.name,
                damage: 13,
                avgOutcomeKey: "success",
                thresholds: { cf: -1, f: 8, s: 9, cs: 19 },
                offGuardBenefit: 2,
                conditionImpacts: [{
                    targetId: LIRIAN.id, targetName: LIRIAN.name, actorName: WARCALLER.name,
                    actorConditions: ["frightened", "sickened"], targetConditions: [],
                    actorArrow: "↓", targetArrow: "↑",
                    hitMultiplier: 0.91, damageGain: -2,
                }],
                perConditionImpacts: [
                    impact("frightened", -1, FEAR, LIRIAN, 1, "Fear", WARCALLER.name),
                    impact("sickened", -1, SICKENED, LIRIAN, 2, "Phantom Pain", WARCALLER.name),
                ],
                counterfactualImpacts: [offGuardWouldHaveAdded(LIRIAN.name, WARCALLER.name, 4, 1.12)],
            }),
        ], { actorEffects: [{ slug: "frightened", value: 1 }, { slug: "sickened", value: 1 }] }),

        entry(SKELETON, "Longsword Strike", [
            target({
                name: BRANDT.name,
                damage: 8,
                avgOutcomeKey: "failure",
                thresholds: { cf: 1, f: 10, s: 11, cs: 21 },
                offGuardBenefit: 2,
                conditionImpacts: [{
                    targetId: BRANDT.id, targetName: BRANDT.name, actorName: SKELETON.name,
                    actorConditions: ["frightened"], targetConditions: [],
                    actorArrow: "↓", targetArrow: "↑",
                    hitMultiplier: 0.92, damageGain: -2,
                }],
                perConditionImpacts: [impact("frightened", -2, DEMORALIZE, BRANDT, 2, "Demoralize", SKELETON.name)],
                counterfactualImpacts: [offGuardWouldHaveAdded(BRANDT.name, SKELETON.name, 3, 1.1)],
            }),
        ], { actorEffects: [{ slug: "frightened", value: 1 }] }),
    ],

    3: [
        entry(LIRIAN, "Soothe", [
            target({ name: BRANDT.name, healing: 15 }),
        ]),

        entry(BRANDT, "Greatsword Strike", [
            target({
                name: WARCALLER.name,
                damage: 23,
                killed: true,
                avgOutcomeKey: "success",
                thresholds: { cf: -4, f: 5, s: 6, cs: 16 },
                offGuardBenefit: 2,
                conditionImpacts: [{
                    targetId: WARCALLER.id, targetName: WARCALLER.name, actorName: BRANDT.name,
                    actorConditions: [], targetConditions: ["sickened"],
                    actorArrow: "↑", targetArrow: "↑",
                    hitMultiplier: 1.08, damageGain: 3,
                }],
                perConditionImpacts: [impact("sickened", 3, SICKENED, LIRIAN, 2, "Phantom Pain", WARCALLER.name)],
                counterfactualImpacts: [offGuardWouldHaveAdded(WARCALLER.name, BRANDT.name, 6, 1.11)],
            }),
        ]),

        entry(SKELETON, "Longsword Strike", [
            target({
                name: LIRIAN.name,
                damage: 10,
                avgOutcomeKey: "success",
                thresholds: { cf: -2, f: 7, s: 8, cs: 18 },
                offGuardBenefit: 2,
                counterfactualImpacts: [offGuardWouldHaveAdded(LIRIAN.name, SKELETON.name, 3, 1.13)],
            }),
        ]),
    ],
};

const snapshot = {
    schemaVersion: EXAMPLE_SNAPSHOT_VERSION,
    battle: {
        parties,
        target: { activeActor: null, selectedTargetCharacters: [] },
        action: { selected: "", selectedType: "", targetType: "" },
        settings: {
            //Expected values, so every figure is a share of a total and the percentages hold
            diceMode: "avg",
            autoActions: true,
            autoMAP: true,
            autoDecrementConditions: true,
            ignoreHP: false,
            capOverkill: false,
            compactCards: false,
            recapToggles: { ...RECAP_TOGGLE_DEFAULTS },
        },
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
    },
    recap,
};

export const EXAMPLE_BATTLE_NAME = "Ogre ambush: what the Fear was worth";

export const EXAMPLE_BATTLE_NOTES =
    "Three rounds of a level 5 party against an ogre and a skeleton, resolved on expected values. " +
    "Lirian opens with Fear, to see what one debuff is worth across a whole fight.";

export const EXAMPLE_BATTLE_TAGS = ["example", "fear", "level 5"];

/*
    A fresh copy every call. The snapshot is loaded straight into the live stores, which then mutate
    it, so handing out the module's own object would leave the example altered for the rest of the
    session.
*/
export const exampleSnapshot = () => JSON.parse(JSON.stringify(snapshot));

/*
    What to look at, in the order the recap makes it visible. Shown beside the example rather than
    left for the reader to find: the numbers only become interesting once something says which of
    them are the point.
*/
export const EXAMPLE_HIGHLIGHTS = [
    {
        heading: "One Fear, followed round by round",
        body: "Lirian's Fear in round 1 added 6 damage to the attacks that followed it and took 4 off the Ogre's own, then ticked itself away before round 3. The recap can say that because the condition records who applied it, in which round, and with which action.",
    },
    {
        heading: "The same condition from two casters, kept apart",
        body: "Brandt's Demoralize applies frightened as well. Attribution keys on the application rather than the condition name, so the Fear and the Demoralize never pool into one number.",
    },
    {
        heading: "Damage that never reached anyone",
        body: "The Skeleton's resistance absorbed 5, and the party's debuffs cost the foes another 7 they would otherwise have dealt. Both are counted, so a debuff build is measured on what it removed as well as what it added.",
    },
    {
        heading: "What one more debuff would have been worth",
        body: "Every attack is also costed as though the target had been off-guard, so 'was that worth an action' has a number behind it instead of an opinion.",
    },
];
