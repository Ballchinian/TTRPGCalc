import type { Flip, Flips } from "../../../../backend/modules/worth/flips.ts";
import type { Degree, RollKind } from "../../../../backend/modules/worth/outcomes.ts";
import type { compareWorth } from "../../../../backend/modules/worth/worth.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { PickedOption, UsualPicks } from "../../store/worthStore";

type Judged = ReturnType<typeof compareWorth>;

export type Judgement = NonNullable<Judged["options"][number]>;

export interface Comparison extends Omit<Judged, "options"> {
    options: Pair<Judgement>;
    choices: Pair<PickedOption>;
    flips: Flips | null;
}

type Pair<Item> = [Item, Item];

export type OptionNames = Pair<string>;

type Named = Pick<Combatant, "id" | "name">;

const LOST_LABEL = "Lost to a flat check";
const RESULT_LABELS: Record<RollKind, Record<Degree["degree"], string>> = {
    save: {
        criticalSuccess: "Target critically saves", success: "Target saves",
        failure: "Target fails to save", criticalFailure: "Target critically fails to save", flatCheckFailed: LOST_LABEL,
    },
    attack: { criticalSuccess: "Critical hit", success: "Hit", failure: "Miss", criticalFailure: "Critical miss", flatCheckFailed: LOST_LABEL },
    skill: {
        criticalSuccess: "Critical success", success: "Success",
        failure: "Failure", criticalFailure: "Critical failure", flatCheckFailed: LOST_LABEL,
    },
};

export const resultLabel = (degree: Degree["degree"], rolls: RollKind | null) => RESULT_LABELS[rolls ?? "skill"][degree];

export function amount(value: number) {
    const rounded = Math.round(value * 10) / 10;
    return (rounded === 0 ? 0 : rounded).toFixed(1);
}

export const isWorthShowing = (value: number) => Number(amount(value)) !== 0;

export const percent = (chance: number) => `${Math.round(chance * 100)}%`;

export function joinNames(list: string[]) {
    if (list.length < 2) return list[0] ?? "";
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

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

const TIMES_A_TURN: Record<number, string> = { 1: "once", 2: "twice" };

const HOLDS: Record<Flip["by"], string> = {
    enemies: "if it hit only one enemy",
    attacks: "if your party attacked more or less often",
};

function flipCondition(flip: Flip, winnerName: string, heroes: Named[]) {
    if (flip.by === "attacks") {
        const who = heroes.filter(h => flip.who.includes(h.id)).map(h => h.name);
        return `${joinNames(who)} ${who.length > 1 ? "each " : ""}attacked ${TIMES_A_TURN[flip.times] ?? `${flip.times} times`} a turn`;
    }
    if (flip.needed > flip.has) return `it hit ${flip.needed} enemies instead of ${flip.has}`;
    return `${winnerName} hit only ${flip.needed === 1 ? "one enemy" : `${flip.needed} enemies`} instead of ${flip.has}`;
}

export function flipLine({ flips, winner }: Pick<Comparison, "flips" | "winner">, names: OptionNames, heroes: Named[]) {
    if (!flips || winner === null) return null;
    if (flips.flip) return `${names[otherThan(winner)]} would come out ahead if ${flipCondition(flips.flip, names[winner], heroes)}.`;
    if (flips.holds.length === 0) return null;
    return `${names[winner]} would still come out ahead ${flips.holds.map(by => HOLDS[by]).join(", or ")}.`;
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

function attackersOf(foe: Named, heroes: Named[], usualById: UsualPicks) {
    return heroes.flatMap(({ id, name }) => {
        const usual = usualById[id];
        return usual && usual.times > 0 && usual.targetId === foe.id ? [{ id, name, times: usual.times }] : [];
    });
}

export function attackerLines(affected: Named[], heroes: Named[], usualById: UsualPicks, order: string[]) {
    return affected.flatMap(foe => {
        const described = attackersOf(foe, heroes, usualById).map(({ id, name, times }) => {
            const when = order.indexOf(id) < order.indexOf(foe.id) ? "before" : "after";
            return `${name} (${times} a turn, ${when} it acts)`;
        });
        return described.length > 0 ? [`Attacking ${foe.name}: ${joinNames(described)}.`] : [];
    });
}

export const unattackedLines = (affected: Named[], heroes: Named[], usualById: UsualPicks) => affected
    .filter(foe => attackersOf(foe, heroes, usualById).length === 0)
    .map(foe => `Nobody usually attacks ${foe.name}, so weakening it adds no damage.`);

export function avoidedLine(prevented: number) {
    if (!isWorthShowing(prevented)) return null;
    return prevented > 0
        ? `It also spares your party ${amount(prevented)} damage, which is not added above.`
        : `It also costs your party ${amount(-prevented)} damage, which is not taken off above.`;
}

export function costWarning({ cost, actionsAvailable, name }: Pick<Judgement, "cost" | "actionsAvailable" | "name">) {
    return cost > actionsAvailable ? `${name} takes ${cost} actions and only ${actionsAvailable} are left.` : null;
}
