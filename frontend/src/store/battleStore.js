import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createBattleCharacter, applyRenames, resolveDisplayName, foldResilientSaves } from './battleStoreUtils';
import { OFF_GUARD } from '../data/effectNames';
import { applyDamageToPools } from '../utils/hpPools';
import { buildConditionSource } from '../utils/conditionSource';
import { canAfford, spendResource, refillPool } from '../utils/resources';
import { RECAP_TOGGLE_DEFAULTS } from '../data/recapViews';
import { useGameDataStore } from './gameDataStore';

//Actions a creature refreshes with each round before quickened, slowed and stunned adjust it
const BASE_ACTIONS = 3;

//PF2e initiative tie-break: a foe tied with a PC acts first, so foes sort ahead of heroes
const sideOrder = (entry) => (entry.side === "foe" ? 0 : 1);

//Apply resistance/weakness/immunity to a raw damage value (mirrors backend actionResolution)
const applyDamageMods = (raw, damageType, char) => {
    if (!damageType || raw <= 0) return raw;
    const t = damageType.toLowerCase();
    if ((char.immunities ?? []).some(i => i.toLowerCase() === t)) return 0;
    const res = (char.resistances ?? []).find(r => r.damageType.toLowerCase() === t);
    const wk  = (char.weaknesses  ?? []).find(w => w.damageType.toLowerCase() === t);
    //Weakness first, resistance second, one clamp at the end: subtracting first and
    //clamping there reads 3 damage against resistance 5 and weakness 4 as 4 rather than 2
    let dmg = raw;
    if (wk) dmg += wk.value;
    if (res) dmg -= res.value;
    return Math.max(0, dmg);
};

/*
    off-guard carries no duration of its own: it stands while any condition that granted it stands.
    Run after anything that removes effects. "manual" is a player-toggled source with no backing
    effect, so it survives every sweep.
*/
const syncOffGuard = (char) => {
    const kept = new Set(char.effects.map(e => e.slug));
    const offGuardSources = (char.offGuardSources || []).filter(src => src === "manual" || kept.has(src));
    const effects = offGuardSources.length === 0 ? char.effects.filter(e => e.slug !== OFF_GUARD) : char.effects;
    return { ...char, effects, offGuardSources };
};

/*
    Everything PF2e times to the end of a creature's own turn: persistent damage lands, its recovery
    flat check is rolled, and the conditions that step down a level each turn (frightened, clumsy)
    do so. Called from endTurn for the creature the initiative order is leaving, and from endRound
    for anyone it never reached, which is everyone in a fight run without an order. `flatChecks`
    collects the recovery rolls for the notification. Only reached with autoDecrementConditions on.
*/
const runTurnEnd = (char, round, flatChecks) => {
    let workChar = char;

    const persistEffects = (char.effects || []).filter(e => e.slug.startsWith("persistent ") && e.value > 0);
    if (persistEffects.length > 0) {
        const persistTotal = persistEffects.reduce((sum, e) => {
            const type = e.damageType ?? e.slug.replace("persistent ", "");
            return sum + applyDamageMods(e.value, type, char);
        }, 0);
        if (persistTotal > 0) {
            //Temp HP absorbs persistent damage before real HP
            workChar = { ...char, stats: { ...char.stats, ...applyDamageToPools(char.stats, persistTotal) } };
        }

        //Roll the recovery flat check (default DC 15, or the effect's custom dc)
        const toRemove = new Set();
        persistEffects
            .filter(e => e.duration?.type === "flatCheck")
            .forEach(e => {
                const dc = e.duration?.dc ?? 15;
                const roll = Math.floor(Math.random() * 20) + 1;
                const recovered = roll >= dc;
                flatChecks.push({
                    charName: char.name,
                    effectName: e.slug,
                    amount: e.value,
                    damageType: e.damageType ?? e.slug.replace("persistent ", ""),
                    dc,
                    roll,
                    recovered,
                });
                if (recovered) toRemove.add(e.slug);
            });
        if (toRemove.size > 0) {
            workChar = { ...workChar, effects: (workChar.effects || []).filter(ef => !toRemove.has(ef.slug)) };
        }
    }

    const stepped = workChar.effects
        .map(e => e.duration?.type === "decrement" ? { ...e, value: e.value - 1 } : e)
        .filter(e => e.duration?.type !== "decrement" || e.value > 0);

    //Stamped with the round so the round end knows not to tick this creature a second time
    return syncOffGuard({ ...workChar, effects: stepped, turnEndedRound: round });
};

