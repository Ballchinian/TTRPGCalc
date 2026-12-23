import mongoose, { type InferSchemaType } from "mongoose";

const statConstant = { type: Number, min: -9999, max: 9999, default: 0 };

const dmgModSchema = new mongoose.Schema(
    {
        damageType: { type: String, required: true },
        value: { type: Number, required: true, min: 0, max: 999 },
    },
    { _id: false }
);

const spellSlotSchema = new mongoose.Schema(
    {
        rank: { type: Number, required: true, min: 1, max: 10 },
        slots: { type: Number, required: true, min: 0, max: 20 },
    },
    { _id: false }
);

const PROFICIENCY_RANKS = ["untrained", "trained", "expert", "master", "legendary"];
const rankConstant = { type: String, enum: PROFICIENCY_RANKS, default: "untrained" };

//Stats missing from derivedStats were typed by hand, as on every sheet saved without a builder, and are never overwritten
const builderSchema = new mongoose.Schema(
    {
        proficiencies: {
            attack: rankConstant,
            ac: rankConstant,
            dc: rankConstant,
            perception: rankConstant,
            fortitude: rankConstant,
            reflex: rankConstant,
            will: rankConstant,
            acrobatics: rankConstant,
            arcana: rankConstant,
            athletics: rankConstant,
            crafting: rankConstant,
            deception: rankConstant,
            diplomacy: rankConstant,
            intimidation: rankConstant,
            medicine: rankConstant,
            nature: rankConstant,
            occultism: rankConstant,
            performance: rankConstant,
            religion: rankConstant,
            society: rankConstant,
            stealth: rankConstant,
            survival: rankConstant,
            thievery: rankConstant,
        },
        dcAbility: { type: String, enum: ["str", "dex", "con", "int", "wis", "cha"], default: "cha" },
        //A dexCap of 10 means no cap, since no character's Dexterity modifier is that high
        armour: {
            bonus: { type: Number, min: 0, max: 20, default: 0 },
            dexCap: { type: Number, min: 0, max: 10, default: 10 },
        },
        derivedStats: { type: [String], default: [] },
    },
    { _id: false }
);

const classOptionSchema = new mongoose.Schema(
    {
        feature: { type: String },
        style: { type: String },
        config: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    { _id: false }
);

const characterSchema = new mongoose.Schema({
    playerID: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    characterName: { type: String, required: true, minlength: 1, maxlength: 100 },
    //PF2e: levels run from -1 to 25 and 0 is a real one, so characters stored without a level default to 1
    level: { type: Number, min: -1, max: 25, default: 1 },
    stats: {
        attributes: {
            ac: statConstant,
            dc: statConstant,
            hp: { type: Number, min: 0, max: 99999, default: 0 },
            str: statConstant,
            dex: statConstant,
            con: statConstant,
            int: statConstant,
            wis: statConstant,
            cha: statConstant,
            strHit: statConstant,
            dexHit: statConstant,
            intHit: statConstant,
            //PF2e: 25 feet is the Speed most ancestries walk at
            speed: { type: Number, min: 0, max: 999, default: 25 },
            resilient: { type: Number, min: 0, max: 3, default: 0 },
        },
        saves: {
            fortitude: statConstant,
            reflex: statConstant,
            will: statConstant,
        },
        perception: statConstant,
        skills: {
            athletics: statConstant,
            acrobatics: statConstant,
            arcana: statConstant,
            crafting: statConstant,
            deception: statConstant,
            diplomacy: statConstant,
            intimidation: statConstant,
            medicine: statConstant,
            nature: statConstant,
            occultism: statConstant,
            performance: statConstant,
            religion: statConstant,
            society: statConstant,
            stealth: statConstant,
            survival: statConstant,
            thievery: statConstant
        }
    },
    image: { type: String },
    resistances: { type: [dmgModSchema], default: [] },
    weaknesses: { type: [dmgModSchema], default: [] },
    immunities: { type: [String], default: [] },
    classOption: { type: classOptionSchema, default: null },
    builder: { type: builderSchema, default: null },
    resources: {
        focusPoints: { type: Number, min: 0, max: 3, default: 0 },
        spellSlots: { type: [spellSlotSchema], default: [] },
    },
}, { timestamps: true });

characterSchema.index({ playerID: 1 });

export type CharacterRecord = InferSchemaType<typeof characterSchema>;

export default mongoose.model("Character", characterSchema);
