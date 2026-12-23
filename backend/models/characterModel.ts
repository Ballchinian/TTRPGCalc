import mongoose, { type InferSchemaType } from "mongoose";

const statConstant = { type: Number, min: -9999, max: 9999, default: 0 };

const dmgModSchema = new mongoose.Schema(
    {
        damageType: { type: String, required: true },
        value: { type: Number, required: true, min: 0, max: 999 },
    },
    { _id: false }
);

/*
    Spell slots at one rank. Kept as a list rather than a fixed ten fields so a caster with three
    ranks stores three entries, and so a rank nobody has is absent rather than sitting at zero.
*/
const spellSlotSchema = new mongoose.Schema(
    {
        rank: { type: Number, required: true, min: 1, max: 10 },
        slots: { type: Number, required: true, min: 0, max: 20 },
    },
    { _id: false }
);

const PROFICIENCY_RANKS = ["untrained", "trained", "expert", "master", "legendary"];
const rankConstant = { type: String, enum: PROFICIENCY_RANKS, default: "untrained" };

/*
    What the character builder was told, as opposed to what it worked out. The totals it produces
    are written into stats above, where the engine reads them, so this block is only ever read by
    the sheet: it is what lets a level or an ability change rebuild the numbers instead of leaving
    them to be retyped. derivedStats names the stats the builder owns; anything absent from it is
    typed in by hand and never overwritten, which is also how every sheet saved before the builder
    existed keeps its numbers.
*/
const builderSchema = new mongoose.Schema(
    {
        proficiencies: {
            //One rank covers every weapon: the sheet stores one melee and one ranged attack bonus,
            //so there is nowhere for a simple/martial/advanced split to land.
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
        //Which ability the Spell or Class DC is built from: a caster's casting ability, a martial's
        //key ability. There is no right default, so the sheet always shows the choice.
        dcAbility: { type: String, enum: ["str", "dex", "con", "int", "wis", "cha"], default: "cha" },
        //Worn armour, as the two numbers AC needs from it. A dexCap of 10 is no cap: no character
        //has a Dexterity modifier that high, and unarmoured has no cap to apply.
        armour: {
            bonus: { type: Number, min: 0, max: 20, default: 0 },
            dexCap: { type: Number, min: 0, max: 10, default: 10 },
        },
        derivedStats: { type: [String], default: [] },
    },
    { _id: false }
);

//Optional class ability (e.g. Swashbuckler). Generic shape so any entry in data/classFeatures.ts
//fits: which feature, the chosen style, and a free-form config map (e.g. preciseStrike, finisherDice).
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
    /*
        Creature level. PF2e runs -1 (weakest creatures) to 25, PCs 1 to 20. Needed for the
        incapacitation trait, level-based DC checks, and flagging a comparison between parties that
        are levels apart. Defaults to 1 so characters saved before this field read as level 1
        rather than as level 0, which is a real PF2e level and would be a silent wrong answer.
    */
    level: { type: Number, min: -1, max: 25, default: 1 },
    //Namespaced (Foundry-aligned): attributes / saves / perception / skills.
    //attributes also holds the six ability modifiers and the calculator-specific attack mods
    //(strHit, dexHit, intHit), which Foundry derives per-weapon. hp is the base max HP that seeds
    //the battle store's current/maxHealth. Most of these are what `builder` below works out.
    stats: {
        attributes: {
            ac: statConstant,
            dc: statConstant,
            hp: { type: Number, min: 0, max: 99999, default: 0 },
            /*
                The six ability modifiers, not scores: everything the app compares works in
                modifiers, and str has always been one. The builder reads them to work out the
                stats below; str is additionally what a melee Strike adds to its damage.
            */
            str: statConstant,
            dex: statConstant,
            con: statConstant,
            int: statConstant,
            wis: statConstant,
            cha: statConstant,
            strHit: statConstant,
            dexHit: statConstant,
            //Attack bonus when substituting Intelligence (Devise a Stratagem). 0 for everyone else.
            intHit: statConstant,
            //Land Speed in feet. Nothing spends it (there is no board), but conditions that penalise
            //it now have a number to take it off. 25 is the Speed most ancestries walk at.
            speed: { type: Number, min: 0, max: 999, default: 25 },
            //Resilient rune (0-3): item bonus added to all three saves when the character enters battle.
            //Stored here (no armour concept) and kept separate from base saves so its source stays visible.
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
    /*
        What a cast spends. Focus points pay for focus spells, spellSlots for everything with a rank,
        and a cantrip costs neither. Both default to nothing, which is what turns the tracking off:
        a character with no slots recorded is never stopped from casting.
    */
    resources: {
        focusPoints: { type: Number, min: 0, max: 3, default: 0 },
        spellSlots: { type: [spellSlotSchema], default: [] },
    },
}, { timestamps: true });

characterSchema.index({ playerID: 1 });

export type CharacterRecord = InferSchemaType<typeof characterSchema>;

export default mongoose.model("Character", characterSchema);
