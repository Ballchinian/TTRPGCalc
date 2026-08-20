import calculator from '../../images/homepageImages/calculator.png';
import sword from '../../images/homepageImages/sword.png';
import shield from '../../images/homepageImages/shield.png';
import Card from 'react-bootstrap/Card';
import Button from 'react-bootstrap/Button';
import { NavLink } from 'react-router-dom';

import './Homepage.css';

/*
    The questions the app is built to answer, in the order they get asked. The page led with "a simple
    calculator for tabletop RPG players" for a long time, which describes the least interesting part
    of it: anybody can add dice up, and nobody else will tell you what the Fear you cast in round 1
    was worth by round 3.
*/
const ANSWERS = [
    {
        question: "What was that debuff worth?",
        answer: "Every condition remembers who applied it, in which round, with which action. The recap can then say what one particular Fear added to everyone else's attacks, and keep it apart from the frightened somebody else applied a round later.",
    },
    {
        question: "What damage never happened?",
        answer: "Resistance, immunity, temporary HP, and the hits your debuffs made the enemy miss are all counted. A control caster gets measured on what they took off the board, not only on what they put on it.",
    },
    {
        question: "Would one more debuff have paid for itself?",
        answer: "Each roll is also costed as if the target had been off-guard, frightened, or clumsy. What the missing debuff would have added is a number rather than a table argument.",
    },
    {
        question: "Did the change actually help?",
        answer: "Run the fight, save it, rewind, run it again with one thing different, and read the two side by side: per round, per action, and per combatant, against whichever one you set as the control.",
    },
];

function Homepage() {
    return <div className="homepage">
        <div className="homepageIntro">
            <h1>Find out what your round actually did</h1>
            <p className="homepageLead">
                A Pathfinder 2e combat simulator built around one question: when the fight is over, which of
                you changed the outcome? It resolves the encounter turn by turn under the real rules, then
                traces every point of damage back to the action, the condition, and the caster that caused it.
            </p>
            <div className="homepageActions">
                <NavLink to="/example-battle">
                    <Button variant="success" size="lg">See a finished fight</Button>
                </NavLink>
                <NavLink to="/battle-calculator/battle-simulator">
                    <Button variant="outline-light" size="lg">Open the simulator</Button>
                </NavLink>
                <NavLink to="/guide">
                    <Button variant="outline-light" size="lg">How it works</Button>
                </NavLink>
            </div>
        </div>

        <div className="homepageAnswers">
            {ANSWERS.map(({ question, answer }) => (
                <div key={question} className="homepageAnswer">
                    <h3>{question}</h3>
                    <p>{answer}</p>
                </div>
            ))}
        </div>

        <h2 className="homepageSectionHeading">Start here</h2>
        <p className="homepageSectionHint">
            A fight needs characters, and characters need something to hit each other with.
        </p>

        <div id="mainLinks" className="justify-content-center d-flex flex-wrap">
            <NavLink to="/character-selection">
                <Card>
                    <Card.Img className="w-10 h-10" variant="top" src={shield} />
                    <Card.Body>
                        <Card.Title>Character Builder</Card.Title>
                        <Card.Text>
                            HP, AC, saves, resistances and a class feature. Or import a character straight from
                            Pathbuilder 2e or Foundry.
                        </Card.Text>
                    </Card.Body>
                </Card>
            </NavLink>
            <NavLink to="/action-builder">
                <Card>
                    <Card.Img variant="top" src={sword} />
                    <Card.Body>
                        <Card.Title>Weapon and Spell Builder</Card.Title>
                        <Card.Text>
                            Traits, runes, critical specialization, saving throws, healing and the conditions a
                            spell applies.
                        </Card.Text>
                    </Card.Body>
                </Card>
            </NavLink>
            <NavLink to="/battle-calculator">
                <Card>
                    <Card.Img variant="top" src={calculator} />
                    <Card.Body>
                        <Card.Title>Battle Setup</Card.Title>
                        <Card.Text>
                            Pick the two parties and any standing bonuses, then run the encounter in the
                            simulator.
                        </Card.Text>
                    </Card.Body>
                </Card>
            </NavLink>
        </div>
    </div>
}

export default Homepage;
