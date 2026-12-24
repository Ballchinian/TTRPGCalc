import { FOES, HEROES } from "../../../../../backend/data/dnd/creatures.ts";
import { SPELLS, type Spell } from "../../../../../backend/data/dnd/spells.ts";
import { joinFight, type DndCreature } from "../../../../../backend/modules/worth/dnd/creature.ts";
import type { ChosenAction } from "../../../../../backend/modules/worth/outcomes.ts";
import type { PickedFoe } from "../../../store/dndStore";
import type { PickedOption, PickedUsual, UsualPicks } from "../../../store/worthStore";
import type { PickerDetails } from "../OptionPicker";

export interface DndSides {
    heroes: DndCreature[];
    foes: DndCreature[];
}

const SHOVE = "Use one attack to knock the target over. It makes a Strength or Dexterity save. Until its next turn, attacks from up close have advantage and attacks from range have disadvantage.";

export const heroParty = Object.entries(HEROES).map(([id, block]) => joinFight(block, { id, side: "hero" }));

const FRONT_LINE = "fighter";

export function foeParty(picked: PickedFoe[]): DndCreature[] {
    return picked.map(({ id, kind }, i) => {
        const before = picked.slice(0, i).filter(other => other.kind === kind).length;
        const block = FOES[kind];
        return joinFight(block, { id, side: "foe", name: before > 0 ? `${block.name} ${before + 1}` : block.name });
    });
}

const spellNamed = (action: ChosenAction | null) => (action?.type === "spell" ? SPELLS.find(s => s.name === action.name) : undefined);

const cantripsOf = ({ spells }: DndCreature) => spells.filter(name => SPELLS.some(s => s.name === name && s.level === 0));

const listed = (type: string, names: string[]): ChosenAction[] => names.map(name => ({ type, name }));

export const usualActionsFor = (creature: DndCreature) =>
    [...listed("weapon", creature.weapons.map(w => w.name)), ...listed("spell", cantripsOf(creature))];

export const actionsFor = (creature: DndCreature) => [
    ...listed("spell", creature.spells), ...listed("weapon", creature.weapons.map(w => w.name)), ...listed("global_action", creature.shoveDC ? ["Shove"] : []),
];

export const timesFor = ({ attacksPerTurn }: DndCreature) => Array.from({ length: attacksPerTurn }, (_, i) => i + 1);

function mostTargets(spell: Spell | undefined, castLevel: number | null | undefined) {
    if (spell?.reaches === "area") return Infinity;
    return typeof spell?.reaches === "number" ? spell.reaches + Math.max(0, (castLevel ?? 0) - spell.level) : 1;
}

function targetsFor(spell: Spell | undefined, { heroes, foes }: DndSides) {
    if (spell?.blesses) return [...heroes, ...foes];
    return [...foes, ...heroes].filter(c => c.humanoid || !spell?.inflicts?.onlyHumanoids);
}

export function newOption(action: ChosenAction, sides: DndSides): PickedOption {
    const spell = spellNamed(action);
    const castRank = spell?.level || null;
    const side = spell?.blesses ? "hero" : "foe";
    const targetIds = targetsFor(spell, sides).filter(c => c.side === side).slice(0, mostTargets(spell, castRank)).map(c => c.id);
    return { ...action, castRank, targetIds };
}

export function withinReach(option: PickedOption, sides: DndSides): PickedOption {
    const spell = spellNamed(option);
    const allowed = targetsFor(spell, sides).map(c => c.id);
    return { ...option, targetIds: option.targetIds.filter(id => allowed.includes(id)).slice(0, mostTargets(spell, option.castRank)) };
}

const describeWeapon = ({ weapons }: DndCreature, name: string) => {
    const weapon = weapons.find(w => w.name === name);
    if (!weapon) return undefined;
    const dice = weapon.dice.map(({ count, sides }) => `${count}d${sides}`).join(" + ");
    const grazes = weapon.graze ? ` A miss still deals ${weapon.graze}.` : "";
    return `One attack ${weapon.reach === "melee" ? "from up close" : "from range"} for ${dice} + ${weapon.modifier} damage.${grazes}`;
};

function legendFor(spell: Spell | undefined, most: number) {
    if (most === 1) return "Target";
    const who = spell?.blesses ? "Who it helps" : "Who it hits";
    return most === Infinity ? who : `${who} (up to ${most})`;
}

export function detailsFor(option: PickedOption | null, hero: DndCreature, sides: DndSides): PickerDetails | null {
    if (!option) return null;
    const spell = spellNamed(option);
    const most = mostTargets(spell, option.castRank);
    const levels = spell?.level ? Array.from({ length: (hero.casting?.highestSlot ?? 0) - spell.level + 1 }, (_, i) => spell.level + i) : [];
    return {
        description: spell?.description ?? (option.name === "Shove" ? SHOVE : describeWeapon(hero, option.name)),
        castLevels: levels.map(level => ({ value: level, label: `Level ${level}` })),
        targeting: { legend: legendFor(spell, most), most, creatures: targetsFor(spell, sides) },
    };
}

export function usualFor(creature: DndCreature, opponents: DndCreature[], saved: UsualPicks): PickedUsual | null {
    const nearest = opponents.find(o => o.id === FRONT_LINE) ?? opponents[0];
    const chosen = saved[creature.id];
    if (chosen) return { ...chosen, targetId: opponents.some(o => o.id === chosen.targetId) ? chosen.targetId : nearest?.id ?? null };
    const [action] = usualActionsFor(creature);
    return action ? { ...action, times: creature.attacksPerTurn, targetId: nearest?.id ?? null } : null;
}
