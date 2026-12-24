import { BRANDT, LIRIAN, SKELETON, WARCALLER, type Fighter } from "./exampleFight";

interface ConditionWorth {
    condition: string;
    damage: number;
    castBy: string;
}

interface ActionResult {
    damage: number;
    healing: number;
    resisted: number;
    ifOffGuard: number;
    killed: boolean;
    effects: ConditionWorth[];
}

export interface FightAction extends ActionResult {
    actor: Fighter;
    action: string;
    target: string;
}

const effect = (condition: string, damage: number, castBy: Fighter): ConditionWorth => ({ condition, damage, castBy: castBy.name });
const byFear = (damage: number) => effect("frightened", damage, LIRIAN);
const byPhantomPain = (damage: number) => effect("sickened", damage, LIRIAN);
const byDemoralize = (damage: number) => effect("frightened", damage, BRANDT);

const act = (
    actor: Fighter, action: string, target: Fighter,
    { damage = 0, healing = 0, resisted = 0, ifOffGuard = 0, killed = false, effects = [] }: Partial<ActionResult> = {},
): FightAction => ({ actor, action, target: target.name, damage, healing, resisted, ifOffGuard, killed, effects });

export const EXAMPLE_ROUNDS: FightAction[][] = [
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
