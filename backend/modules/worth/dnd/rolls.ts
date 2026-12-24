import { rollAdjustment } from "../../actions/fortune.ts";
import { chancesOf } from "../../../utility/likelihoodTable.ts";
import successTable, { type D20Rules } from "../../../utility/successTable.ts";
import type { Ability } from "../../../types/stats.ts";
import type { HouseRules } from "../../../data/houseRules.ts";
import type { DndCondition, DndCreature, DndEffect, Reach } from "./creature.ts";

interface Attack {
    toHit: number;
    reach: Reach;
}

interface State {
    chance: number;
    has: (slug: DndCondition) => boolean;
}

const SAVING_THROW: D20Rules = { beatByTen: false, naturalTwenty: "ignore", naturalOne: "ignore" };
const NATURAL_TWENTY = 20;
const FLANKING_BONUS = 2;
const BLESS_DIE = [1, 2, 3, 4];

function statesOf(effects: DndEffect[]): State[] {
    const states = effects.reduce<{ chance: number; slugs: DndCondition[] }[]>((all, { slug, holding }) => all.flatMap(state => [
        { chance: state.chance * holding, slugs: [...state.slugs, slug] },
        { ...state, chance: state.chance * (1 - holding) },
    ]), [{ chance: 1, slugs: [] }]);
    return states.filter(({ chance }) => chance > 0).map(({ chance, slugs }) => ({ chance, has: slug => slugs.includes(slug) }));
}

const bonusesOf = (roller: State) => (roller.has("bless") ? BLESS_DIE : [0]);

const averageOver = (bonuses: number[], measure: (bonus: number) => number) =>
    bonuses.reduce((total, bonus) => total + measure(bonus), 0) / bonuses.length;

function advantageOn(attacker: State, target: State, reach: Reach, isFlanking: boolean) {
    return rollAdjustment({
        fortune: isFlanking || target.has("paralyzed") || target.has("blinded") || target.has("guiding bolt") || (target.has("prone") && reach === "melee"),
        misfortune: attacker.has("blinded") || attacker.has("prone") || (target.has("prone") && reach === "ranged"),
    });
}

export function attackChances(actor: DndCreature, target: DndCreature, { toHit, reach }: Attack, { flanking, beatByTen, naturalTwenty }: HouseRules) {
    const flanks = reach === "melee" && actor.side === "hero" && target.side === "foe";
    const modifier = toHit + (flanks && flanking === "armour" ? FLANKING_BONUS : 0);
    const rules: D20Rules = { beatByTen, naturalTwenty, naturalOne: "miss" };
    const chances = { critical: 0, hit: 0, miss: 0, lost: 0 };
    for (const attacker of statesOf(actor.effects)) {
        for (const defender of statesOf(target.effects)) {
            const chance = attacker.chance * defender.chance;
            if (attacker.has("paralyzed")) {
                chances.lost += chance;
                continue;
            }
            const adjust = advantageOn(attacker, defender, reach, flanks && flanking === "advantage");
            const roll = (bonus: number) =>
                chancesOf(face => successTable(target.ac, modifier + bonus, face, actor.critOn ?? NATURAL_TWENTY, 0, rules), adjust);
            const critical = averageOver(bonusesOf(attacker), bonus => roll(bonus).criticalSuccess);
            const hit = averageOver(bonusesOf(attacker), bonus => roll(bonus).success);
            const alwaysCritical = defender.has("paralyzed") && reach === "melee";
            chances.critical += chance * (alwaysCritical ? critical + hit : critical);
            chances.hit += chance * (alwaysCritical ? 0 : hit);
            chances.miss += chance * (1 - critical - hit);
        }
    }
    return chances;
}

export function chanceToFailSave({ saves, effects }: Pick<DndCreature, "saves" | "effects">, ability: Ability, dc: number) {
    return statesOf(effects).reduce((total, state) => {
        const cannotMove = state.has("paralyzed") && (ability === "str" || ability === "dex");
        const passes = (bonus: number) =>
            chancesOf(face => successTable(dc, saves[ability] + bonus, face, NATURAL_TWENTY, 0, SAVING_THROW), null).success;
        return total + state.chance * (cannotMove ? 1 : 1 - averageOver(bonusesOf(state), passes));
    }, 0);
}
