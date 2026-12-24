import blankPicture from "../../images/characterImages/blank character.png";
import { createResourcePool, type StoredResources } from "../../../../backend/utility/resources.ts";
import type { ClassOption } from "../../../../backend/types/classFeature.ts";
import type { Combatant, DamageAdjustment } from "../../../../backend/types/combatant.ts";
import type { Side } from "../../../../backend/types/condition.ts";
import type { Save } from "../../../../backend/types/stats.ts";
import type { BattleState } from "../../store/battle/battleState";
import type { PickedOption } from "../../store/worthStore";
import type { BattleSession } from "../../utils/battleSession";

export interface Fighter {
    id: string;
    name: string;
    side: Side;
}

interface FighterSheet extends Fighter {
    level: number;
    hp: number;
    ac: number;
    dc?: number;
    perception: number;
    saves: Record<Save, number>;
    str?: number;
    strHit?: number;
    classOption?: ClassOption | null;
    resistances?: DamageAdjustment[];
    spells?: StoredResources;
}

export const LIRIAN: Fighter = { id: "example-lirian", name: "Lirian Vess", side: "hero" };
export const BRANDT: Fighter = { id: "example-brandt", name: "Brandt Ironhale", side: "hero" };
export const WARCALLER: Fighter = { id: "example-warcaller", name: "Ogre Warcaller", side: "foe" };
export const SKELETON: Fighter = { id: "example-skeleton", name: "Skeletal Champion", side: "foe" };

const sheetOf = ({ id }: Pick<Fighter, "id">) => `${id}-sheet`;

function character({
    id, name, level, side, hp, ac, dc = 0, perception, saves, str = 0, strHit = 0, classOption = null, resistances = [], spells,
}: FighterSheet): Combatant {
    return {
        id,
        sourceID: sheetOf({ id }),
        baseName: name,
        name,
        level,
        image: blankPicture,
        side,
        effects: [],
        offGuardSources: [],
        mapAttacks: 0,
        spentRiders: [],
        turnEndedRound: null,
        critSpec: false,
        actionsRemaining: [true, true, true],
        stats: {
            attributes: { ac, dc, hp, str, strHit, dexHit: 0, resilient: 0 },
            saves,
            perception,
            skills: {},
            maxHealth: hp,
            currentHealth: hp,
        },
        resistances,
        weaknesses: [],
        immunities: [],
        classOption,
        resources: createResourcePool(spells),
    };
}

const initiativeOf = (fighter: Fighter, perception: number, roll: number) =>
    ({ ...fighter, sourceID: sheetOf(fighter), perception, roll, total: perception + roll });

const board: Pick<BattleState, "parties" | "round" | "initiative"> = {
    parties: {
        heroes: [
            character({
                ...LIRIAN, level: 5, hp: 48, ac: 21, dc: 21, perception: 11,
                saves: { fortitude: 9, reflex: 12, will: 14 },
                classOption: { feature: "wizard", style: "", config: {} },
                spells: { spellSlots: [{ rank: 1, slots: 3 }, { rank: 2, slots: 3 }, { rank: 3, slots: 2 }] },
            }),
            character({
                ...BRANDT, level: 5, hp: 78, ac: 23, perception: 12,
                saves: { fortitude: 14, reflex: 11, will: 9 },
                str: 4, strHit: 15,
                classOption: { feature: "fighter", style: "", config: {} },
            }),
        ],
        foes: [
            character({
                ...WARCALLER, level: 5, hp: 58, ac: 21, perception: 10,
                saves: { fortitude: 14, reflex: 8, will: 9 },
                str: 6, strHit: 15,
            }),
            character({
                ...SKELETON, level: 4, hp: 55, ac: 20, perception: 9,
                saves: { fortitude: 10, reflex: 12, will: 8 },
                str: 4, strHit: 13,
                resistances: [{ damageType: "slashing", value: 5 }],
            }),
        ],
    },
    round: 1,
    initiative: {
        order: [initiativeOf(LIRIAN, 11, 11), initiativeOf(BRANDT, 12, 7), initiativeOf(WARCALLER, 10, 4), initiativeOf(SKELETON, 9, 2)],
        turnIndex: 0,
    },
};

export const exampleBoard = () => structuredClone(board);

export const EXAMPLE_OPTIONS: PickedOption[] = [
    { type: "spell", name: "Fear", castRank: 1, targetIds: [WARCALLER.id] },
    { type: "spell", name: "Fireball", castRank: 3, targetIds: [WARCALLER.id, SKELETON.id] },
];

export const EXAMPLE_ARSENALS: BattleSession = {
    [sheetOf(LIRIAN)]: { selectedWeapons: [], selectedSpells: ["Fear", "Fireball", "Electric Arc"] },
    [sheetOf(BRANDT)]: { selectedWeapons: ["+1 Striking Greatsword"], selectedSpells: [] },
    [sheetOf(WARCALLER)]: { selectedWeapons: ["Maul"], selectedSpells: [] },
    [sheetOf(SKELETON)]: { selectedWeapons: ["Longsword"], selectedSpells: [] },
};