const defaultState = {
    //Which user the persisted battle belongs to, so another account doesn't load it (see claimForUser)
    ownerUserID: null,
    parties: { heroes: [], foes: [] },
    target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
    action: { selected: "", selectedType: "", targetType: "", choosing: false },
    settings: {
        diceMode: "avg",
        autoActions: true,
        autoMAP: true,
        autoDecrementConditions: true,
        ignoreHP: false,
        capOverkill: false,
        //Strips the card back to name, health, actions and conditions, for a six versus six board
        compactCards: false,
        /*
            Which recap rows are on (see data/recapViews). In settings, and so in localStorage,
            rather than in the recap component: the toggles were being reset on every visit, so a
            reading built up over a fight was thrown away by closing it.
        */
        recapToggles: { ...RECAP_TOGGLE_DEFAULTS },
    },
    round: 1,
    log: {},
    error: "",
    pendingAction: null,
    pendingNichePrompts: [],
    expiringConditions: [],
    persistCheckResults: [],
    /*
        Initiative order. `order` is the rolled/arranged turn list ([] = not rolled), each entry
        { side, id, sourceID, name, perception, roll, total }; `turnIndex` points at whose turn it is.
        Battle data - persists and resets with the battle.
    */
    initiative: { order: [], turnIndex: 0 },
    /*
        { id, name } of the saved-battle slot this battle was loaded from (or was last saved into),
        so the Save dialog can default to updating that slot rather than making the user guess which
        one to overwrite. null for a fresh battle that has never been saved.
    */
    loadedBattle: null,
    /*
        Fingerprint of the battle as it stood the last time it was saved or loaded (see
        battleSnapshot.js). Compared against the live battle to tell whether loading another one would
        throw work away. null means nothing has been saved, so anything present is unsaved.
    */
    lastSavedSignature: null,
};


