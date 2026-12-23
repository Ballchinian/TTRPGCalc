import mongoose from "mongoose";
import { WEAPON_GROUPS } from "../data/weaponGroups.ts";
import { SPELL_TRADITIONS } from "../data/spellTraditions.ts";
import type { ActionModule } from "../types/action.ts";

export interface StoredAction extends ActionModule {
    playerID: mongoose.Types.ObjectId;
    tradition?: string[];
}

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
        category: { type: String, enum: ["persistent", "splash", "precision"] },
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
            //Weapons saved before strHit and dexHit were split still store "toHit"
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
    type: { type: String, enum: ["roll", "automatic"], required: true },
    category: { type: String, enum: ["weapon", "spell"], required: true },
    group: { type: String, enum: [...WEAPON_GROUPS] },
    potency: { type: Number, min: 0, max: 3, default: 0 },
    striking: { type: Number, min: 0, max: 3, default: 0 },
    tradition: { type: [{ type: String, enum: [...SPELL_TRADITIONS] }], default: [] },
    //Rank 0 is a cantrip, so spells stored without a rank default to 1
    rank: { type: Number, min: 0, max: 10, default: 1 },
    heightening: { type: heighteningSchema, default: null },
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
