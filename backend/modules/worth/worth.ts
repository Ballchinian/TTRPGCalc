/*
    Which of two actions is worth more average damage over the next three turns, everything else equal.

    Each degree of success is played out on its own and weighted by its chance. Targets are taken one at
    a time and added up, which loses nothing: nobody dies and each attack only reads its own target's
    conditions, so what happens to one enemy never changes what is dealt to another.
*/

import { applyEffectsToChar, commitResolved, manageOffGuard, type ActionContext } from "../encounter/commit.ts";
import { actionsLeft } from "../encounter/legality.ts";
import { spendActions } from "../encounter/turn.ts";
import {
    makeOutcomes, type ActionOutcome, type ChosenAction, type Degree, type FindOutcome, type SheetBonuses,
} from "./outcomes.ts";
import { beginTurn, consume, obviousInstances, play, type LedgerEntry, type Usual } from "./timeline.ts";
import { compareOptions } from "./verdict.ts";
import type { Catalog } from "../encounter/catalog.ts";
import type { ConditionEffect } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";

export interface WorthOption extends ChosenAction {
    targetIds?: string[];
}

interface Setup {
    combatants: Combatant[];
    order: string[];
    heroId: string;
    round: number;
    foesOffGuard: boolean;
}

export interface Comparison extends Omit<Setup, "round" | "foesOffGuard"> {
    round?: number;
    foesOffGuard?: boolean;
    options: WorthOption[];
    usual?: Usual;
    bonuses?: SheetBonuses;
    catalog: Catalog;
}

//One way the option can go, and the board it leaves
interface Branch {
    targetId: string | null;
    degree: Degree["degree"];
    chance: number;
    damage: number;
    held: string[];
    world: Combatant[];
}

interface PlayedBranch extends Branch {
    ledger: LedgerEntry[];
    setUp: number;
    worth: number;
    prevented: number;
}

//What both options are judged against
interface Bench {
    begun: Combatant[];
    hero: Combatant;
    round: number;
    outcomes: FindOutcome;
    playOn: (from: Combatant[], heroActs?: boolean) => LedgerEntry[];
    idleLedger: LedgerEntry[];
    foes: Combatant[];
    foeIds: Set<string | null>;
    heroIds: Set<string | null>;
}

const NEGLIGIBLE = 1e-9;

const byId = (combatants: Combatant[], id: string) => {
    const found = combatants.find(c => c.id === id);
    if (!found) throw new Error(`No creature ${id} in this comparison`);
    return found;
};
const swap = (combatants: Combatant[], changed: Combatant) => combatants.map(c => (c.id === changed.id ? changed : c));

const dealtTo = (ledger: LedgerEntry[], ids: Set<string | null>) => ledger
    .filter(entry => ids.has(entry.on))
    .reduce((total, entry) => total + entry.amount, 0);

//Conditions still up when their action gives no end to them, which the reader has to be told about
const heldThroughout = (conditions: ConditionEffect[]) => conditions
    .filter(c => c.type === "addCondition" && c.duration?.type === "manual" && c.condition.toLowerCase() !== "prone")
    .map(c => c.condition.toLowerCase());

function setUpBoard({ combatants, order, heroId, round, foesOffGuard }: Setup) {
    const present = order.filter(id => combatants.some(c => c.id === id));
    const start = present.indexOf(heroId);
    const fromHero = [...present.slice(start), ...present.slice(0, start)];
    const board = combatants.map(c => {
        const fresh = { ...c, turnEndedRound: null };
        return foesOffGuard && c.side === "foe" ? manageOffGuard(fresh, "manual", "add") : fresh;
    });
    return {
        order: fromHero,
        lastOfRound: present[present.length - 1],
        begun: beginTurn({ combatants: board, actorId: heroId, round, turn: 1, order: fromHero }),
    };
}

//The board once the option has been spent but before anything it does has landed
function spendOption(begun: Combatant[], hero: Combatant, outcome: ActionOutcome): Combatant[] {
    const spent = spendActions({ combatants: begun, actorId: hero.id, cost: outcome.cost }).combatants;
    return consume(spent, hero.id, outcome, obviousInstances(hero));
}

function landDegree(blank: Combatant[], hero: Combatant, targetId: string, degree: Degree, context: ActionContext): Combatant[] {
    const onHero = degree.conditions.filter(e => e.target === "activeActor");
    const onTarget = degree.conditions.filter(e => e.target !== "activeActor");
    const target = applyEffectsToChar(byId(blank, targetId), onTarget, context, { opponentId: hero.id });
    const withTarget = swap(blank, target);
    const actor = applyEffectsToChar(byId(withTarget, hero.id), onHero, context, { opponentId: targetId });
    return swap(withTarget, { ...actor, spentRiders: [...new Set([...(actor.spentRiders ?? []), ...degree.spends])] });
}

//A result that was never rolled for lands on everyone at once
function landAutomatic(
    blank: Combatant[], hero: Combatant, applied: NonNullable<ActionOutcome["applied"]>, context: ActionContext,
): Combatant[] {
    const spentHero = byId(blank, hero.id);
    const actor = { ...commitResolved(hero, applied.actor, context), actionsRemaining: spentHero.actionsRemaining };
    return applied.targets.reduce((all, target) => {
        const before = byId(all, target.id);
        return swap(all, { ...commitResolved(before, target, context), actionsRemaining: before.actionsRemaining });
    }, swap(blank, actor));
}

