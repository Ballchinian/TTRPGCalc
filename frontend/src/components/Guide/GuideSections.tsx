import { Link } from "react-router-dom";
import { CONDITION_COVERS } from "../../data/conditionHierarchy";
import { DICE_MODES } from "../../data/diceModes";
import { DURATION_DEFS } from "../../data/durationDefs";
import { capitalise } from "../../utils/capitalise";
import { FoldedTable, GuideSection, ReferenceTable } from "./GuideSection";

export const WorthSection = () => (
    <GuideSection id="worth" title="Which action is worth it?">
        <p>
            The <Link to="/">comparison</Link> says which of two actions deals more damage on average, over three turns.
            Each total adds up:
        </p>
        <ul>
            <li>the damage the action deals itself</li>
            <li>attacks with the actions left over</li>
            <li>the extra damage your party deals because of it</li>
        </ul>
        <p className="mb-0">
            Everyone is assumed to repeat their usual turn. You can change that at the bottom of the page, along with
            who is in the fight and the weapons and spells they carry. Damage your party avoids is shown, but not added.
        </p>
    </GuideSection>
);

export const BattleSection = () => (
    <GuideSection id="battle" title="Playing a battle out">
        <p>The Battle page plays the same fight one action at a time. It needs an account.</p>
        <ul>
            <li><strong>Turn order</strong> goes by Perception, plus a d20 when dice are rolled. A foe tied with a hero goes first. Drag a name to move it.</li>
            <li><strong>Actions are free</strong> until you turn off "Ignore action cost" in Settings. Then each creature has three a turn.</li>
            <li><strong>Spells always use up</strong> the slots and focus points on your sheet.</li>
        </ul>
        <p>Settings also has three ways to handle dice:</p>
        <ReferenceTable headings={["Dice", "What it does"]} rows={DICE_MODES.map(m => [m.label, m.hint])} />
    </GuideSection>
);

export const DndSection = () => (
    <GuideSection id="dnd" title="D&D rules">
        <p>
            The <Link to="/">comparison</Link> can use the 2024 D&D rules, with ready-made fighters. Everything else on this
            page and on the site uses Pathfinder rules.
        </p>
        <p className="mb-0">
            This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available
            at <a href="https://www.dndbeyond.com/srd">https://www.dndbeyond.com/srd</a>. The SRD 5.2.1 is licensed under the Creative
            Commons Attribution 4.0 International License, available
            at <a href="https://creativecommons.org/licenses/by/4.0/legalcode">https://creativecommons.org/licenses/by/4.0/legalcode</a>.
        </p>
    </GuideSection>
);

const covers = Object.entries(CONDITION_COVERS)
    .map(([worse, lighter]) => `${capitalise(worse)} replaces ${lighter.join(" and ")}.`).join(" ");

export const ConditionsSection = () => (
    <GuideSection id="conditions" title="Damage and conditions">
        <ul>
            <li><strong>Damage</strong> adds weakness, then takes off resistance, and never goes below zero. Temporary HP goes first.</li>
            <li><strong>Persistent damage</strong> lands at the end of the creature's turn, then a DC 15 flat check can end it. Two of the same type do not stack.</li>
            <li><strong>Off-guard</strong> stays until everything causing it is gone.</li>
            <li><strong>Worse conditions</strong> replace lighter ones. {covers}</li>
        </ul>
        <FoldedTable summary="When each duration ends" headings={["Duration", "When it ends"]} rows={DURATION_DEFS.map(d => [d.label, d.desc])} />
    </GuideSection>
);
