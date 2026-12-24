import { byId } from "./creatures.ts";
import { play, type Usual } from "./timeline.ts";
import { compareOptions } from "./verdict.ts";
import type { ActionContext } from "../encounter/commit.ts";
import type { ActionOutcome, ChosenAction, Creature, Degree } from "./outcomes.ts";
import type { LedgerEntry, Rules } from "./rules.ts";

export interface WorthOption extends ChosenAction {
    targetIds?: string[];
}

interface Setup {
    rules: Rules;
    combatants: Creature[];
    order: string[];
    heroId: string;
    round: number;
}

export interface Comparison extends Omit<Setup, "round"> {
    round?: number;
    options: WorthOption[];
    usual?: Usual;
}

interface Branch {
    targetId: string | null;
    degree: Degree["degree"];
    chance: number;
    damage: number;
    held: string[];
    world: Creature[];
}

interface PlayedBranch extends Branch {
    ledger: LedgerEntry[];
    setUp: number;
    worth: number;
    prevented: number;
}

interface Bench {
    rules: Rules;
    begun: Creature[];
    hero: Creature;
    round: number;
    playOn: (from: Creature[], heroActs?: boolean) => LedgerEntry[];
    idleLedger: LedgerEntry[];
    foes: Creature[];
    foeIds: Set<string | null>;
    heroIds: Set<string | null>;
}

const dealtTo = (ledger: LedgerEntry[], ids: Set<string | null>) => ledger
    .filter(entry => ids.has(entry.on))
    .reduce((total, entry) => total + entry.amount, 0);

function setUpBoard({ rules, combatants, order, heroId, round }: Setup) {
    const present = order.filter(id => combatants.some(c => c.id === id));
    const start = present.indexOf(heroId);
    const fromHero = [...present.slice(start), ...present.slice(0, start)];
    const board = rules.startFight(combatants);
    return {
        order: fromHero,
        lastOfRound: present[present.length - 1],
        begun: rules.beginTurn({ combatants: board, actorId: heroId, round, turn: 1, order: fromHero }),
    };
}

//Targets are played one at a time: nobody dies and attacks only read their own target, so the sum loses nothing
function branchesOf({ rules, blank, hero, outcome, context }: {
    rules: Rules; blank: Creature[]; hero: Creature; outcome: ActionOutcome; context: ActionContext;
}): Branch[] {
    const rolled = outcome.perTarget.flatMap(({ id, degrees }) => degrees
        .filter(d => d.chance > 0)
        .map(d => ({
            targetId: id, degree: d.degree, chance: d.chance, damage: d.damage, held: rules.heldThroughout(d.conditions),
            world: d.conditions.length || d.spends.length ? rules.landDegree(blank, hero, id, d, context) : blank,
        })));
    if (!outcome.applied) return rolled;
    const chance = outcome.perTarget[0]?.degrees[0]?.chance ?? 1;
    const world = rules.landAutomatic(blank, hero, outcome.applied, context);
    const held = world.flatMap(c => {
        const had = new Set((byId(blank, c.id).effects ?? []).map(e => e.slug));
        return c.effects.filter(e => !had.has(e.slug) && e.duration?.type === "manual").map(e => e.slug);
    });
    return [...rolled, { targetId: null, degree: "success", chance, damage: 0, held, world }];
}

function degreeSummary(branches: PlayedBranch[], targetCount: number) {
    const byDegree = new Map<Degree["degree"], { chance: number; weighted: number }>();
    for (const { degree, chance, worth } of branches) {
        const seen = byDegree.get(degree) ?? { chance: 0, weighted: 0 };
        byDegree.set(degree, { chance: seen.chance + chance, weighted: seen.weighted + chance * worth });
    }
    return [...byDegree].map(([degree, { chance, weighted }]) =>
        ({ degree, chance: chance / targetCount, worth: weighted / chance }));
}

const healthOf = (char: Creature) => (char.stats.currentHealth ?? 0) + (char.stats.tempHP ?? 0);