/*
    Every way the option can go, each with its chance and the board it leaves. An automatic option's
    damage is split per target, but its conditions belong to the option as a whole, so they are one
    branch with no target.
*/
function branchesOf({ blank, hero, outcome, context }: {
    blank: Combatant[]; hero: Combatant; outcome: ActionOutcome; context: ActionContext;
}): Branch[] {
    const rolled = outcome.perTarget.flatMap(({ id, degrees }) => degrees
        .filter(d => d.chance > 0)
        .map(d => ({
            targetId: id, degree: d.degree, chance: d.chance, damage: d.damage, held: heldThroughout(d.conditions),
            world: d.conditions.length || d.spends.length ? landDegree(blank, hero, id, d, context) : blank,
        })));
    if (!outcome.applied) return rolled;
    const chance = outcome.perTarget[0]?.degrees[0]?.chance ?? 1;
    const world = landAutomatic(blank, hero, outcome.applied, context);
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

//How many of the party's attacks some result makes better, and by how much on average
function helpedAttacks(branches: PlayedBranch[], blankLedger: LedgerEntry[]) {
    const plain = new Map(blankLedger.filter(e => e.kind === "attack").map(e => [e.key, e.amount]));
    const gains = new Map<string, number>();
    for (const { ledger, chance } of branches) {
        for (const entry of ledger) {
            if (entry.kind !== "attack" || entry.by !== "hero") continue;
            const before = plain.get(entry.key);
            if (before === undefined) continue;
            const gain = chance * (entry.amount - before);
            if (gain > NEGLIGIBLE) gains.set(entry.key, (gains.get(entry.key) ?? 0) + gain);
        }
    }
    const total = [...gains.values()].reduce((sum, gain) => sum + gain, 0);
    return { attacksHelped: gains.size, gainPerAttack: gains.size ? total / gains.size : 0 };
}

const healthOf = (char: Combatant) => (char.stats.currentHealth ?? 0) + (char.stats.tempHP ?? 0);

//The same damage with each enemy counted only as far as the hit points it has left
function withinHealth({ foes, idleLedger, blankLedger, branches }: {
    foes: Combatant[]; idleLedger: LedgerEntry[]; blankLedger: LedgerEntry[]; branches: PlayedBranch[];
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

function judge(option: WorthOption, { begun, hero, round, outcomes, playOn, idleLedger, foes, foeIds, heroIds }: Bench) {
    const targets = (option.targetIds ?? []).flatMap(id => begun.find(c => c.id === id) ?? []);
    const outcome = outcomes({ actor: hero, targets, action: option });
    if (!outcome) return null;

    const context = { actorId: hero.id, actorName: hero.name, actorSide: hero.side, round, actionName: option.name };
    const blank = spendOption(begun, hero, outcome);
    const blankLedger = playOn(blank);
    const blankDealt = dealtTo(blankLedger, foeIds);
    const blankTaken = dealtTo(blankLedger, heroIds);

    const branches = branchesOf({ blank, hero, outcome, context }).map(branch => {
        const ledger = branch.world === blank ? blankLedger : playOn(branch.world);
        const damage = foeIds.has(branch.targetId) ? branch.damage : 0;
        //An area over the party's own side costs them what it deals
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
        actionsAvailable: actionsLeft(hero),
        targets: targets.length,
        area: outcome.module.targetType === "aoe",
        direct, leftover, setUp,
        total: direct + leftover + setUp,
        prevented: average(b => b.prevented) + dealtTo(idleLedger, heroIds) - blankTaken,
        //An action with no roll has nothing to break down by degree
        degrees: outcome.applied ? [] : degreeSummary(branches, targets.length),
        ...helpedAttacks(branches, blankLedger),
        ...withinHealth({ foes, idleLedger, blankLedger, branches }),
        heldThroughout: [...new Set(branches.flatMap(b => b.held))],
    };
}

/*
    options: two of { type, name, castRank, targetIds }. usual: what each creature repeats every turn, as
    { [id]: { type, name, times, targetId } }. bonuses: { [sourceID]: { offensive, defensive } }.
    An option that names nothing this hero can use comes back null, and there is then nothing to compare.
*/
export function compareWorth({
    combatants, order, heroId, round = 1, options, usual = {}, bonuses = {}, catalog, foesOffGuard = false,
}: Comparison) {
    const { order: fromHero, lastOfRound, begun } = setUpBoard({ combatants, order, heroId, round, foesOffGuard });
    const outcomes = makeOutcomes({ catalog, bonuses });
    const playOn = (from: Combatant[], heroActs = true) =>
        play({ combatants: from, order: fromHero, lastOfRound, round, usual, outcomes, heroActs });

    const foes = begun.filter(c => c.side === "foe");
    const shared: Bench = {
        begun, round, outcomes, playOn, foes,
        hero: byId(begun, heroId),
        idleLedger: playOn(begun, false),
        foeIds: new Set(foes.map(c => c.id)),
        heroIds: new Set(begun.filter(c => c.side === "hero").map(c => c.id)),
    };
    const judged = options.map(option => judge(option, shared));
    return { options: judged, ...compareOptions(judged) };
}
