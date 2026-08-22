/*
    Phase 0 of plan mode: a throwaway vertical slice, deleted once it has reported.

    It answers four questions and nothing else. Does fear move the needle by two percent or twenty,
    is the distribution worth recovering at all, does the swashbuckler and fighter gap survive its own
    error bars and a flanking sweep, and what does twenty thousand resolves cost. Each has a kill
    criterion written before the numbers arrived, and they are evaluated at the bottom of the output.

        node scripts/planProbe/probe.js
        node scripts/planProbe/probe.js --runs 2000 --seed 12 --cap 10

    Run from backend/. No database, no server, no store.
*/

import { installSeededRandom, restoreRandom } from "./rng.js";
import {
    swashbuckler, fighter, moderateFoe,
    SWASH_PLAN, FIGHTER_PLAN, FIGHTER_FEAR_PLAN, FIGHTER_FEAR_SPAM_PLAN, FOE_PLAN, withoutLine,
} from "./fixtures.js";
import { runMany } from "./crudeLoop.js";
import {
    summaryLine, pairedDiff, diffLine, frequency, histogram, lineTable, heading, mean, pairingLine,
} from "./report.js";

function parseArgs(argv) {
    const args = { runs: 1000, seed: 7, cap: 10 };
    for (let i = 2; i < argv.length; i += 2) {
        const key = argv[i].replace(/^--/, "");
        if (key in args) args[key] = Number(argv[i + 1]);
    }
    return args;
}

const { runs, seed, cap } = parseArgs(process.argv);

//One side of a matchup: a hero on a plan against the moderate creature, at a stated flanking chance
function arm(heroFactory, plan, flank = 0) {
    const heroId = heroFactory().id;
    return {
        makeCombatants: () => [heroFactory(), moderateFoe()],
        plans: { [heroId]: plan, "foe-1": FOE_PLAN },
        assumptions: { flanking: { [heroId]: flank } },
        seed,
        runs,
        roundCap: cap,
    };
}

const roundsOf = (rs) => rs.map(r => r.rounds);
const heroTaken = (rs) => rs.map(r => r.heroDamageTaken);
const foeTaken = (rs) => rs.map(r => r.foeDamageTaken);
const won = (r) => r.outcome === "heroesWin";

installSeededRandom();
const startedAt = Date.now();

