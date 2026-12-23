import type { ReactNode } from "react";
import { Table } from "react-bootstrap";
import { CONDITION_COVERS } from "../../data/conditionHierarchy";
import { DICE_MODES } from "../../data/diceModes";
import { DURATION_DEFS } from "../../data/durationDefs";
import TitledCard from "../utility/TitledCard";

interface SectionProps {
    id: string;
    title: string;
    children: ReactNode;
}

interface ReferenceTableProps {
    headings: [string, string];
    rows: [name: string, meaning: string][];
    className: string;
}

const RESOLUTION_STEPS = [
    "Apply the actor's offensive bonuses and each target's defensive ones.",
    "Turn the action into per target effects: damage, healing, conditions, temporary HP.",
    "Resolve each effect against the target's resistances, weaknesses and immunities.",
    "Layer on class feature riders (precision damage, stance bonuses) and critical specialization.",
    "Build the log and the statistics, and return the updated combatants.",
];

function Section({ id, title, children }: SectionProps) {
    return (
        <TitledCard heading="h4" className="mb-4" id={id} title={title}>
            {children}
        </TitledCard>
    );
}

const ReferenceTable = ({ headings: [first, second], rows, className }: ReferenceTableProps) => (
    <Table bordered responsive variant="dark" className={`small ${className}`}>
        <thead>
            <tr><th style={{ width: "12rem" }}>{first}</th><th>{second}</th></tr>
        </thead>
        <tbody>
            {rows.map(([name, meaning]) => <tr key={name}><td>{name}</td><td>{meaning}</td></tr>)}
        </tbody>
    </Table>
);

export const WorthSection = () => (
    <Section id="worth" title="Is it worth it?">
        <p className="small">
            Compares two actions one hero could take now, such as Fear against Fireball, and says which deals
            more damage on average. Nothing is rolled: every result an action can have is counted by how
            likely it is.
        </p>
        <p className="small mb-1">An action's total is three figures added together:</p>
        <ul className="small">
            <li><strong>Damage it deals itself</strong>, including persistent damage.</li>
            <li><strong>Attacks with the actions left over</strong>, when it costs less than the whole turn.</li>
            <li><strong>Extra damage it sets up</strong>: what everyone's usual attacks gain while its conditions last.</li>
        </ul>
        <p className="small">
            Damage your party avoids is shown but never added, because damage not taken and damage dealt are
            different things.
        </p>
        <p className="small mb-0">
            It counts three turns for everyone and assumes each creature repeats its usual turn, which you can
            change at the bottom of the page. Nobody drops out of the fight, so the answer also says when an
            enemy would run out of hit points first and whether that changes which action wins.
        </p>
    </Section>
);

export const ResolutionSection = () => (
    <Section id="resolution" title="How an action is resolved">
        <p className="small">
            The server has the final say. The page never works out what an action does: it sends who is
            acting, who they are hitting, and which action they picked. The backend looks the action back
            up from the database, so a client cannot smuggle in effects an action does not have, then
            applies the bonuses and conditions, rolls or averages the dice, and hands back the updated
            combatants, a formatted log, and per target statistics.
        </p>
        <p className="small mb-1">Every action goes through the same steps:</p>
        <ol className="small mb-0">
            {RESOLUTION_STEPS.map(step => <li key={step}>{step}</li>)}
        </ol>
    </Section>
);

export const ModesSection = () => (
    <Section id="modes" title="Resolution modes">
        <p className="small">
            Chosen per battle, in Settings. It decides whether a damage number is an average, one
            roll, or the result of an outcome you picked.
        </p>
        <ReferenceTable className="mb-0" headings={["Mode", "What it does"]} rows={DICE_MODES.map(m => [m.label, m.hint])} />
    </Section>
);

export const DamageSection = () => (
    <Section id="damage" title="Damage">
        <p className="small">
            Damage follows the PF2e order: add weakness, subtract resistance, then clamp at zero, so a hit
            never heals. The clamp happens once, at the end. A creature with resistance 5 and weakness 4 to
            one type takes 2 from a raw 3, not 4, and both halves of the app do it in that order.
        </p>
        <p className="small mb-0">
            Immunity skips all of it and zeroes the damage outright. Type matching ignores case. Temporary
            hit points are spent before real ones.
        </p>
    </Section>
);

const Hierarchy = () => (
    <>
        <h6>The hierarchy</h6>
        <p className="small">
            A worse condition removes the lighter ones it covers, and re-adding one of those is ignored
            while the worse one is still there.
        </p>
        <ul className="small">
            {Object.entries(CONDITION_COVERS).map(([superior, covered]) => (
                <li key={superior} className="text-capitalize">
                    {superior} covers {covered.join(" and ")}
                </li>
            ))}
        </ul>
    </>
);

const OffGuardAndPersistentDamage = () => (
    <>
        <h6>Off-guard</h6>
        <p className="small">
            Tracked by where it came from rather than as a flag. It stays as long as anything granting it
            is still active (prone, grabbed, restrained, and the rest) and clears once the last source is
            gone, so removing one of two sources does not remove the condition.
        </p>

        <h6>Persistent damage</h6>
        <p className="small mb-0">
            Lands at the end of the affected creature's turn, adjusted for resistance and weakness,
            followed by a recovery flat check at DC 15 by default. Without an initiative order there are no
            turns to hang that on, so it lands at the end of the round instead. The same damage type does
            not stack: the higher value wins. No ability modifier is added to it, so a Strike's persistent
            rider burns for the die alone.
        </p>
    </>
);

export const ConditionsSection = () => (
    <Section id="conditions" title="Conditions and durations">
        <p className="small">
            Conditions sit on a combatant with a value, when the condition has one, and a duration that
            decides when it falls off. When you add one by hand you can name who applied it, and "Is it
            worth it?" steps a condition counted in rounds down on that creature's turn.
        </p>
        <ReferenceTable className="mb-3" headings={["Duration", "When it ends"]} rows={DURATION_DEFS.map(d => [d.label, d.desc])} />
        <Hierarchy />
        <OffGuardAndPersistentDamage />
    </Section>
);
