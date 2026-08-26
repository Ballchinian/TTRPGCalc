import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/*
    The scenario being authored.

    Persisted because writing a plan is a sitting-down job and a refresh in the middle of one should
    not cost the list. Kept apart from the scenarios stored on the server: this is the one being
    edited, which may never have been saved and may not be worth saving.

    Lines are held partial on purpose. `normaliseLine` fills in everything an author has not said, so
    the editor never invents a default of its own and then has it mean something: a line with no `once`
    is a line whose author did not answer that question, and the server is the one that decides what
    the absence comes to.
*/

/*
    Mirrors of the server's caps (backend/modules/encounter/scenario.js), which refuses past them
    regardless. This copy only drives what the controls allow and what the page says about them.
*/
export const LIMITS = Object.freeze({ runs: 2000, roundCap: 20, combatants: 12, lines: 40 });
export const DEFAULTS = Object.freeze({ runs: 1000, roundCap: 10, seed: 1 });

export const emptyScenario = () => ({
    name: "Untitled scenario",
    seed: DEFAULTS.seed,
    runs: DEFAULTS.runs,
    roundCap: DEFAULTS.roundCap,
    outRule: "zeroHP",
    initiative: { mode: "rolled" },
    heroes: [],
    foes: [],
    //Per assumption, then per slot: the shape the scenario stores and the run draws from
    assumptions: { flanking: {}, spendsMoving: {}, inReach: {}, rangeIncrement: {}, aoeCatches: {} },
});

const sideKey = (side) => (side === "foe" ? "foes" : "heroes");
const allSlots = (scenario) => [...(scenario.heroes ?? []), ...(scenario.foes ?? [])];

const slugOf = (text) => String(text ?? "line").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "line";

//Unique within the thing it names, because a slot id is what a comparison holds still and a line id is
//what the readout prints back at the author
const uniqueId = (wanted, taken) => {
    if (!taken.includes(wanted)) return wanted;
    let n = 2;
    while (taken.includes(`${wanted}-${n}`)) n += 1;
    return `${wanted}-${n}`;
};

export const newSlot = (side, taken) => ({
    id: uniqueId(side === "foe" ? "foe" : "hero", taken),
    label: "",
    characterId: null,
    critSpec: false,
    plan: { lines: [] },
});

export const newLine = (action, taken) => ({
    id: uniqueId(slugOf(action?.name), taken),
    action,
    targeting: null,
    answers: {},
    when: [],
    once: null,
    pin: null,
    onIllegal: "skip",
});

//Rewrites one slot in whichever side holds it, leaving the other side alone
const withSlot = (scenario, slotId, change) => {
    const patch = (list) => (list ?? []).map(slot => (slot.id === slotId ? change(slot) : slot));
    return { ...scenario, heroes: patch(scenario.heroes), foes: patch(scenario.foes) };
};

const withLines = (scenario, slotId, change) => withSlot(scenario, slotId, slot => ({
    ...slot,
    plan: { ...slot.plan, lines: change(slot.plan?.lines ?? []) },
}));

export const usePlanModeStore = create(
    persist(
        (set, get) => ({
            scenario: emptyScenario(),
            //The stored scenario this is a copy of, when it came from one. Null for an unsaved draft.
            scenarioId: null,
            savedName: null,

            reset: () => set({ scenario: emptyScenario(), scenarioId: null, savedName: null }),

            //A scenario off the server becomes the one being edited, and remembers where it came from
            adopt: (scenario, { id = null, name = null } = {}) => set({
                scenario: { ...emptyScenario(), ...scenario },
                scenarioId: id,
                savedName: name ?? scenario?.name ?? null,
            }),

            setField: (key, value) => set(state => ({ scenario: { ...state.scenario, [key]: value } })),

            addSlot: (side) => set(state => {
                const taken = allSlots(state.scenario).map(s => s.id);
                if (taken.length >= LIMITS.combatants) return {};
                const key = sideKey(side);
                return {
                    scenario: {
                        ...state.scenario,
                        [key]: [...(state.scenario[key] ?? []), newSlot(side, taken)],
                    },
                };
            }),

            /*
                Removing a slot takes its assumptions with it. A chance left behind under an id nobody
                occupies would be printed in the premises of every later run as a declared assumption
                about a creature that is not in the fight.
            */
            removeSlot: (slotId) => set(state => {
                const drop = (list) => (list ?? []).filter(slot => slot.id !== slotId);
                const assumptions = Object.fromEntries(
                    Object.entries(state.scenario.assumptions ?? {}).map(([key, perSlot]) => {
                        const { [slotId]: gone, ...rest } = perSlot ?? {};
                        return [key, rest];
                    }),
                );
                return {
                    scenario: {
                        ...state.scenario,
                        heroes: drop(state.scenario.heroes),
                        foes: drop(state.scenario.foes),
                        assumptions,
                        initiative: state.scenario.initiative?.mode === "fixed"
                            ? { mode: "fixed", order: (state.scenario.initiative.order ?? []).filter(id => id !== slotId) }
                            : state.scenario.initiative,
                    },
                };
            }),

            updateSlot: (slotId, patch) => set(state => ({
                scenario: withSlot(state.scenario, slotId, slot => ({ ...slot, ...patch })),
            })),

            setAssumption: (slotId, key, value) => set(state => ({
                scenario: {
                    ...state.scenario,
                    assumptions: {
                        ...state.scenario.assumptions,
                        //An assumption cleared is removed rather than stored as zero, which is a declaration
                        [key]: value === null || value === ""
                            ? Object.fromEntries(Object.entries(state.scenario.assumptions?.[key] ?? {}).filter(([id]) => id !== slotId))
                            : { ...(state.scenario.assumptions?.[key] ?? {}), [slotId]: value },
                    },
                },
            })),

            addLine: (slotId, action) => set(state => {
                const slot = allSlots(state.scenario).find(s => s.id === slotId);
                const lines = slot?.plan?.lines ?? [];
                if (lines.length >= LIMITS.lines) return {};
                return {
                    scenario: withLines(state.scenario, slotId, list =>
                        [...list, newLine(action, list.map(l => l.id))]),
                };
            }),

            updateLine: (slotId, lineId, patch) => set(state => ({
                scenario: withLines(state.scenario, slotId, list =>
                    list.map(line => (line.id === lineId ? { ...line, ...patch } : line))),
            })),

            removeLine: (slotId, lineId) => set(state => ({
                scenario: withLines(state.scenario, slotId, list => list.filter(line => line.id !== lineId)),
            })),

            /*
                Order is the whole language. The list is read top to bottom and the first line that can
                fire does, so moving a row is not a cosmetic act: it is the edit that changes what the
                plan means most.
            */
            moveLine: (slotId, from, to) => set(state => ({
                scenario: withLines(state.scenario, slotId, list => {
                    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
                    const next = [...list];
                    next.splice(to, 0, next.splice(from, 1)[0]);
                    return next;
                }),
            })),

            //A drafted list replaces the slot's plan wholesale: it is an offer, and half-adopting one is worse
            setPlan: (slotId, plan) => set(state => ({
                scenario: withSlot(state.scenario, slotId, slot => ({
                    ...slot,
                    plan: { lines: plan?.lines ?? [] },
                })),
            })),

            slotById: (slotId) => allSlots(get().scenario).find(s => s.id === slotId) ?? null,
        }),
        {
            name: 'planMode_v1',
            partialize: (state) => ({
                scenario: state.scenario, scenarioId: state.scenarioId, savedName: state.savedName,
            }),
        },
    ),
);

export const slotsOf = allSlots;