function withinHealth({ foes, idleLedger, blankLedger, branches }: {
    foes: Creature[]; idleLedger: LedgerEntry[]; blankLedger: LedgerEntry[]; branches: PlayedBranch[];
}) {
    const taken = foes.map(foe => {
        const only = new Set<string | null>([foe.id]);
        const blank = dealtTo(blankLedger, only);
        const added = branches.reduce((sum, b) =>
            sum + b.chance * ((b.targetId === foe.id ? b.damage : 0) + dealtTo(b.ledger, only) - blank), 0);
        return { foe, idle: dealtTo(idleLedger, only), dealt: blank + added };
    });
    return {
        totalWithinHealth: taken.reduce((sum, { foe, idle, dealt }) =>
            sum + Math.min(healthOf(foe), dealt) - Math.min(healthOf(foe), idle), 0),
        pastHealth: taken.filter(({ foe, dealt }) => dealt > healthOf(foe)).map(({ foe }) => foe.name),
    };
}

function judge(option: WorthOption, { rules, begun, hero, round, playOn, idleLedger, foes, foeIds, heroIds }: Bench) {
    const targets = (option.targetIds ?? []).flatMap(id => begun.find(c => c.id === id) ?? []);
    const outcome = rules.outcomeOf({ actor: hero, targets, action: option });
    if (!outcome) return null;

    const context = { actorId: hero.id, actorName: hero.name, actorSide: hero.side, round, actionName: option.name };
    const blank = rules.takeAction(begun, hero, outcome);
    const blankLedger = playOn(blank);
    const blankDealt = dealtTo(blankLedger, foeIds);
    const blankTaken = dealtTo(blankLedger, heroIds);

    const branches = branchesOf({ rules, blank, hero, outcome, context }).map(branch => {
        const ledger = branch.world === blank ? blankLedger : playOn(branch.world);
        const damage = foeIds.has(branch.targetId) ? branch.damage : 0;
        const selfInflicted = heroIds.has(branch.targetId) ? branch.damage : 0;
        const setUp = dealtTo(ledger, foeIds) - blankDealt;
        const prevented = blankTaken - dealtTo(ledger, heroIds) - selfInflicted;
        return { ...branch, ledger, damage, setUp, worth: damage + setUp, prevented };
    });
    const average = (measure: (branch: PlayedBranch) => number) => branches.reduce((sum, b) => sum + b.chance * measure(b), 0);

    const direct = average(b => b.damage);
    const setUp = average(b => b.setUp);
    const leftover = blankDealt - dealtTo(idleLedger, foeIds);
    return {
        name: option.name,
        cost: outcome.cost,
        actionsAvailable: rules.actionsLeft(hero),
        targets: targets.length,
        area: outcome.area,
        rolls: outcome.rolls,
        direct, leftover, setUp,
        total: direct + leftover + setUp,
        prevented: average(b => b.prevented) + dealtTo(idleLedger, heroIds) - blankTaken,
        degrees: outcome.applied ? [] : degreeSummary(branches, targets.length),
        ...withinHealth({ foes, idleLedger, blankLedger, branches }),
        heldThroughout: [...new Set(branches.flatMap(b => b.held))],
    };
}

export function compareWorth({ rules, combatants, order, heroId, round = 1, options, usual = {} }: Comparison) {
    const { order: fromHero, lastOfRound, begun } = setUpBoard({ rules, combatants, order, heroId, round });
    const playOn = (from: Creature[], heroActs = true) =>
        play({ rules, combatants: from, order: fromHero, lastOfRound, round, usual, heroActs });

    const foes = begun.filter(c => c.side === "foe");
    const shared: Bench = {
        rules, begun, round, playOn, foes,
        hero: byId(begun, heroId),
        idleLedger: playOn(begun, false),
        foeIds: new Set(foes.map(c => c.id)),
        heroIds: new Set(begun.filter(c => c.side === "hero").map(c => c.id)),
    };
    const judged = options.map(option => judge(option, shared));
    return { options: judged, ...compareOptions(judged) };
}