try {
    console.log(heading("Premises"));
    console.log(`  seed ${seed}, ${runs} runs, round cap ${cap}, out of the fight at 0 hit points`);
    console.log("  level 4 hero against one moderate level 4 creature, fixed initiative, hero first");
    console.log("  not modelled: reactions, persistent damage, flat checks, the board except as a flanking chance");
    console.log("  the foe's numbers approximate the creature building table and have not been checked against it");

    //--- 1. Does the fear move the needle ---

    const fearBase = runMany(arm(fighter, FIGHTER_FEAR_PLAN));
    const fearGone = runMany(arm(fighter, withoutLine(FIGHTER_FEAR_PLAN, "fear-demoralize")));

    console.log(heading("1. What the Demoralize is worth (fighter, paired on the same seed)"));
    console.log(summaryLine("rounds, with fear", roundsOf(fearBase)));
    console.log(summaryLine("rounds, without", roundsOf(fearGone)));
    console.log(summaryLine("damage taken, with", heroTaken(fearBase), 0));
    console.log(summaryLine("damage taken, without", heroTaken(fearGone), 0));
    console.log("");
    /*
        Direction stated on the face of the readout rather than left to the reader. A gap with no
        stated direction is the readout failing at the one job planMode section 7 gives it, and it is
        much easier to get wrong than it looks: "what the Demoralize costs" printed as a negative
        number reads as a saving to half the people who see it.
    */
    const fearRounds = pairedDiff(roundsOf(fearBase), roundsOf(fearGone));
    const fearTaken = pairedDiff(heroTaken(fearBase), heroTaken(fearGone));
    console.log("  with the Demoralize minus without it, so a plus means the Demoralize made it worse:");
    console.log("  " + diffLine("rounds to kill", fearRounds));
    console.log("  " + diffLine("hero damage taken", fearTaken));
    console.log("  " + frequency(fearBase, won, "hero wins, with fear"));
    console.log("  " + frequency(fearGone, won, "hero wins, without"));
    console.log("  " + pairingLine(heroTaken(fearGone), heroTaken(fearBase)));
    console.log("");
    console.log(lineTable(fearBase, FIGHTER_FEAR_PLAN));

    /*
        1b. The same question asked of the engine as it stands, with no temporary immunity, so the
        plan re-Demoralizes every round. This is not a variant worth shipping, it is a measurement of
        what one missing rule does to the answer.
    */
    const spamBase = runMany(arm(fighter, FIGHTER_FEAR_SPAM_PLAN));
    const spamGone = runMany(arm(fighter, withoutLine(FIGHTER_FEAR_SPAM_PLAN, "fear-demoralize")));
    const spamRounds = pairedDiff(roundsOf(spamBase), roundsOf(spamGone));

    console.log(heading("1b. The same question with Demoralize's immunity unmodelled"));
    console.log("  the engine has the ten minute immunity as description text and nothing else, so a");
    console.log("  plan is free to Demoralize every round, which no player can do:");
    console.log("  " + diffLine("rounds to kill", spamRounds));
    console.log("  " + frequency(spamBase, won, "hero wins, spamming"));
    console.log(`  Demoralize fired ${spamBase.reduce((t, r) => t + (r.lineFirings["fear-demoralize"] ?? 0), 0)} times over ${runs} runs, against ${runs} with the immunity`);
    console.log(`  the two answers agree on sign and differ ${(spamRounds.mean / fearRounds.mean).toFixed(1)}x in size`);

    //--- 2. Is the distribution worth recovering ---

    console.log(heading("2. The shape of the fight"));
    console.log("  rounds:");
    console.log(histogram(roundsOf(fearBase), { bins: cap }));
    console.log("  hero damage taken:");
    console.log(histogram(heroTaken(fearBase)));

    //--- 3. Does the class gap survive its own error bars, and the flanking sweep ---

    console.log(heading("3. Swashbuckler against fighter, swept over flanking"));
    const sweep = [0, 0.5, 1];
    const gaps = sweep.map(flank => {
        const swash = runMany(arm(swashbuckler, SWASH_PLAN, flank));
        const fight = runMany(arm(fighter, FIGHTER_PLAN, flank));
        return {
            flank,
            swash,
            fight,
            rounds: pairedDiff(roundsOf(swash), roundsOf(fight)),
            taken: pairedDiff(heroTaken(swash), heroTaken(fight)),
            output: pairedDiff(foeTaken(swash), foeTaken(fight)),
        };
    });

    gaps.forEach(g => {
        console.log(`  flanking ${Math.round(g.flank * 100)}%`);
        console.log(`    ${summaryLine("swashbuckler rounds", roundsOf(g.swash))}`);
        console.log(`    ${summaryLine("fighter rounds", roundsOf(g.fight))}`);
        console.log(`    ${diffLine("rounds, swash minus fighter", g.rounds)}`);
        console.log(`    ${diffLine("damage dealt, swash minus fighter", g.output)}`);
        console.log(`    ${frequency(g.swash, won, "swashbuckler wins")}`);
        console.log(`    ${frequency(g.fight, won, "fighter wins")}`);
        console.log(`    ${pairingLine(foeTaken(g.swash), foeTaken(g.fight))}`);
    });
    console.log("");
    console.log("  the swashbuckler's line table at flanking 50%:");
    console.log(lineTable(gaps[1].swash, SWASH_PLAN));

    //--- 4. What the loop costs ---

    const elapsed = Date.now() - startedAt;
    const allRecords = [...fearBase, ...fearGone, ...gaps.flatMap(g => [...g.swash, ...g.fight])];
    const resolves = allRecords.reduce((s, r) => s + r.resolves, 0);
    const perResolve = elapsed / resolves;

    console.log(heading("4. What it costs"));
    console.log(`  ${allRecords.length} runs, ${resolves} resolves, ${elapsed} ms`);
    console.log(`  ${(1000 / perResolve).toFixed(0)} resolves a second, so 20,000 of them is ${(perResolve * 20000 / 1000).toFixed(2)} s`);
    console.log(`  a 1000 run scenario averages ${mean(allRecords.map(r => r.resolves)).toFixed(1)} resolves a run`);

    //--- The criteria, written before the numbers ---

    console.log(heading("Kill criteria"));
    const fearDead = Math.abs(fearRounds.mean) < 0.2 && fearRounds.lo <= 0 && fearRounds.hi >= 0;
    const roundsIqr = Math.abs(
        roundsOf(fearBase).sort((a, b) => a - b)[Math.floor(runs * 0.75)]
        - roundsOf(fearBase).sort((a, b) => a - b)[Math.floor(runs * 0.25)]
    );
    const shapeDead = roundsIqr < 1;
    const signs = gaps.map(g => Math.sign(g.rounds.mean));
    const sweepFlips = new Set(signs).size > 1;

    console.log(`  fear is unanswerable (gap under 0.2 rounds and spanning zero): ${fearDead ? "FIRED" : "no"}`);
    console.log(`  the distribution adds nothing (rounds IQR under 1): ${shapeDead ? "FIRED" : "no"}`);
    console.log(`  the class gap flips sign across the flanking sweep: ${sweepFlips ? "FIRED" : "no"}`);
    console.log(`  the run request has to be a job rather than synchronous (20k over 10 s): ${perResolve * 20000 > 10000 ? "FIRED" : "no"}`);
    console.log(`  an unmodelled rule flips the sign of the fear answer: ${Math.sign(spamRounds.mean) !== Math.sign(fearRounds.mean) ? "FIRED" : "no"}`);
    console.log(`  ...but it does change its size by ${(spamRounds.mean / fearRounds.mean).toFixed(1)}x, which the premises block has to name`);
    console.log("");
} finally {
    restoreRandom();
}
