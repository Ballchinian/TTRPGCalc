import { CLASS_FEATURES } from "../../data/classFeatures";
import { PROFICIENCY_RANKS } from "../../utils/proficiency";
import { FoldedTable, GuideSection, ReferenceTable } from "./GuideSection";

const STAT_FORMULAS: [stat: string, formula: string][] = [
    ["Attacks, saves, Perception, skills", "Level + rank + ability"],
    ["AC", "10 + level + rank + Dexterity (up to the armour's limit) + armour"],
    ["Spell or Class DC", "10 + level + rank + the ability you choose"],
];

const RANK_BONUSES = PROFICIENCY_RANKS.filter(rank => rank.bonus > 0)
    .map(rank => `${rank.label.toLowerCase()} +${rank.bonus}`).join(", ");

const CLASS_NOTES: Partial<Record<string, string>> = {
    swashbuckler: "Tumble Through and your style's actions give panache when they succeed. It adds Precise Strike damage to agile and finesse melee Strikes, or can be spent on a Finisher.",
    barbarian: "Rage: temporary HP and extra melee damage, for 1 less AC.",
    rogue: "Sneak Attack: extra dice against off-guard targets with agile, finesse or ranged weapons.",
    thaumaturge: "Exploit Vulnerability: extra damage to the creature you mark.",
    ranger: "Hunt Prey: extra dice on your first hit each turn against the creature you mark.",
    investigator: "Devise a Stratagem: rolls your next agile or finesse Strike early. It can use Intelligence and deals extra dice.",
    inventor: "Overdrive: extra damage on every Strike. It always works, with no Crafting check.",
    magus: "Arcane Cascade: extra damage on melee Strikes, and resistance to spells.",
    bard: "Courageous Anthem: +1 to attack rolls and Strike damage for the allies you pick.",
    alchemist: "Drink a Mutagen: extra melee damage, for 1 less AC.",
    champion: "Lay on Hands: heals, and gives +2 AC for a round.",
    cleric: "Divine Font Heal: a two-action heal.",
    druid: "Tempest Surge: two actions for electricity damage. A failed save adds clumsy 2 and persistent damage.",
    fighter: "Vicious Swing: two actions for one melee Strike with extra dice. It counts as two attacks.",
    gunslinger: "Singular Expertise: extra damage with firearms and crossbows.",
    kineticist: "Elemental Blast: an attack with the dice and element on your sheet.",
    monk: "Inner Upheaval: +1 to hit and extra dice on your next Strike this turn.",
};

const CLASS_ROWS = Object.entries(CLASS_FEATURES)
    .flatMap(([id, { label }]): [string, string][] => (CLASS_NOTES[id] ? [[label, CLASS_NOTES[id]]] : []));

const CharacterSection = () => (
    <GuideSection id="character" title="Your character">
        <p>Enter your level, ability modifiers and ranks, and the sheet works out the rest:</p>
        <ReferenceTable headings={["Stat", "How it is worked out"]} rows={STAT_FORMULAS} />
        <ul>
            <li><strong>Ranks</strong> add {RANK_BONUSES}. Untrained leaves out your level too.</li>
            <li><strong>To type a number instead</strong>, press ↻ beside the stat. Press ✎ to go back.</li>
            <li><strong>Class actions</strong> never use up a focus point, so count those yourself.</li>
        </ul>
        <FoldedTable summary="What each class option does" headings={["Class", "What it does"]} rows={CLASS_ROWS} />
    </GuideSection>
);

export default CharacterSection;
