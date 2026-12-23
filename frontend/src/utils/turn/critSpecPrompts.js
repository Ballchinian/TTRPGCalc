import { CRIT_SPEC_DEFS } from "../../data/critSpecDefs";
import { combatantsOf } from "../../store/battle/combatants";
import { useBattleStore } from "../../store/battleStore";
import { capitalise } from "../capitalise";
import { applyEffectsToChar } from "./applyPendingAction";

const rollDie = (faces) => Math.floor(Math.random() * faces) + 1;

function rollDice({ numRolled = 0, diceRolled = 1 }) {
    let sum = 0;
    for (let i = 0; i < numRolled; i++) sum += rollDie(diceRolled);
    return sum;
}
const averageDice = ({ numRolled = 0, diceRolled = 1 }) => Math.round(numRolled * (diceRolled + 1) / 2);

//A natural 1 always fails and a natural 20 always succeeds
const saveSuccessChance = (saveMod, classDC) => Math.min(Math.max(21 - (classDC - saveMod), 1), 19) / 20;
const savePasses = (roll, total, classDC) => roll === 20 || (roll !== 1 && total >= classDC);

const everyone = () => combatantsOf(useBattleStore.getState().parties);
const findChar = (id) => everyone().find(c => c.id === id);

function updateById(id, change) {
    const char = findChar(id);
    if (char) useBattleStore.getState().updateCharacterInList(char.side, id, change);
}

function dealDamage(id, amount) {
    if (amount <= 0) return;
    updateById(id, c => ({
        ...c, stats: { ...c.stats, currentHealth: Math.max(0, c.stats.currentHealth - amount) },
    }));
}

function adjacentDamagePrompt(critted, { diceMode, weaponDice }) {
    const rolled = diceMode === "luck";
    const amount = rolled ? rollDice(weaponDice ?? {}) : averageDice(weaponDice ?? {});
    return {
        title: "Axe Crit Spec",
        description: `${critted.name} was critically hit. Choose an adjacent creature whose AC is lower than your attack roll - it takes ${amount} ${rolled ? "" : "(avg) "}damage. Skip if none qualify.`,
        type: "characterSelect",
        characters: everyone().filter(c => c.id !== critted.id).map(({ id, name }) => ({ id, name })),
        onResolve: (id) => { if (id) dealDamage(id, amount); },
    };
}

const saveInMode = {
    choose: ({ name, saveLabel, conditionLabel }) => ({
        description: `${name} attempts a ${saveLabel} save vs your class DC. On a failure it is ${conditionLabel}.`,
    }),
    luck: ({ name, saveLabel, conditionLabel, saveMod, classDC }) => {
        const roll = rollDie(20);
        const total = roll + saveMod;
        const passed = savePasses(roll, total, classDC);
        const outcome = passed ? "passed" : "failed";
        return {
            predetermined: outcome,
            rollDisplay: { roll, total, dc: classDC, outcome, label: `${saveLabel} save` },
            description: passed
                ? `${name} succeeds at its ${saveLabel} save - no effect.`
                : `${name} fails its ${saveLabel} save and is ${conditionLabel}.`,
        };
    },
    avg: ({ name, saveLabel, conditionLabel, saveMod, classDC }) => {
        const probability = saveSuccessChance(saveMod, classDC);
        const passed = probability >= 0.5;
        return {
            predetermined: passed ? "passed" : "failed",
            probability,
            description: passed
                ? `${name}'s ${saveLabel} save vs your class DC is most likely to succeed - no effect.`
                : `${name}'s ${saveLabel} save vs your class DC is most likely to fail, leaving it ${conditionLabel}.`,
        };
    },
};

function savePrompt(critted, { def, diceMode, actor, actionContext }) {
    const effect = {
        type: "addCondition", condition: def.condition, duration: def.duration, ...(def.value && { adjustBy: def.value }),
    };
    return {
        title: "Crit Spec Save",
        type: "saveCondition",
        conditionLabel: def.conditionLabel,
        mode: diceMode,
        onResolve: (outcome) => {
            if (outcome === "failed") updateById(critted.id, c => applyEffectsToChar(c, [effect], actionContext));
        },
        ...saveInMode[diceMode]({
            name: critted.name,
            saveLabel: capitalise(def.save),
            conditionLabel: def.conditionLabel,
            saveMod: Number(critted.stats?.saves?.[def.save]) || 0,
            classDC: Number(actor?.stats?.attributes?.dc) || 0,
        }),
    };
}

const PROMPTS = { save: savePrompt, adjacentDamage: adjacentDamagePrompt };

export function queueCritSpecPrompts({ group, crittedIds, ...attack }) {
    const def = CRIT_SPEC_DEFS[group];
    const promptFor = PROMPTS[def?.kind];
    if (!promptFor) return;
    crittedIds.map(findChar).filter(Boolean).forEach(critted => {
        useBattleStore.getState().addNichePrompt({ id: `${group}-${critted.id}`, ...promptFor(critted, { def, ...attack }) });
    });
}
