const DEGREE_LABELS = {
    criticalSuccess: "Critical success",
    success: "Success",
    failure: "Failure",
    criticalFailure: "Critical failure",
    flatCheckFailed: "Lost to a flat check",
};

export const degreeLabel = (degree) => DEGREE_LABELS[degree] ?? degree;

//One decimal, and never "-0.0"
export function amount(value) {
    const rounded = Math.round(value * 10) / 10;
    return (rounded === 0 ? 0 : rounded).toFixed(1);
}

export const percent = (chance) => `${Math.round(chance * 100)}%`;

export function joinNames(list) {
    if (list.length < 2) return list[0] ?? "";
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

const attacks = (count) => `${count} ${count === 1 ? "attack" : "attacks"}`;

//The two options share a name when only the rank or the targets differ
export function optionNames(options, choices) {
    if (options[0].name !== options[1].name) return options.map(o => o.name);
    const byRank = choices[0].castRank !== choices[1].castRank;
    return options.map((o, i) => (byRank ? `${o.name} (rank ${choices[i].castRank})` : `${o.name} (${"AB"[i]})`));
}

export function headline({ winner, difference }, names) {
    if (winner === null) return `${names[0]} and ${names[1]} deal about the same damage.`;
    return `${names[winner]} deals ${amount(difference)} more damage than ${names[1 - winner]}.`;
}

export function catchUpLine({ catchUp, winner, options }, names) {
    if (!catchUp) return null;
    const loser = 1 - winner;
    if (catchUp.by === "targets") {
        return `${names[loser]} would draw level if it caught ${catchUp.needed} enemies instead of ${catchUp.has}.`;
    }
    return `${names[loser]} improves ${attacks(catchUp.has)} by about ${amount(options[loser].gainPerAttack)} damage each. `
        + `It would need to improve ${catchUp.needed} to draw level.`;
}

/*
    Damage is never capped at hit points, so an area over weak enemies can win on damage nobody was left
    to take. Said out loud whenever it would change the answer.
*/
export function healthLine({ winner, winnerWithinHealth, options }, names) {
    const past = [...new Set(options.flatMap(o => o.pastHealth))];
    if (past.length === 0) return null;
    const who = `${joinNames(past)} would run out of hit points first.`;
    if (winnerWithinHealth === winner) return `${who} The answer is the same without the extra damage.`;
    if (winnerWithinHealth === null) return `${who} Without the extra damage the two are about level.`;
    return `${who} Without the extra damage, ${names[winnerWithinHealth]} comes out ahead.`;
}

//Who makes use of a weakened enemy, which is what a debuff's worth hangs on
export function attackerLines(affected, heroes, usualById, order) {
    return affected.map(foe => {
        const attackers = heroes.filter(h => usualById[h.id]?.times > 0 && usualById[h.id].targetId === foe.id);
        if (attackers.length === 0) return `Nobody usually attacks ${foe.name}, so weakening it adds no damage.`;
        const described = attackers.map(h => {
            const when = order.indexOf(h.id) < order.indexOf(foe.id) ? "before" : "after";
            return `${h.name} (${usualById[h.id].times} a turn, ${when} it acts)`;
        });
        return `Attacking ${foe.name}: ${joinNames(described)}.`;
    });
}

export function costWarning({ cost, actionsAvailable, name }) {
    return cost > actionsAvailable ? `${name} takes ${cost} actions and only ${actionsAvailable} are left.` : null;
}
