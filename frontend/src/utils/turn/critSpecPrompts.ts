import { CRIT_SPEC_DEFS, type CritSpecDef } from "../../data/critSpecDefs";
import { combatantsOf } from "../../store/battle/combatants";
import { useBattleStore } from "../../store/battleStore";
import { capitalise } from "../capitalise";
import { applyEffectsToChar } from "./applyPendingAction";
import type { ConditionEffect } from "../../../../backend/types/action.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Dice, DicePool } from "../../../../backend/utility/diceUtils.ts";
import type { DiceMode } from "../../data/diceModes";
import type { ChangeCombatant, CreaturePrompt, SavePrompt, TurnContext } from "../../store/battle/battleState";

interface Attack {
    diceMode: DiceMode;
    actor: Combatant | null;
    weaponDice: Dice | null;
    actionContext: TurnContext;
}

interface CritSpecRequest extends Attack {
    group: string | null;
    crittedIds: string[];
}

interface Save {
    name: string;
    saveLabel: string;
    conditionLabel: string;
    saveMod: number;
    classDC: number;
}

type SaveDef = Extract<CritSpecDef, { kind: "save" }>;
type SaveResultFields = Pick<SavePrompt, "description" | "predetermined" | "probability" | "rollDisplay">;

const rollDie = (faces: number) => Math.floor(Math.random() * faces) + 1;

function rollDice({ numRolled = 0, diceRolled = 1 }: Partial<DicePool>) {
    let sum = 0;
    for (let i = 0; i < numRolled; i++) sum += rollDie(diceRolled);
    return sum;
}
const averageDice = ({ numRolled = 0, diceRolled = 1 }: Partial<DicePool>) => Math.round(numRolled * (diceRolled + 1) / 2);

//A natural 1 always fails and a natural 20 always succeeds
const saveSuccessChance = (saveMod: number, classDC: number) => Math.min(Math.max(21 - (classDC - saveMod), 1), 19) / 20;
const savePasses = (roll: number, total: number, classDC: number) => roll === 20 || (roll !== 1 && total >= classDC);

const everyone = () => combatantsOf(useBattleStore.getState().parties);
const findChar = (id: string) => everyone().find(c => c.id === id);

function updateById(id: string, change: ChangeCombatant) {
    const char = findChar(id);
    if (char) useBattleStore.getState().updateCharacterInList(char.side, id, change);
}

function dealDamage(id: string, amount: number) {
    if (amount <= 0) return;
    updateById(id, c => ({
        ...c, stats: { ...c.stats, currentHealth: Math.max(0, c.stats.currentHealth - amount) },
    }));
}

function adjacentDamagePrompt(critted: Combatant, { diceMode, weaponDice }: Attack): Omit<CreaturePrompt, "id"> {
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

const saveInMode: Record<DiceMode, (save: Save) => SaveResultFields> = {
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

function savePrompt(
    critted: Combatant, def: SaveDef, { diceMode, actor, actionContext }: Attack,
): Omit<SavePrompt, "id"> {
    const effect: ConditionEffect = {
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

function promptFor(critted: Combatant, def: CritSpecDef | undefined, attack: Attack) {
    if (def?.kind === "save") return savePrompt(critted, def, attack);
    return def?.kind === "adjacentDamage" ? adjacentDamagePrompt(critted, attack) : null;
}

export function queueCritSpecPrompts({ group, crittedIds, ...attack }: CritSpecRequest) {
    if (!group) return;
    crittedIds.map(findChar).filter(char => char !== undefined).forEach(critted => {
        const prompt = promptFor(critted, CRIT_SPEC_DEFS[group], attack);
        if (prompt) useBattleStore.getState().addNichePrompt({ id: `${group}-${critted.id}`, ...prompt });
    });
}
