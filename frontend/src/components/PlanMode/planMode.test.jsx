import { describe, test, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PlanMode from "./PlanMode";
import Readout from "./Readout";
import ReplayDiff from "./ReplayDiff";
import LineRow from "./LineRow";
import { usePlanModeStore, emptyScenario } from "../../store/planModeStore";

/*
    The pages of plan mode, rendered.

    Every one of these reads a shape produced somewhere else: the aggregate off a run, the diff off a
    replay, the option list off the plan options endpoint. A smoke test is what catches the case where
    one of those shapes moves and takes a page down with it, which is exactly the failure the readout
    cannot afford: a number that does not render is obvious, and a section that silently does not is
    a premise nobody was shown.

    Rendered to static markup rather than into a DOM, matching Guide's onboarding test: jsdom does not
    load in this install, and nothing asserted here needs a document.
*/

const markup = (ui) => renderToStaticMarkup(ui).replaceAll("&#x27;", "'").replaceAll("&quot;", '"');

beforeEach(() => {
    usePlanModeStore.setState({ scenario: emptyScenario(), scenarioId: null, savedName: null });
});

describe("the page", () => {
    test("says where the loop is the wrong tool, on the way in rather than after a wait", () => {
        const html = markup(<PlanMode />);
        expect(html).toContain("wrong tool for one roll");
        expect(html).toContain("closed form");
    });

    test("says where average went, because it is absent rather than forgotten", () => {
        expect(markup(<PlanMode />)).toContain("Average is not one of the choices here");
    });

    test("an empty scenario asks for someone to be in the fight rather than offering a run", () => {
        const html = markup(<PlanMode />);
        expect(html).toContain("Nobody is in this fight yet");
        expect(html).toContain("every slot needs somebody in it first");
    });

    test("a scenario with a slot in it offers the run, at the count the interval is quoted for", () => {
        usePlanModeStore.setState({
            scenario: {
                ...emptyScenario(),
                heroes: [{ id: "hero", label: "", characterId: "c1", critSpec: false, plan: { lines: [] } }],
            },
        });
        expect(markup(<PlanMode />)).toContain("Run 1000 fights");
    });
});

//--- the readout ---

const distribution = (median) => ({
    n: 1000, min: 1, max: 9, mean: median + 0.2, median,
    p10: median - 1, p25: median, p75: median + 1, p90: median + 2,
    meanInterval: [median - 0.1, median + 0.5],
    histogram: [{ from: 2, to: 2, count: 120 }, { from: 3, to: 3, count: 480 }, { from: 4, to: 4, count: 400 }],
});

const runResult = {
    premises: {
        seed: 7, runs: 1000, roundCap: 10, outRule: "zeroHP", initiative: "rolled",
        assumptions: { flanking: { striker: 0.5 } },
        pins: [{ slotId: "striker", lineId: "rapier", pinnedTo: "criticalSuccess" }],
        notModelled: ["reactions", "temporary immunity to Demoralize"],
        ran: 1000, asked: 1000, stoppedEarly: false, failures: [], elapsedMs: 1700,
    },
    outcomes: { of: 1000, heroesWin: 702, foesWin: 268, mutualDefeat: 0, unfinished: 30 },
    rounds: distribution(3),
    byActor: {
        striker: {
            slotId: "striker", label: "Valeros",
            damageDealt: distribution(48), rawDamageDealt: distribution(56), damageTaken: distribution(31),
            downedIn: 98,
        },
    },
    lines: [{
        slotId: "striker", lineId: "rapier", action: { name: "Rapier", type: "weapon" }, pinnedTo: null,
        fired: 2400, firedIn: 1000, of: 1000, illegal: 31, guardFailed: 279, spent: 4200, unanswered: 0,
        outcomes: { criticalSuccess: 200, success: 1000, failure: 900, criticalFailure: 300 },
    }, {
        slotId: "striker", lineId: "never", action: { name: "Demoralize", type: "global_action" }, pinnedTo: null,
        fired: 0, firedIn: 0, of: 1000, illegal: 0, guardFailed: 1000, spent: 0, unanswered: 0, outcomes: {},
    }],
    conditions: [{ slug: "frightened", appliedByAction: "Demoralize", on: "foe-1", landings: 431, landedIn: 380, of: 1000 }],
    assumptionsHeld: { striker: { flanking: { held: 840, of: 1750 }, spendsMoving: { held: 0, of: 1750 }, inReach: { held: 1750, of: 1750 } } },
};

describe("the readout", () => {
    const html = markup(<Readout result={runResult} />);

    test("prints frequencies as counts, because half a condition is not a thing that happens", () => {
        expect(html).toContain("702 of 1000");
        expect(html).toContain("380 of 1000");
        expect(html).not.toContain("70.2%");
    });

    test("damage taken never appears without the runs that creature went down in", () => {
        expect(html).toContain("Went down in");
        expect(html).toContain("98 of 1000");
    });

    test("the premises are on the face of it, including the rules nobody modelled", () => {
        expect(html).toContain("The premises these numbers are of");
        expect(html).toContain("temporary immunity to Demoralize");
        expect(html).toContain("striker flanking 0.5");
    });

    test("a pinned line says what a pin costs, rather than only that there was one", () => {
        expect(html).toContain("striker/rapier to criticalSuccess");
        expect(html).toContain("fixes everything the outcome pays for");
    });

    test("a run stopped at the cap is counted and kept out of the rounds", () => {
        expect(html).toContain("Still going at the cap");
        expect(html).toContain("30 of 1000");
        expect(html).toContain("over the fights that finished");
    });

    /*
        A line absent from the table is indistinguishable from a line the author never wrote, which is
        why the table is built from the plan rather than from what the runs happened to touch.
    */
    test("a line that never fired keeps its row and says so", () => {
        expect(html).toContain("never");
        expect(html).toContain("Demoralize");
    });

    test("the passed-over columns say they count selection passes rather than turns", () => {
        expect(html).toContain("count selection passes rather than turns");
    });
});

//--- the replay diff ---

const diffResult = {
    ran: true, complete: false, decisionsMatched: false, decisionDivergedAt: 1,
    of: 3, took: 3, matched: 2, divergedAt: 1,
    steps: [
        {
            index: 0, matched: true, kind: null, why: null,
            recorded: { round: 1, slotId: "striker", action: { name: "Rapier", type: "weapon" }, answers: { strikeRider: "finisher" }, targetSlotIds: ["foe-1"], outcomes: { "foe-1": "success" } },
            replayed: { round: 1, slotId: "striker", lineId: "rapier", action: { name: "Rapier", type: "weapon" }, answers: { strikeRider: "finisher" }, targetSlotIds: ["foe-1"], outcomes: { "foe-1": "success" }, pinnedTo: { "foe-1": "success" } },
        },
        {
            index: 1, matched: false, kind: "answers",
            why: 'strikeRider was "finisher" and is now null',
            recorded: { round: 1, slotId: "striker", action: { name: "Rapier", type: "weapon" }, answers: { strikeRider: "finisher" }, targetSlotIds: ["foe-1"], outcomes: {} },
            replayed: { round: 1, slotId: "striker", lineId: "rapier", action: { name: "Rapier", type: "weapon" }, answers: {}, targetSlotIds: ["foe-1"], outcomes: {}, pinnedTo: null },
        },
        {
            index: 2, matched: true, kind: null, why: null,
            recorded: { round: 2, slotId: "foe-1", action: { name: "Club", type: "weapon" }, answers: {}, targetSlotIds: ["striker"], outcomes: { striker: "failure" } },
            replayed: { round: 2, slotId: "foe-1", lineId: "club", action: { name: "Club", type: "weapon" }, answers: {}, targetSlotIds: ["striker"], outcomes: { striker: "failure" }, pinnedTo: { striker: "failure" } },
        },
    ],
    drafted: ["striker"],
    notes: [{ slotId: "striker", lineId: "rapier", note: "taken once in the whole fight: consider once perEncounter" }],
    caveats: ["damage is not pinned, only the degree each roll came to, so the replayed fight drifts from the recorded one in hit points and can end a step early or late"],
    run: { rounds: 3, outcome: "heroesWin" },
    problems: [],
};

describe("the replay diff", () => {
    test("names the step the two fights part at, in the author's terms", () => {
        const html = markup(<ReplayDiff result={diffResult} />);
        expect(html).toContain("part at step 2");
        expect(html).toContain("the same action, answered differently");
        expect(html).toContain('strikeRider was "finisher" and is now null');
    });

    test("says the first divergence is the finding, so twenty rows are not twenty problems", () => {
        expect(markup(<ReplayDiff result={diffResult} />)).toContain("The first divergence is the finding");
    });

    test("carries the caveat about damage, which is why a tail can differ for no reason", () => {
        expect(markup(<ReplayDiff result={diffResult} />)).toContain("damage is not pinned");
    });

    test("a clean diff on a drafted plan is not read as a clean author", () => {
        const clean = { ...diffResult, complete: true, decisionsMatched: true, decisionDivergedAt: null, divergedAt: null, matched: 3 };
        const html = markup(<ReplayDiff result={clean} />);
        expect(html).toContain("every step of it");
        expect(html).toContain("What the drafter declined to decide for you");
    });

    test("a recording that cannot be lined up says why rather than showing an empty table", () => {
        const html = markup(<ReplayDiff result={{ ran: false, problems: ["two slots hold the same character (foe-1, foe-2), so a replay cannot tell which of them acted"] }} />);
        expect(html).toContain("cannot tell which of them acted");
    });
});

//--- one line of the list ---

const strikeAction = {
    name: "Rapier", type: "weapon", legal: true, cost: 1,
    questions: [{
        id: "strikeRider", label: "Strike", derived: false,
        options: [
            { id: "normal", label: "Plain Strike" },
            { id: "finisher", label: "Finisher", disabled: true, reason: "no panache" },
        ],
        default: "normal",
    }],
};
const illegalAction = { name: "Fireball", type: "spell", legal: false, code: "noSlots", reason: "no rank 3 slots left", questions: [] };

describe("a line of the list", () => {
    const row = (line, problems = []) => markup(
        <LineRow
            line={line} index={0} count={2}
            actions={[strikeAction, illegalAction]}
            slots={[{ id: "foe-1", label: "the ogre" }]}
            conditions={["frightened", "panache"]}
            problems={problems}
            onChange={() => {}} onRemove={() => {}} onMove={() => {}}
        />,
    );

    const plain = { id: "rapier", action: { name: "Rapier", type: "weapon" }, targeting: null, answers: {}, when: [], once: null, pin: null, onIllegal: "skip" };

    /*
        The pattern the spent flourish already set in the simulator: show the option, keep it
        unpickable, say why. An editor that hides what it refuses cannot explain itself, and "why can
        I not pick the Finisher" is the question the whole panache economy turns on.
    */
    test("an action the character cannot take is shown with the reason rather than hidden", () => {
        const html = row(plain);
        expect(html).toContain("Fireball");
        expect(html).toContain("no rank 3 slots left");
        expect(html).toContain("disabled");
    });

    test("an option spent this turn keeps its reason too", () => {
        expect(row(plain)).toContain("Finisher - no panache");
    });

    test("an unanswered question is offered as a choice to make rather than filled in", () => {
        const html = row(plain);
        expect(html).toContain("not answered");
        expect(html).toContain("is-invalid");
    });

    test("a line's guards and flags read off the row without opening it", () => {
        const html = row({
            ...plain, once: "perEncounter", pin: "criticalSuccess",
            when: [{ subject: "self", test: "hasCondition", arg: "panache" }],
        });
        expect(html).toContain("once a fight");
        expect(html).toContain("pinned");
        expect(html).toContain("1 condition");
    });

    test("what the validator refuses is shown on the line it refuses", () => {
        expect(row(plain, ["bonuses.weapon is not a number"])).toContain("bonuses.weapon is not a number");
    });
});
