/*
    The scenario: the matchup a run is of.

    It is not the plan, and that distinction is load bearing. The questions people ask are about a
    matchup ("is the swashbuckler weaker than the fighter"), and a plan is one side of it. So the
    scenario is addressed by slot rather than by character, and a comparison is the same scenario with
    a different occupant in one slot and everything else held still: same foes, same starting
    conditions, same rounds, same seed, same assumptions.

    Validation lives here rather than in the controller so an editor and a run refuse the same things.
*/

import { planProblems, normaliseLine } from "./plan/select.js";
import { OUT_RULES } from "./outcome.js";

export const SCENARIO_SCHEMA_VERSION = 1;

//Caps the server holds rather than trusting the client with (planModeDesign D6)
export const LIMITS = Object.freeze({
    runs: 2000,
    roundCap: 20,
    combatants: 12,
    lines: 40,
});

export const DEFAULTS = Object.freeze({
    runs: 1000,
    roundCap: 10,
    outRule: OUT_RULES.ZERO_HP,
});

/*
    The assumptions the board would have answered, declared per creature and drawn once per turn
    (planMode section 4). An assumption nobody declared is a lie the readout tells quietly, so they are
    stored with the scenario and printed with the result.
*/
const emptyAssumptions = () => ({ flanking: {}, spendsMoving: {}, inReach: {}, rangeIncrement: {}, aoeCatches: {} });

export function normaliseSlot(slot) {
    return {
        id: slot.id,
        label: slot.label ?? slot.id,
        characterId: slot.characterId ?? null,
        //Nothing on the character sheet records it, so it is a premise of the matchup like any other
        critSpec: slot.critSpec === true,
        plan: { lines: (slot.plan?.lines ?? []).map(normaliseLine) },
    };
}

export function normaliseScenario(scenario = {}) {
    return {
        schemaVersion: SCENARIO_SCHEMA_VERSION,
        name: scenario.name ?? "Untitled scenario",
        seed: Number.isFinite(scenario.seed) ? Math.trunc(scenario.seed) : 1,
        runs: Number.isFinite(scenario.runs) ? Math.trunc(scenario.runs) : DEFAULTS.runs,
        roundCap: Number.isFinite(scenario.roundCap) ? Math.trunc(scenario.roundCap) : DEFAULTS.roundCap,
        outRule: scenario.outRule === OUT_RULES.DYING ? OUT_RULES.DYING : DEFAULTS.outRule,
        heroes: (scenario.heroes ?? []).map(normaliseSlot),
        foes: (scenario.foes ?? []).map(normaliseSlot),
        initiative: scenario.initiative?.mode === "fixed"
            ? { mode: "fixed", order: scenario.initiative.order ?? [] }
            : { mode: "rolled" },
        assumptions: { ...emptyAssumptions(), ...(scenario.assumptions ?? {}) },
    };
}

const fraction = (v) => Number.isFinite(v) && v >= 0 && v <= 1;

/*
    Everything wrong with a scenario, as a list. The action names are only checked when a catalog is
    handed over, because an editor mid-edit is allowed to reference a weapon the author has not built
    yet; a run is not, and passes one.
*/
export function scenarioProblems(scenario, { catalogsBySlot = null } = {}) {
    const problems = [];
    const slots = [...(scenario.heroes ?? []), ...(scenario.foes ?? [])];

    if (!scenario.name?.trim()) problems.push("a scenario needs a name, so it can be found again");
    if (slots.length === 0) problems.push("a scenario needs someone in it");
    if (slots.length > LIMITS.combatants) problems.push(`at most ${LIMITS.combatants} creatures in a scenario`);
    if ((scenario.heroes ?? []).length === 0) problems.push("a fight needs a side to be run from");
    if ((scenario.foes ?? []).length === 0) problems.push("a fight needs something to fight");

    if (!(scenario.runs >= 1 && scenario.runs <= LIMITS.runs)) {
        problems.push(`runs has to be between 1 and ${LIMITS.runs}`);
    }
    if (!(scenario.roundCap >= 1 && scenario.roundCap <= LIMITS.roundCap)) {
        problems.push(`the round cap has to be between 1 and ${LIMITS.roundCap}`);
    }

    const slotIds = new Set(slots.map(s => s.id));
    const seenSlots = new Set();
    for (const slot of slots) {
        const where = slot.id ?? "(a slot with no id)";
        if (!slot.id) problems.push("every slot needs an id: it is what a comparison holds still");
        else if (seenSlots.has(slot.id)) problems.push(`two slots share the id "${slot.id}"`);
        seenSlots.add(slot.id);

        if (!slot.characterId) problems.push(`${where}: no character in the slot`);
        if ((slot.plan?.lines ?? []).length > LIMITS.lines) {
            problems.push(`${where}: a plan of more than ${LIMITS.lines} lines is not a plan, it is a program`);
        }
        const catalog = catalogsBySlot?.[slot.id] ?? null;
        for (const problem of planProblems(slot.plan, { catalog })) problems.push(`${where}: ${problem}`);

        /*
            A line aiming at a slot nobody filled resolves to nobody, and nothing downstream can say so:
            in the line table it reads as a line that was illegal in all thousand runs, which is what a
            line aimed at a creature that keeps dying looks like too. targetingProblem cannot catch it,
            because a line does not know which scenario it is in.
        */
        for (const line of slot.plan?.lines ?? []) {
            const aim = line.targeting;
            if (aim?.rule === "namedSlot" && aim.slotId && !slotIds.has(aim.slotId)) {
                problems.push(`${where}: ${line.id ?? "a line"} aims at "${aim.slotId}", which is nobody in this scenario`);
            }
        }
    }
    //Every assumption is a probability except the range increment, which is which increment
    for (const [key, perSlot] of Object.entries(scenario.assumptions ?? {})) {
        for (const [slotId, value] of Object.entries(perSlot ?? {})) {
            if (key === "rangeIncrement") {
                if (!(Number.isFinite(value) && value >= 1 && value <= 6)) {
                    problems.push(`${slotId}: a range increment is 1 to 6`);
                }
            } else if (key === "aoeCatches") {
                if (!(Number.isFinite(value) && value >= 0)) problems.push(`${slotId}: aoeCatches is a count`);
            } else if (!fraction(value)) {
                problems.push(`${slotId}: ${key} is a chance between 0 and 1`);
            }
        }
    }

    return problems;
}

/*
    The premises two runs have to share before their numbers can be put beside each other. Printed with
    every result, because it is the readout's job to say when two runs are not comparable rather than
    the user's job to remember what they set up an hour ago.
*/
export const premisesOf = (scenario) => ({
    seed: scenario.seed,
    runs: scenario.runs,
    roundCap: scenario.roundCap,
    outRule: scenario.outRule,
    initiative: scenario.initiative?.mode,
    assumptions: scenario.assumptions,
    pins: [...(scenario.heroes ?? []), ...(scenario.foes ?? [])].flatMap(slot =>
        (slot.plan?.lines ?? [])
            .filter(l => l.pin)
            .map(l => ({ slotId: slot.id, lineId: l.id, pinnedTo: l.pin }))),
    //Named on the face of the readout rather than in a tooltip, until they exist
    notModelled: ["reactions", "temporary immunity to Demoralize", "position, except as declared assumptions"],
});
