import { Card, Table } from "react-bootstrap";
import { DICE_MODES } from "../../data/diceModes";
import { DURATION_DEFS } from "../../data/durationDefs";
import { CONDITION_COVERS } from "../../data/conditionHierarchy";
import { NEUTRAL_ORIGINS } from "../../data/conditionOrigins";
import { COMPARABILITY_SETTINGS } from "../SavedBattles/battleComparison";

/*
    The rules the engine actually applies, said inside the app: the modes, the durations and the way
    damage is attributed are the three things somebody has to know to trust a number.

    Everything that exists as data is rendered from that data rather than retyped here, so a mode or a
    duration added to the app turns up on this page by itself. Only the parts with no data behind them
    (the resolution order, the attribution rules) are prose.
*/

const SECTIONS = [
    { id: "worth", label: "Is it worth it?" },
    { id: "resolution", label: "How an action is resolved" },
    { id: "modes", label: "Resolution modes" },
    { id: "damage", label: "Damage" },
    { id: "conditions", label: "Conditions and durations" },
    { id: "attribution", label: "How damage is attributed" },
    { id: "comparing", label: "Comparing battles" },
];

//The steps every action goes through, in order, on the server
const RESOLUTION_STEPS = [
    "Apply the actor's offensive bonuses and each target's defensive ones.",
    "Turn the action into per target effects: damage, healing, conditions, temporary HP.",
    "Resolve each effect against the target's resistances, weaknesses and immunities.",
    "Layer on class feature riders (precision damage, stance bonuses) and critical specialization.",
    "Build the log and the statistics, and return the updated combatants.",
];

function Section({ id, title, children }) {
    return (
        <Card className="mb-4" id={id}>
            <Card.Body>
                <h4 className="mb-3">{title}</h4>
                {children}
            </Card.Body>
        </Card>
    );
}

function Guide() {
    return (
        <div className="container py-4 text-white" style={{ maxWidth: "900px" }}>
            <h2 className="mb-1">How this works</h2>
            <p className="text-muted">
                What the engine does with an action, and how to read what it hands back.
            </p>

            <Card className="mb-4">
                <Card.Body className="py-2">
                    <div className="d-flex flex-wrap gap-3 small">
                        {SECTIONS.map(s => <a key={s.id} href={`#${s.id}`}>{s.label}</a>)}
                    </div>
                </Card.Body>
            </Card>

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

            <Section id="modes" title="Resolution modes">
                <p className="small">
                    Chosen per battle, in Settings. It decides what a recorded damage number means, which is
                    why a comparison between two battles run under different modes is refused rather than shown.
                </p>
                <Table bordered responsive variant="dark" className="mb-0 small">
                    <thead>
                        <tr><th style={{ width: "12rem" }}>Mode</th><th>What it does</th></tr>
                    </thead>
                    <tbody>
                        {DICE_MODES.map(m => (
                            <tr key={m.id}><td>{m.label}</td><td>{m.hint}</td></tr>
                        ))}
                    </tbody>
                </Table>
            </Section>

            <Section id="damage" title="Damage">
                <p className="small">
                    Damage follows the PF2e order: add weakness, subtract resistance, then clamp at zero, so a hit
                    never heals. The clamp happens once, at the end. A creature with resistance 5 and weakness 4 to
                    one type takes 4 from a raw 3, not 2, and both halves of the app do it in that order.
                </p>
                <p className="small mb-0">
                    Immunity skips all of it and zeroes the damage outright. Type matching ignores case. Temporary
                    hit points are spent before real ones, and what they absorbed is recorded rather than lost, so
                    it can be counted as damage removed from the fight.
                </p>
            </Section>

            <Section id="conditions" title="Conditions and durations">
                <p className="small">
                    Conditions sit on a combatant with a value, when the condition has one, and a duration that
                    decides when it falls off.
                </p>
                <Table bordered responsive variant="dark" className="mb-3 small">
                    <thead>
                        <tr><th style={{ width: "12rem" }}>Duration</th><th>When it ends</th></tr>
                    </thead>
                    <tbody>
                        {DURATION_DEFS.map(d => (
                            <tr key={d.type}><td>{d.label}</td><td>{d.desc}</td></tr>
                        ))}
                    </tbody>
                </Table>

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
            </Section>

            <Section id="attribution" title="How damage is attributed">
                <p className="small">
                    Saved battles and their comparison read this. Every condition is recorded with who applied it,
                    in which round and with which action, and the damage it added or prevented is kept with it. The
                    comparison adds those up by condition, so two casters' frightened share one line.
                </p>
                <p className="small mb-1">Four figures for a battle:</p>
                <ul className="small">
                    <li><strong>Dealt</strong> is damage a combatant's own actions did.</li>
                    <li><strong>Added by conditions</strong> is what conditions put on attacks, less what they took off. It is already inside the total, so never add the two.</li>
                    <li><strong>Prevented by debuffs</strong> is the opposite: damage an attack lost because of a condition on the attacker.</li>
                    <li><strong>Removed by defences</strong> is resistance, immunity and temporary HP. It belongs to the creature that has it, so it is never credited to anyone else.</li>
                </ul>
                <p className="small mb-1">
                    When you mark a condition by hand you can name who applied it, or pick a cause that cost nobody
                    an action:
                </p>
                <ul className="small">
                    {NEUTRAL_ORIGINS.map(o => <li key={o.id}><strong>{o.label}</strong>: {o.detail}</li>)}
                </ul>
                <p className="small mb-0">
                    The off-guard line is what the attacks would have gained had every target been off-guard. It did
                    not happen, so it is never part of the damage total.
                </p>
            </Section>

            <Section id="comparing" title="Comparing battles">
                <p className="small">
                    Save a battle, rewind, change the one thing being tested, and save that as a second battle.
                    Tick two or more in Saved Battles and they line up in one table against whichever is set as the
                    control, at raw totals, per round, per action, or as a share of the fight's damage.
                </p>
                <p className="small mb-1">
                    Some settings make two battles unreadable against each other, and the table warns rather than
                    quietly comparing them:
                </p>
                <ul className="small mb-0">
                    {COMPARABILITY_SETTINGS.map(s => (
                        <li key={s.key}>
                            <strong>{s.label}</strong>
                            {s.kind === "units"
                                ? ": changes what a damage number means, so totals across a mismatch are not the same quantity."
                                : ": the fight was run differently, but the numbers are still damage."}
                        </li>
                    ))}
                </ul>
            </Section>
        </div>
    );
}

export default Guide;
