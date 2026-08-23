/*
    A character sheet becomes a creature in a fight.

    The store has built this since there was a store, and the loop needs exactly the same thing: a run
    whose creatures differ from the simulator's, by so much as a folded resilient rune, is measuring a
    different character than the one on the screen. So this is the one copy and the frontend reads it,
    the way resources.js and classFeatures.js already do.

    The engine's combatant is the store's battle character rather than a normalised shape of its own
    (planModeDesign D1). A tidier engine shape would cost a translation layer on every endpoint, a
    second shape inside the saved-battle blob, and a migration for every battle saved before it.
*/

import { createResourcePool } from "../../utility/resources.js";

/*
    Folds the resilient rune (attributes.resilient) into the three saves, so every battle consumer sees
    the effective save. Kept separate on the stored model so the character sheet can show base saves
    plus the rune. Idempotent only on BASE stats: always call with the stored character's stats, never
    a battle character's already-folded ones.
*/
export function foldResilientSaves(stats) {
    const res = stats?.attributes?.resilient ?? 0;
    if (!res || !stats?.saves) return stats;
    return {
        ...stats,
        saves: {
            ...stats.saves,
            fortitude: (stats.saves.fortitude ?? 0) + res,
            reflex: (stats.saves.reflex ?? 0) + res,
            will: (stats.saves.will ?? 0) + res,
        },
    };
}

//An id off the clock cannot be reproduced, so a run passes its own (see modules/encounter/ids.js)
const clockedId = (char) => `${char.characterName}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/*
    options: { id, slotId, image, critSpec }. Live play supplies the image and lets the clock name the
    creature; a run supplies both from the scenario, because two runs of the same seed have to produce
    the same fight down to the ids.
*/
export function createBattleCharacter(char, side, displayName, options = {}) {
    return {
        id: options.id ?? clockedId(char),
        sourceID: char._id,
        baseName: char.characterName,
        name: displayName ?? char.characterName,
        //Characters stored before the level field existed read as 1, matching the model's default
        level: char.level ?? 1,
        image: options.image ?? char.image ?? null,
        side,
        /*
            Which slot this creature stands in, which is the half of an rng address that lets a class
            comparison pair at all (planModeDesign D3). Absent in live play, where a creature addresses
            itself.
        */
        ...(options.slotId ? { slotId: options.slotId } : {}),
        effects: [],
        offGuardSources: [],
        mapAttacks: 0,
        //Once-per-turn rider ids already spent by a landed Strike (e.g. the ranger's precision edge)
        spentRiders: [],
        //Round this creature last took its end-of-turn tick, so the round end knows not to repeat it
        turnEndedRound: null,
        /*
            Critical-specialization toggle, remembered per character for the whole battle (a fighter
            always has it, a wizard never does) instead of resetting on every action select. Nothing on
            the sheet records it, so live it starts off and a scenario declares it per slot.
        */
        critSpec: options.critSpec ?? false,
        actionsRemaining: [true, true, true],
        stats: {
            ...foldResilientSaves(char.stats),
            //Optional chaining guards pre-namespacing characters so they degrade to 0 HP (prompting a
            //resave) instead of crashing the battle UI
            maxHealth: char.stats?.attributes?.hp ?? 0,
            currentHealth: char.stats?.attributes?.hp ?? 0,
        },
        resistances: char.resistances ?? [],
        weaknesses: char.weaknesses ?? [],
        immunities: char.immunities ?? [],
        classOption: char.classOption ?? null,
        //Spell slots and focus points as they stand this fight; empty when the sheet records none
        resources: createResourcePool(char.resources),
    };
}

/*
    Everyone in a scenario, in the shape the engine reads.

    The creature's id is the slot's, which is what makes a comparison legible: the run record keys
    damage and firings by id, so the two arms of "swashbuckler or fighter in the melee slot" report
    against the same key rather than against two creature ids nothing can line up.

    A slot whose character is missing is named rather than skipped. A fight quietly run a creature
    short is a wrong answer that looks exactly like a right one.
*/
export function combatantsFor({ scenario, charactersById }) {
    const combatants = [];
    const missing = [];

    for (const [slots, side] of [[scenario.heroes ?? [], "hero"], [scenario.foes ?? [], "foe"]]) {
        for (const slot of slots) {
            const char = charactersById?.[slot.characterId] ?? null;
            if (!char) { missing.push(slot.id); continue; }
            combatants.push(createBattleCharacter(char, side, char.characterName, {
                id: slot.id, slotId: slot.id, critSpec: slot.critSpec ?? false,
            }));
        }
    }

    return { combatants, missing };
}
