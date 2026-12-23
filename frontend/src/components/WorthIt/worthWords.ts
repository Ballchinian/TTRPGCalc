import type { compareWorth } from "../../../../backend/modules/worth/worth.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { PickedOption, UsualPicks } from "../../store/worthStore";

type Judged = ReturnType<typeof compareWorth>;

export type Judgement = NonNullable<Judged["options"][number]>;

export interface Comparison extends Omit<Judged, "options"> {
    options: Pair<Judgement>;
    choices: Pair<PickedOption>;
}

type Pair<Item> = [Item, Item];

export type OptionNames = Pair<string>;

type Named = Pick<Combatant, "id" | "name">;

const DEGREE_LABELS: Partial<Record<string, string>> = {
    criticalSuccess: "Critical success",
    success: "Success",
    failure: "Failure",
    criticalFailure: "Critical failure",
    flatCheckFailed: "Lost to a flat check",
};

export const degreeLabel = (degree: string) => DEGREE_LABELS[degree] ?? degree;

export function amount(value: number) {
    const rounded = Math.round(value * 10) / 10;
    return (rounded === 0 ? 0 : rounded).toFixed(1);
}

export const percent = (chance: number) => `${Math.round(chance * 100)}%`;

export function joinNames(list: string[]) {
    if (list.length < 2) return list[0] ?? "";
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

const attacks = (count: number) => `${count} ${count === 1 ? "attack" : "attacks"}`;

export function optionNames([first, second]: Pair<Pick<Judgement, "name">>, [a, b]: Pair<Pick<PickedOption, "castRank">>): OptionNames {
    if (first.name !== second.name) return [first.name, second.name];
    if (a.castRank === b.castRank) return [`${first.name} (A)`, `${second.name} (B)`];
    return [`${first.name} (rank ${a.castRank})`, `${second.name} (rank ${b.castRank})`];
}

const otherThan = (winner: 0 | 1) => (winner === 0 ? 1 : 0);

export function headline({ winner, difference }: Pick<Comparison, "winner" | "difference">, names: OptionNames) {
    if (winner === null) return `${names[0]} and ${names[1]} deal about the same damage.`;
    return `${names[winner]} deals ${amount(difference ?? 0)} more damage than ${names[otherThan(winner)]}.`;
}

export function catchUpLine(
    { catchUp, winner, options }: Pick<Comparison, "catchUp" | "winner"> & { options: Pair<Pick<Judgement, "gainPerAttack">> },
    names: OptionNames,
) {
    if (!catchUp || winner === null) return null;
    const loser = otherThan(winner);
    if (catchUp.by === "targets") {
        return `${names[loser]} would draw level if it caught ${catchUp.needed} enemies instead of ${catchUp.has}.`;
    }
    return `${names[loser]} improves ${attacks(catchUp.has)} by about ${amount(options[loser].gainPerAttack)} damage each. `
        + `It would need to improve ${catchUp.needed} to draw level.`;
}

export function healthLine(
    { winner, winnerWithinHealth, options }: Pick<Comparison, "winner" | "winnerWithinHealth"> & { options: Pick<Judgement, "pastHealth">[] },
    names: OptionNames,
) {
    const past = [...new Set(options.flatMap(o => o.pastHealth))];
    if (past.length === 0) return null;
    const who = `${joinNames(past)} would run out of hit points first.`;
    if (winnerWithinHealth === winner) return `${who} The answer is the same without the extra damage.`;
    if (winnerWithinHealth === null) return `${who} Without the extra damage the two are about level.`;
    return `${who} Without the extra damage, ${names[winnerWithinHealth]} comes out ahead.`;
}

export function attackerLines(affected: Named[], heroes: Named[], usualById: UsualPicks, order: string[]) {
    return affected.map(foe => {
        const described = heroes.flatMap(({ id, name }) => {
            const usual = usualById[id];
            if (!usual || usual.times <= 0 || usual.targetId !== foe.id) return [];
            const when = order.indexOf(id) < order.indexOf(foe.id) ? "before" : "after";
            return [`${name} (${usual.times} a turn, ${when} it acts)`];
        });
        if (described.length === 0) return `Nobody usually attacks ${foe.name}, so weakening it adds no damage.`;
        return `Attacking ${foe.name}: ${joinNames(described)}.`;
    });
}

export function costWarning({ cost, actionsAvailable, name }: Pick<Judgement, "cost" | "actionsAvailable" | "name">) {
    return cost > actionsAvailable ? `${name} takes ${cost} actions and only ${actionsAvailable} are left.` : null;
}
