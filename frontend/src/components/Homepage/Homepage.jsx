import calculator from '../../images/homepageImages/calculator.png';
import sword from '../../images/homepageImages/sword.png';
import shield from '../../images/homepageImages/shield.png';
import Card from 'react-bootstrap/Card';
import Button from 'react-bootstrap/Button';
import { NavLink } from 'react-router-dom';

import './Homepage.css';

/*
    The questions the app is built to answer, in the order they get asked. They lead the page because
    anybody can add dice up, and few tools say what a Fear is worth before it is cast.
*/
const ANSWERS = [
    {
        question: "Is Fear worth it, or should I cast Fireball?",
        answer: "Pick two actions and see which one deals more damage on average. A debuff is counted by the extra damage your party's attacks deal while it lasts, over three turns, so it can be weighed against a spell that simply hits people.",
    },
    {
        question: "What damage never happened?",
        answer: "Resistance, immunity, temporary HP, and the hits your debuffs made the enemy miss are all counted. A control caster gets measured on what they took off the board, not only on what they put on it.",
    },
    {
        question: "What if they make the save?",
        answer: "Every result is counted by how likely it is, from a critical success to a critical failure. You see the chance of each one and the damage it adds, so an average is never hiding a gamble.",
    },
    {
        question: "Did the change actually help?",
        answer: "Run the fight, save it, rewind, run it again with one thing different, and read the two side by side: per round, per action, and per combatant, against whichever one you set as the control.",
    },
];

function Homepage() {
    return <div className="homepage">
        <div className="homepageIntro">
            <h1>Find out what your turn is worth</h1>
            <p className="homepageLead">
                A Pathfinder 2e damage calculator built around one question: which action deals more damage on
                average? It weighs a debuff against a damaging spell, and plays whole encounters out turn by turn
                under the real rules.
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