export const useBattleStore = create(
    persist(
        (set, get) => ({
            ...defaultState,

            //Character management

            addHero: (char) => set(state => {
                const { displayName, renames } = resolveDisplayName(char.characterName, state.parties.heroes, state.parties.foes);
                const { heroes, foes } = applyRenames(state.parties, renames);
                return { parties: { ...state.parties, heroes: [...heroes, createBattleCharacter(char, "hero", displayName)], foes } };
            }),

            addFoe: (char) => set(state => {
                const { displayName, renames } = resolveDisplayName(char.characterName, state.parties.heroes, state.parties.foes);
                const { heroes, foes } = applyRenames(state.parties, renames);
                return { parties: { ...state.parties, foes: [...foes, createBattleCharacter(char, "foe", displayName)], heroes } };
            }),

            //Applies an updater function to a specific character; also keeps selectedTargetCharacters in sync
            updateCharacterInList: (side, id, updater) => set(state => {
                const key = side === "hero" ? "heroes" : "foes";
                const updatedList = state.parties[key].map(c => c.id === id ? updater(c) : c);
                const syncedTargets = state.target.selectedTargetCharacters.map(t =>
                    t.id === id && t.side === side ? (updatedList.find(c => c.id === id) || t) : t
                );
                return {
                    parties: { ...state.parties, [key]: updatedList },
                    target: { ...state.target, selectedTargetCharacters: syncedTargets },
                };
            }),

            deleteCharacterFromList: (side, id) => set(state => {
                const key = side === "hero" ? "heroes" : "foes";
                const nextTarget = { ...state.target };
                if (nextTarget.activeActor?.id === id) nextTarget.activeActor = null;
                nextTarget.selectedTargetCharacters = (nextTarget.selectedTargetCharacters || []).filter(t => t.id !== id);
                return {
                    parties: { ...state.parties, [key]: state.parties[key].filter(c => c.id !== id) },
                    target: nextTarget,
                };
            }),

            //Round management

            /*
                Ends one creature's turn, which is where PF2e puts persistent damage, its recovery
                flat check and the step-down of frightened and clumsy (see runTurnEnd). Driven by
                "Next turn", so it only runs in a fight with an initiative order; without one every
                creature is swept up by endRound instead, which is where all of this used to live.

                Switching the active actor by hand does not end a turn: that is a card click, and a
                click should not be able to deal damage.
            */
            endTurn: (id) => set(state => {
                const ending = [...state.parties.heroes, ...state.parties.foes].find(c => c.id === id);
                if (!ending) return {};
                /*
                    The tick is the part that changes numbers, so it is the part the auto-tracking
                    setting governs, and the part that must not run twice on a turn stepped back to.
                    Clearing the turn's own conditions is neither: it is the boundary itself, and
                    selectTarget clears them the same way when the actor is switched by hand.
                */
                const tickable = state.settings.autoDecrementConditions && ending.turnEndedRound !== state.round;

                const flatChecks = [];
                const tick = c => {
                    const cleared = { ...c, effects: (c.effects || []).filter(e => e.duration?.type !== "currentTurn") };
                    return (tickable && c.id === id) ? runTurnEnd(cleared, state.round, flatChecks) : cleared;
                };
                return {
                    parties: {
                        heroes: state.parties.heroes.map(tick),
                        foes: state.parties.foes.map(tick),
                    },
                    persistCheckResults: flatChecks,
                };
            }),

            /*
                Round-level bookkeeping: actions come back, the attack penalty and the once-per-turn
                riders reset, and the durations counted in rounds tick. The end-of-turn work belongs
                to endTurn, and only lands here for a creature the initiative order never reached
                (no order rolled, or a turn skipped by clicking straight past it).
            */
            endRound: () => set(state => {
                //Collected across all characters; accessible by processChar via closure
                const allFlatCheckResults = [];

                //Which conditions hand out extra actions, read from the effect definitions rather than named here
                const extraActionsBySlug = {};
                (useGameDataStore.getState().globalEffects ?? []).forEach(e => {
                    if (e.extraActions) extraActionsBySlug[e.name.toLowerCase()] = e.extraActions;
                });

                const processChar = (char) => {
                    //Anyone the order reached already ticked on their own turn, stamped by runTurnEnd
                    const owedTurnEnd = state.settings.autoDecrementConditions && char.turnEndedRound !== state.round;
                    const workChar = owedTurnEnd ? runTurnEnd(char, state.round, allFlatCheckResults) : char;

                    const filteredEffects = state.settings.autoDecrementConditions
                        ? workChar.effects
                            .map(e => {
                                if (e.duration?.type === "rounds") return { ...e, duration: { ...e.duration, remaining: (e.duration.remaining ?? 1) - 1 } };
                                return e;
                            })
                            .filter(e => {
                                if (e.duration?.type === "endOfRound")    return false;
                                if (e.duration?.type === "currentTurn")   return false; //also clears at round end
                                if (e.duration?.type === "decrement")     return true; //stepped down at the end of its own turn
                                if (e.duration?.type === "rounds")        return (e.duration.remaining ?? 0) > 0;
                                if (e.duration?.type === "endOfNextTurn") return true;
                                if (e.duration?.type === "startOfNextTurn") return true; //expires on the applier's turn, handled in selectTarget
                                //Sustained expires on the caster's turn like endOfNextTurn, unless they Sustain it there
                                if (e.duration?.type === "sustained")     return true;
                                if (e.duration?.type === "startOfTargetTurn") return true; //expires on the target's turn, handled in selectTarget
                                if (e.duration?.type === "manual")        return true;
                                if (e.duration?.type === "flatCheck")     return true; //stays until flat check succeeds
                                return false; //unknown type, drop rather than accumulate forever
                            })
                        : workChar.effects;

                    const { effects: finalEffects, offGuardSources: newSources } = syncOffGuard({ ...workChar, effects: filteredEffects });

                    /*
                        Start-of-turn actions. Quickened hands its extra action out before stunned and
                        slowed take theirs away: the other order leaves a quickened, slowed 1 creature
                        on two actions rather than the three PF2e gives it.
                    */
                    const extraActions = finalEffects.reduce((sum, e) => sum + (extraActionsBySlug[e.slug] ?? 0), 0);
                    let actionsRemaining = Array(BASE_ACTIONS + extraActions).fill(true);
                    let updatedFinalEffects = finalEffects;
                    const stunnedVal = finalEffects.find(e => e.slug === "stunned")?.value ?? 0;
                    const slowedVal = finalEffects.find(e => e.slug === "slowed")?.value ?? 0;
                    const actionsLost = Math.min(Math.max(stunnedVal, slowedVal), actionsRemaining.length);
                    if (actionsLost > 0) {
                        for (let i = 0; i < actionsLost; i++) {
                            const idx = actionsRemaining.lastIndexOf(true);
                            if (idx !== -1) actionsRemaining[idx] = false;
                        }
                        if (stunnedVal > 0) {
                            const newStunned = stunnedVal - actionsLost;
                            updatedFinalEffects = newStunned <= 0
                                ? finalEffects.filter(e => e.slug !== "stunned")
                                : finalEffects.map(e => e.slug === "stunned" ? { ...e, value: newStunned } : e);
                        }
                    }

                    return {
                        ...workChar,
                        actionsRemaining,
                        mapAttacks: 0,
                        spentRiders: [],
                        effects: updatedFinalEffects,
                        offGuardSources: newSources,
                        //Cleared rather than left at the old round so the stamp only ever means "this round"
                        turnEndedRound: null,
                    };
                };
                return {
                    round: (state.round ?? 1) + 1,
                    log: {},
                    error: "",
                    pendingAction: null,
                    parties: {
                        heroes: state.parties.heroes.map(processChar),
                        foes: state.parties.foes.map(processChar),
                    },
                    persistCheckResults: allFlatCheckResults,
                };
            }),

            clearPersistChecks: () => set({ persistCheckResults: [] }),

            //Initiative

            /*
                Builds the turn order from the current parties. mode "avg" sorts by raw Perception;
                "luck" rolls d20+Perception for each. ("choose" is driven by the tracker UI via
                setInitiativeOrder.) PF2e breaks a tie by side: a foe tied with a PC goes first, and
                tied creatures on the same side choose their order among themselves, which the sort
                leaves to the party list's own order rather than inventing one.
            */
            rollInitiative: (mode) => set(state => {
                const everyone = [...state.parties.heroes, ...state.parties.foes];
                if (everyone.length === 0) return {};
                const entries = everyone.map(c => {
                    const perception = c.stats?.perception ?? 0;
                    const roll = mode === "luck" ? Math.floor(Math.random() * 20) + 1 : null;
                    const total = mode === "luck" ? roll + perception : perception;
                    return { side: c.side, id: c.id, sourceID: c.sourceID, name: c.name, perception, roll, total };
                });
                //Stable sort: same total and same side keeps the party order, for the players to rearrange
                entries.sort((a, b) => (b.total - a.total) || sideOrder(a) - sideOrder(b));
                const first = entries[0];
                return {
                    initiative: { order: entries, turnIndex: 0 },
                    target: { ...state.target, activeActor: first ? { side: first.side, id: first.id, sourceID: first.sourceID } : state.target.activeActor },
                };
            }),

            //Replace the order outright (used by Choose mode and after a manual edit)
            setInitiativeOrder: (order) => set(state => ({
                initiative: { order, turnIndex: 0 },
                target: { ...state.target, activeActor: order[0] ? { side: order[0].side, id: order[0].id, sourceID: order[0].sourceID } : state.target.activeActor },
            })),

            //Drag-to-reorder: move an entry, keeping the same creature highlighted as the current turn
            reorderInitiative: (from, to) => set(state => {
                const order = [...state.initiative.order];
                if (from < 0 || to < 0 || from >= order.length || to >= order.length) return {};
                const currentId = order[state.initiative.turnIndex]?.id;
                const [moved] = order.splice(from, 1);
                order.splice(to, 0, moved);
                const turnIndex = Math.max(0, order.findIndex(e => e.id === currentId));
                return { initiative: { order, turnIndex } };
            }),

            clearInitiative: () => set({ initiative: { order: [], turnIndex: 0 } }),

            //Jump to a specific combatant's turn (click an entry in the tracker)
            setCurrentTurn: (index) => set(state => {
                const cur = state.initiative.order[index];
                if (!cur) return {};
                return {
                    initiative: { ...state.initiative, turnIndex: index },
                    target: { ...state.target, activeActor: { side: cur.side, id: cur.id, sourceID: cur.sourceID } },
                };
            }),

            /*
                Advance to the next combatant. The one being left ends its turn first (persistent
                damage, its flat check, the per-turn step-downs), then wrapping past the last ends
                the round. Sets the new combatant as the active actor.
            */
            nextTurn: () => {
                const { initiative } = get();
                const { order, turnIndex } = initiative;
                if (order.length === 0) return;
                const isWrap = turnIndex + 1 >= order.length;
                if (order[turnIndex]) get().endTurn(order[turnIndex].id);
                /*
                    Both the turn end and the round end write the recovery checks they rolled, and on
                    a wrap they happen a line apart, so the round's are added to the turn's instead of
                    replacing them.
                */
                const fromTurn = isWrap ? get().persistCheckResults : [];
                if (isWrap) get().endRound();
                set(state => {
                    const nextIndex = isWrap ? 0 : turnIndex + 1;
                    const cur = state.initiative.order[nextIndex];
                    return {
                        initiative: { ...state.initiative, turnIndex: nextIndex },
                        target: { ...state.target, activeActor: cur ? { side: cur.side, id: cur.id, sourceID: cur.sourceID } : state.target.activeActor },
                        ...(fromTurn.length > 0 && { persistCheckResults: [...fromTurn, ...state.persistCheckResults] }),
                    };
                });
            },

            //Settings

            updateSetting: (key, value) => set(state => {
                const settings = { ...state.settings, [key]: value };
                //Switching dice mode clears the log since results are mode-specific
                return { settings, ...(key === "diceMode" && { log: {} }) };
            }),

            setRecapToggle: (key, value) => set(state => ({
                settings: {
                    ...state.settings,
                    recapToggles: { ...RECAP_TOGGLE_DEFAULTS, ...state.settings.recapToggles, [key]: value },
                },
            })),

            //Whole reading at once, from a preset. Defaults underneath so a preset written before a
            //toggle existed still leaves every key set.
            setRecapToggles: (toggles) => set(state => ({
                settings: { ...state.settings, recapToggles: { ...RECAP_TOGGLE_DEFAULTS, ...toggles } },
            })),

            //Target and action selection

            toggleTargetActiveActor: () => set(state => ({
                //MAP is NOT reset here, it persists across reselections of the same actor
                //within a round, only resetting when a DIFFERENT actor takes a turn or at endRound
                action: { selected: "", selectedType: "", targetType: "", choosing: false },
                target: {
                    mode: state.target.mode === "activeActor" ? null : "activeActor",
                    activeActor: null,
                    selectedTargetCharacters: [],
                },
            })),

            toggleTargetCharacters: () => set(state => ({
                target: {
                    ...state.target,
                    mode: state.target.mode === "targetCharacters" ? null : "targetCharacters",
                    //Intentionally do NOT clear selectedTargetCharacters, exiting select mode keeps your picks
                },
            })),

            //Handles clicks on character cards for both activeActor and target selection modes
            selectTarget: (side, id, sourceID) => set(state => {
                const { selectedTargetCharacters, mode } = state.target;
                const { targetType } = state.action;
                /*
                    With no mode set a card click still picks targets, as long as the selected action
                    takes them: that is the path walked several times a turn. Choosing the active actor
                    stays behind its button, so a stray click on a card cannot move the turn and reset
                    the previous actor's MAP.
                */
                const effectiveMode = mode
                    ?? ((targetType === "single" || targetType === "aoe") ? "targetCharacters" : null);
                if (!effectiveMode) return {};

                const charList = side === "hero" ? state.parties.heroes : state.parties.foes;
                const selectedChar = charList.find(c => c.id === id);

                if (effectiveMode === "activeActor") {
                    const prev = state.target.activeActor;
                    const isSameActor = prev && prev.id === id;
                    let updatedParties = state.parties;

                    if (!isSameActor) {
                        //Reset MAP and any spent once-per-turn riders on the previous actor when
                        //switching to a DIFFERENT actor
                        if (prev) {
                            const key = prev.side === "hero" ? "heroes" : "foes";
                            updatedParties = {
                                ...updatedParties,
                                [key]: updatedParties[key].map(c => c.id === prev.id ? { ...c, mapAttacks: 0, spentRiders: [] } : c),
                            };
                        }
                        //Clear "currentTurn" conditions from all characters, they belong to the previous actor's turn
                        const clearCurrent = char => ({
                            ...char,
                            effects: (char.effects || []).filter(e => e.duration?.type !== "currentTurn"),
                        });
                        updatedParties = {
                            heroes: updatedParties.heroes.map(clearCurrent),
                            foes: updatedParties.foes.map(clearCurrent),
                        };
                    }

                    //Check for the conditions that run out on this actor's turn, only when auto
                    //condition tracking is on. Only triggers on a subsequent round (appliedRound < currentRound)
                    const newActorId = selectedChar?.id || id;
                    const expiringConditions = [];
                    if (state.settings.autoDecrementConditions) {
                        ["heroes", "foes"].forEach(k => {
                            updatedParties[k].forEach(char => {
                                (char.effects || []).forEach(effect => {
                                    /*
                                        Sustained runs on the endOfNextTurn clock; it just offers the
                                        caster a way to push it on. startOfNextTurn shares the trigger
                                        but is already over by the time the prompt appears, which is
                                        what expiresNow tells the notification.
                                    */
                                    const actorClock = ["endOfNextTurn", "startOfNextTurn", "sustained"].includes(effect.duration?.type);
                                    if (actorClock &&
                                        effect.duration.actorId === newActorId &&
                                        effect.duration.appliedRound < state.round) {
                                        expiringConditions.push({ charId: char.id, charName: char.name, charSide: char.side, effectName: effect.slug, effectNumber: effect.value, actorName: effect.duration.actorName, sustained: effect.duration.type === "sustained", expiresNow: effect.duration.type === "startOfNextTurn" });
                                    }
                                    //startOfTargetTurn expires at the start of the AFFLICTED creature's turn
                                    if (effect.duration?.type === "startOfTargetTurn" &&
                                        char.id === newActorId &&
                                        (effect.duration.appliedRound ?? state.round) < state.round) {
                                        expiringConditions.push({ charId: char.id, charName: char.name, charSide: char.side, effectName: effect.slug, effectNumber: effect.value, actorName: char.name });
                                    }
                                });
                            });
                        });
                    }
                    return {
                        parties: updatedParties,
                        target: { ...state.target, activeActor: selectedChar || { side, id, sourceID }, mode: null },
                        expiringConditions,
                    };
                }

                if (effectiveMode === "targetCharacters") {
                    const alreadySelected = selectedTargetCharacters.find(c => c.side === side && c.id === id);
                    if (alreadySelected) {
                        return { target: { ...state.target, selectedTargetCharacters: selectedTargetCharacters.filter(c => !(c.side === side && c.id === id)) } };
                    }
                    //Single target: always replace rather than append so reentering mode cant stack targets
                    const base = state.action.targetType === "single" ? [] : selectedTargetCharacters;
                    const newTargets = [...base, selectedChar || { side, id, sourceID }];
                    const exitMode = state.action.targetType === "single";
                    return { target: { ...state.target, selectedTargetCharacters: newTargets, mode: exitMode ? null : state.target.mode } };
                }

                return {};
            }),

            //Resources

            //True when the actor can pay for the cast, which an untracked pool always is
            canAffordCast: (ref, cost) => {
                const char = get().getCharByRef(ref);
                return !cost || !char || canAfford(char.resources, cost);
            },

            spendCast: (ref, cost) => {
                if (!ref || !cost) return;
                get().updateCharacterInList(ref.side, ref.id, c => ({ ...c, resources: spendResource(c.resources, cost) }));
            },

            //Back to a full night's rest, for rerunning the same fight without rebuilding the character
            refillResources: (side, id) => get().updateCharacterInList(side, id, c => ({ ...c, resources: refillPool(c.resources) })),

            //Drops targets an action never reached, e.g. the ones a concealment flat check missed
            dropTargets: (ids) => set(state => ({
                target: {
                    ...state.target,
                    selectedTargetCharacters: state.target.selectedTargetCharacters.filter(t => !ids.includes(t.id)),
                },
            })),

            //actionName: selected name; targetType: precomputed by caller; selectedType: "weapon"|"spell"|"global_action"
            setSelectedAction: (selected, targetType, selectedType = "") => set(state => {
                const prevTargetType = state.action.targetType;
                //Clear targets when: going to self (auto-targets actor), or downgrading aoe->single
                //(aoe may have multiple targets selected; single only allows one)
                //Upgrading single->aoe or keeping the same type preserves the existing selection.
                const clearTargets =
                    targetType === "self" ||
                    (prevTargetType === "aoe" && targetType === "single");
                return {
                    action: { ...state.action, selected, selectedType, targetType },
                    target: {
                        ...state.target,
                        mode: null,
                        selectedTargetCharacters: clearTargets ? [] : state.target.selectedTargetCharacters,
                    },
                };
            }),

            setChoosingAction: (choosing) => set(state => ({ action: { ...state.action, choosing } })),

            //Log & error

            setLog: (log) => set({ log }),
            setError: (error) => set({ error }),
            setPendingAction: (data) => set({ pendingAction: data }),
            clearPendingAction: () => set({ pendingAction: null }),
            addNichePrompt: (prompt) => set(state => ({ pendingNichePrompts: [...state.pendingNichePrompts, prompt] })),
            resolveNichePrompt: () => set(state => ({ pendingNichePrompts: state.pendingNichePrompts.slice(1) })),

            //Remove one entry from the expiring notification; if action is "remove" also strips the condition from the character
            dismissExpiringCondition: (charId, effectName, action) => set(state => {
                const remaining = state.expiringConditions.filter(e => !(e.charId === charId && e.effectName === effectName));
                /*
                    Sustaining restamps the round the condition was applied in, which is the clock the
                    expiry check reads, so it comes back round on the caster's next turn instead of now.
                    The action it costs is spent on the caster's card, as the app does not know which of
                    their three this was.
                */
                if (action === "sustain") {
                    const entry = state.expiringConditions.find(e => e.charId === charId && e.effectName === effectName);
                    if (!entry) return { expiringConditions: remaining };
                    const key = entry.charSide === "hero" ? "heroes" : "foes";
                    return {
                        expiringConditions: remaining,
                        parties: {
                            ...state.parties,
                            [key]: state.parties[key].map(c => c.id !== charId ? c : {
                                ...c,
                                effects: (c.effects || []).map(e => e.slug === effectName
                                    ? { ...e, duration: { ...e.duration, appliedRound: state.round ?? 1 } }
                                    : e),
                            }),
                        },
                    };
                }
                if (action !== "remove") return { expiringConditions: remaining };
                const entry = state.expiringConditions.find(e => e.charId === charId && e.effectName === effectName);
                if (!entry) return { expiringConditions: remaining };
                const key = entry.charSide === "hero" ? "heroes" : "foes";
                if (!state.parties[key].some(c => c.id === charId)) return { expiringConditions: remaining };
                const updatedList = state.parties[key].map(c => {
                    if (c.id !== charId) return c;
                    //Drop the dismissed condition and remove it as an off-guard source
                    const newSources = (c.offGuardSources || []).filter(src => src !== effectName);
                    const existingOffGuard = (c.effects || []).find(e => e.slug === OFF_GUARD);
                    let newEffects = (c.effects || []).filter(e => e.slug !== effectName && e.slug !== OFF_GUARD);
                    //Off-guard persists as long as another condition still grants it (e.g. prone, grabbed);
                    //only strip it once no sources remain. This keeps the rule in the store, not the UI.
                    if (newSources.length > 0) {
                        newEffects = [...newEffects, existingOffGuard ?? {
                            slug: OFF_GUARD, value: 1, duration: { type: "manual" },
                            source: buildConditionSource(OFF_GUARD, { round: state.round ?? 1 }),
                        }];
                    }
                    return { ...c, effects: newEffects, offGuardSources: newSources };
                });
                const syncedTargets = state.target.selectedTargetCharacters.map(t =>
                    t.id === charId && t.side === entry.charSide ? (updatedList.find(c => c.id === charId) || t) : t
                );
                return {
                    parties: { ...state.parties, [key]: updatedList },
                    target: { ...state.target, selectedTargetCharacters: syncedTargets },
                    expiringConditions: remaining,
                };
            }),

            //Clears error and exits target mode, called just before resolving a turn
            resetTargetMode: () => set(state => ({ target: { ...state.target, mode: null }, error: "" })),

            //Action economy

            canSpendActions: (ref, cost) => {
                const char = get().getCharByRef(ref);
                if (!char) return false;
                return char.actionsRemaining.filter(Boolean).length >= cost;
            },

            spendActions: ({ side, id }, cost) => {
                get().updateCharacterInList(side, id, c => {
                    const next = [...c.actionsRemaining];
                    for (let i = 0; i < cost; i++) {
                        const idx = next.lastIndexOf(true);
                        if (idx !== -1) next[idx] = false;
                    }
                    return { ...c, actionsRemaining: next };
                });
                //Initiative auto-advance: when the combatant whose turn it is runs out of actions, its
                //turn ends and the next one is up. Deliberately does NOT wrap - ending the round (which
                //ticks durations via endRound) stays a manual "Next turn"/"End Round" press, so it never
                //fires mid-resolution.
                const { initiative } = get();
                const cur = initiative.order[initiative.turnIndex];
                if (cur && cur.side === side && cur.id === id && initiative.turnIndex + 1 < initiative.order.length) {
                    const char = get().getCharByRef({ side, id });
                    if (char && char.actionsRemaining.filter(Boolean).length === 0) {
                        get().endTurn(id);
                        get().setCurrentTurn(initiative.turnIndex + 1);
                    }
                }
            },

            /*
                Conditions bought on the promise of doing nothing obvious. Create a Diversion's
                hidden lasts "until you do anything other than Step, Hide or Sneak", and none of
                those three is an action this app resolves, so anything it does resolve ends them.
                Takes the instance ids the actor held before the action rather than reading the flag
                fresh, so the action that applies one is not also the action that ends it.
            */
            takeObviousAction: ({ side, id }, instanceIds) => {
                if (!instanceIds?.length) return;
                const spent = new Set(instanceIds);
                get().updateCharacterInList(side, id, c => {
                    const effects = (c.effects ?? []).filter(e => !spent.has(e.source?.instanceId));
                    return effects.length === (c.effects ?? []).length ? c : syncOffGuard({ ...c, effects });
                });
            },

            //Utilities

            getCharByRef: (ref) => {
                if (!ref) return null;
                const { parties } = get();
                const list = ref.side === "hero" ? parties.heroes : parties.foes;
                return list.find(c => c.id === ref.id) || null;
            },

            //Reads weapon/spell selections for the active actor from battleSession localStorage key
            getLocalActionNames: () => {
                const { target, parties } = get();
                const activeActor = target.activeActor
                    ? (target.activeActor.side === "hero" ? parties.heroes : parties.foes)
                        .find(c => c.id === target.activeActor.id)
                    : null;
                try {
                    const session = JSON.parse(localStorage.getItem("battleSession") || "{}");
                    const actorSession = session?.[activeActor?.sourceID];
                    return {
                        selectedWeapons: Array.isArray(actorSession?.selectedWeapons) ? actorSession.selectedWeapons : [],
                        selectedSpells:  Array.isArray(actorSession?.selectedSpells)  ? actorSession.selectedSpells  : [],
                    };
                } catch (err) {
                    console.warn("Failed to parse battleSession:", err);
                    return { selectedWeapons: [], selectedSpells: [] };
                }
            },

            //Updates base stats for all persisted party members from fresh DB data, preserving live battle state
            syncPartyStats: (freshChars) => set(state => {
                const bySourceID = Object.fromEntries(freshChars.map(c => [c._id, c]));
                const syncChar = (char) => {
                    const fresh = bySourceID[char.sourceID];
                    if (!fresh) return char;
                    return {
                        ...char,
                        stats: {
                            ...foldResilientSaves(fresh.stats),
                            maxHealth: fresh.stats.attributes?.hp ?? char.stats.maxHealth ?? 0,
                            currentHealth: char.stats.currentHealth,
                            tempHP: char.stats.tempHP ?? 0, //preserve live temp HP across a character edit
                        },
                        resistances: fresh.resistances ?? [],
                        weaknesses: fresh.weaknesses ?? [],
                        immunities: fresh.immunities ?? [],
                        classOption: fresh.classOption ?? char.classOption ?? null,
                    };
                };
                return {
                    parties: {
                        heroes: state.parties.heroes.map(syncChar),
                        foes:   state.parties.foes.map(syncChar),
                    },
                };
            }),

            //Records which saved-battle slot the live battle belongs to (set on Load and after a Save).
            //Pass null to detach (e.g. when the loaded slot is deleted) so the next Save starts fresh.
            setLoadedBattle: (loadedBattle) => set({ loadedBattle }),

            setLastSavedSignature: (lastSavedSignature) => set({ lastSavedSignature }),

            //Used by "New Encounter", clears recap is handled by recapStore
            resetRound: () => set({ round: 1 }),

            //Claims the persisted battle for a user on login. Only wipes it when a DIFFERENT user owned
            //it (prevents one account loading another's battle); the same user keeps their battle.
            //Returns true if the battle was reset, so the caller can also clear the recap.
            claimForUser: (userID) => {
                const prev = get().ownerUserID;
                const changed = !!prev && !!userID && prev !== userID;
                if (changed) get().resetBattle();
                set({ ownerUserID: userID });
                return changed;
            },

            //Resets all battle state except settings; recap clearing is handled by recapStore
            resetBattle: () => set({
                parties: { heroes: [], foes: [] },
                target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
                action: { selected: "", selectedType: "", targetType: "", choosing: false },
                round: 1,
                log: {},
                error: "",
                pendingAction: null,
                pendingNichePrompts: [],
                expiringConditions: [],
                persistCheckResults: [],
                initiative: { order: [], turnIndex: 0 },
                loadedBattle: null,
                lastSavedSignature: null,
            }),
        }),
        {
            //_v2: bumped when the stored shape changed (Foundry-aligned outcome keys, damage
            //category, slug/value conditions, namespaced stats) - discards incompatible old state
            name: 'battleData_v2',
            /*
                version 1: the Rotation Lab / Action Builder was removed - coerce its dice mode back
                to "avg" and drop the stale actionBuilder plan data from any persisted battle.
                version 2: recap toggles moved into settings, so a battle saved before that has none.
                persist replaces the whole settings object, which is why a missing nested key cannot
                be left to the defaults. showDamageModifiers was the one recap toggle that already
                persisted; it is now recapToggles.dmgModifiers, so its old value is carried over.
                version 3: off-guard became one hypothesis among several, so the offGuard toggle is
                now hypotheticals. Same row, wider contents, so the stored setting carries over.
            */
            version: 3,
            migrate: (persisted) => {
                if (!persisted) return persisted;
                if (persisted.settings?.diceMode === "actionBuilder") {
                    persisted.settings = { ...persisted.settings, diceMode: "avg" };
                }
                if (!persisted.settings?.recapToggles) {
                    persisted.settings = {
                        ...persisted.settings,
                        recapToggles: {
                            ...RECAP_TOGGLE_DEFAULTS,
                            dmgModifiers: persisted.settings?.showDamageModifiers ?? RECAP_TOGGLE_DEFAULTS.dmgModifiers,
                        },
                    };
                }
                if (persisted.settings?.recapToggles && !("hypotheticals" in persisted.settings.recapToggles)) {
                    const { offGuard, ...rest } = persisted.settings.recapToggles;
                    persisted.settings = {
                        ...persisted.settings,
                        recapToggles: { ...rest, hypotheticals: offGuard ?? RECAP_TOGGLE_DEFAULTS.hypotheticals },
                    };
                }
                delete persisted.settings?.showDamageModifiers;
                delete persisted.actionBuilder;
                return persisted;
            },
            //Only persist the state shape, not the action functions
            partialize: (state) => ({
                ownerUserID: state.ownerUserID,
                parties: state.parties,
                target: {
                    activeActor: state.target.activeActor,
                    selectedTargetCharacters: state.target.selectedTargetCharacters,
                    //mode excluded: UI selection mode that must reset on reload
                },
                action: {
                    selected: state.action.selected,
                    selectedType: state.action.selectedType,
                    targetType: state.action.targetType,
                    //choosing excluded: transient search-picker visibility flag
                },
                settings: state.settings,
                round: state.round,
                //Initiative order is battle data - persist it with the battle
                initiative: state.initiative,
                //Which saved slot this battle came from, so Save still defaults correctly after a reload
                loadedBattle: state.loadedBattle,
                //Persisted alongside it so a refresh does not read an untouched battle as unsaved work
                lastSavedSignature: state.lastSavedSignature,
                //log, error, pendingAction, expiringConditions, persistCheckResults excluded: transient UI state
            }),
        }
    )
);
