import mongoose from "mongoose";
import { WEAPON_GROUPS } from "../data/weaponGroups.ts";
import { SPELL_TRADITIONS } from "../data/spellTraditions.ts";
import type { ActionModule } from "../types/action.ts";

export interface StoredAction extends ActionModule {
    playerID: mongoose.Types.ObjectId;
    tradition?: string[];
}

//General number schema for dice (d12), num, 2d and modifier +2
const bonusDiceSchema = new mongoose.Schema(
    {
        numRolled: { type: Number, required: true, min: 1, max: 20 },
        diceRolled: { type: Number, required: true, min: 1, max: 100 },
    },
    { _id: false }
);

const diceSchema = new mongoose.Schema(
    {
        numRolled: { type: Number, required: true, min: 1, max: 20 },
        diceRolled: { type: Number, required: true, min: 1, max: 100 },
        modifier: { type: Number, required: true, min: -200, max: 200 },
        bonusDice: { type: bonusDiceSchema },
    },
    { _id: false }
);

/*
    What one step up the ranks adds to a spell. interval is how many ranks a step costs, so a
    "Heightened (+1)" spell is 1 and a "Heightened (+2)" one is 2. dice and flat are added to the
    spell's first damage effect (or its first healing effect when it deals none).
*/
const heighteningSchema = new mongoose.Schema(
    {
        interval: { type: Number, required: true, min: 1, max: 9, default: 1 },
        dice: { type: bonusDiceSchema },
        flat: { type: Number, min: 0, max: 200, default: 0 },
    },
    { _id: false }
);

const traitSchema = new mongoose.Schema(
    {
        name: { type: String, required: true },
        label: { type: String, required: true },
        data: { type: mongoose.Schema.Types.Mixed }
    },
    { _id: false }
);

const durationSchema = new mongoose.Schema(
    {
        type: { type: String, enum: ["manual", "rounds", "endOfRound", "decrement", "endOfNextTurn", "startOfTargetTurn", "currentTurn", "flatCheck", "sustained"], default: "manual" },
        remaining: { type: Number },
        //Custom flat-check recovery DC (persistent damage / "until DC X" conditions). Defaults to 15.
        dc: { type: Number, min: 2, max: 60 },
    },
    { _id: false }
);

const effectSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ["damage", "healing", "addCondition", "removeCondition"],
            required: true
        },
        number: { type: diceSchema },
        multiplier: { type: Number },
        damageType: { type: String },
        //Damage instance category, mirroring Foundry (only "persistent" is currently modelled)
        category: { type: String, enum: ["persistent", "splash", "precision"] },
        //Persistent damage recovery flat-check DC (default 15 when unset)
        recoveryDC: { type: Number, min: 2, max: 60 },
        condition: {
            type: String,
            validate: {
                validator: function (this: { type: string; condition?: string }) {
                    if (["addCondition", "removeCondition"].includes(this.type)) return !!this.condition;
                    return true;
                },
                message: "condition is required for addCondition/removeCondition effects"
            }
        },
        //Determines who the condition/effect applies to; defaults to the targeted character
        target: { type: String, enum: ["targetCharacters", "activeActor"], default: "targetCharacters" },
        adjustBy: { type: Number, min: -50, max: 50 },
        duration: { type: durationSchema },
        tags: {
            type: [String],
            default: []
        }
    },
    { _id: false }
);

const outcomeSchema = new mongoose.Schema(
    {
        effects: {
            type: [effectSchema],
            default: []
        }
    },
    { _id: false }
);

const checkSchema = new mongoose.Schema(
    {
        targetStat: {
            type: String,
            enum: ["ac", "fortitude", "reflex", "will", "athletics", "perception"]
        },
        actorStat: {
            type: String,
            //spellAttack = spell attack roll (resolved as spell DC - 10).
            //toHit kept for backwards compat with records saved before the strHit/dexHit rename
            enum: ["dc", "strHit", "dexHit", "toHit", "spellAttack", "none",
                   "athletics", "acrobatics", "intimidation", "stealth",
                   "arcana", "crafting", "deception", "diplomacy", "medicine",
                   "nature", "occultism", "performance", "religion", "society",
                   "survival", "thievery", "perception", "fortitude", "reflex", "will"]
        }
    },
    { _id: false }
);

const actionSchema = new mongoose.Schema<StoredAction>({
    playerID: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    name: { type: String, required: true, minlength: 1, maxlength: 100 },
    //Type determines how the action is resolved, auto and skill for futureproof
    type: { type: String, enum: ["roll", "automatic"], required: true },
    category: { type: String, enum: ["weapon", "spell"], required: true },
    //PF2e weapon group: determines critical specialisation and (for ranged groups) which attack stat is used
    group: { type: String, enum: [...WEAPON_GROUPS] },
    //Weapon runes (weapon-only, default none). potency adds its value to the attack roll;
    //striking adds that many extra weapon damage dice on top of the listed damage (rank 1/2/3).
    potency: { type: Number, min: 0, max: 3, default: 0 },
    striking: { type: Number, min: 0, max: 3, default: 0 },
    //PF2e spell traditions (arcane/divine/occult/primal): array since spells can appear on multiple lists
    tradition: { type: [{ type: String, enum: [...SPELL_TRADITIONS] }], default: [] },
    /*
        Spell rank (spell-only). 0 is a cantrip, which is always cast at half the caster's level
        rounded up rather than at a rank the player picks. Defaults to 1 so spells saved before this
        field read as rank 1, the lowest rank a real spell can be, rather than as a cantrip.
    */
    rank: { type: Number, min: 0, max: 10, default: 1 },
    heightening: { type: heighteningSchema, default: null },
    //Doesnt require check for automatic actions
    check: { type: checkSchema, required: function () { return this.type !== "automatic" } },
    traits: { type: [traitSchema], default: [] },
    targetType: { type: String, enum: ["self", "single", "aoe"], required: true },
    actionCost: { type: Number, min: 0, max: 3, default: 1 },
    basicSave: { type: Boolean, default: false },
    outcomes: {
        criticalSuccess: { type: outcomeSchema, default: () => ({}) },
        success: { type: outcomeSchema, default: () => ({}) },
        failure: { type: outcomeSchema, default: () => ({}) },
        criticalFailure: { type: outcomeSchema, default: () => ({}) }
    }
}, { timestamps: true });

actionSchema.index({ playerID: 1 });

const Action = mongoose.model("Action", actionSchema);
export default Action;
