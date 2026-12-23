import { Card } from "react-bootstrap";
import { Link } from "react-router-dom";
import calculator from "../../images/homepageImages/calculator.png";
import shield from "../../images/homepageImages/shield.png";
import sword from "../../images/homepageImages/sword.png";
import LinkButton from "../utility/LinkButton";
import "./Homepage.css";

const ANSWERS = [
    {
        question: "Is Fear worth it, or should I cast Fireball?",
        answer: "Pick two actions and see which one deals more damage on average. A debuff is counted by the extra damage your party's attacks deal while it lasts, over three turns, so it can be weighed against a spell that simply hits people.",
    },
    {
        question: "What about the damage my party avoids?",
        answer: "The comparison also shows how much damage an action saves your party, such as the attacks a debuff makes an enemy miss. It is kept apart from the damage dealt, because the two are different things.",
    },
    {
        question: "What if they make the save?",
        answer: "Every result is counted by how likely it is, from a critical success to a critical failure. You see the chance of each one and the damage it adds, so an average is never hiding a gamble.",
    },
];

const STARTING_POINTS = [
    {
        path: "/character-selection", image: shield, title: "Character Builder",
        text: "HP, AC, saves, resistances and a class feature. Or import a character straight from Pathbuilder 2e or Foundry.",
    },
    {
        path: "/action-builder", image: sword, title: "Weapon and Spell Builder",
        text: "Traits, runes, critical specialization, saving throws, healing and the conditions a spell applies.",
    },
    {
        path: "/battle-calculator", image: calculator, title: "Battle Setup",
        text: "Pick the two parties and any standing bonuses, then run the encounter in the simulator.",
    },
];

const Intro = () => (
    <div className="homepageIntro">
        <h1>Find out what your turn is worth</h1>
        <p className="homepageLead">
            A Pathfinder 2e damage calculator built around one question: which action deals more damage on
            average? It weighs a debuff against a damaging spell, and plays whole encounters out turn by turn
            under the real rules.
        </p>
        <div className="homepageActions">
            <LinkButton to="/example-battle" variant="success" size="lg">See a finished fight</LinkButton>
            <LinkButton to="/battle-calculator/battle-simulator" variant="outline-light" size="lg">Open the simulator</LinkButton>
            <LinkButton to="/guide" variant="outline-light" size="lg">How it works</LinkButton>
        </div>
    </div>
);

const Homepage = () => (
    <div className="homepage">
        <Intro />
        <div className="homepageAnswers">
            {ANSWERS.map(({ question, answer }) => (
                <div key={question} className="homepageAnswer">
                    <h3>{question}</h3>
                    <p>{answer}</p>
                </div>
            ))}
        </div>
        <h2 className="homepageSectionHeading">Start here</h2>
        <p className="homepageSectionHint">A fight needs characters, and characters need something to hit each other with.</p>
        <div id="mainLinks" className="justify-content-center d-flex flex-wrap">
            {STARTING_POINTS.map(({ path, image, title, text }) => (
                <Link key={path} to={path}>
                    <Card>
                        <Card.Img variant="top" src={image} alt="" />
                        <Card.Body>
                            <Card.Title>{title}</Card.Title>
                            <Card.Text>{text}</Card.Text>
                        </Card.Body>
                    </Card>
                </Link>
            ))}
        </div>
    </div>
);

export default Homepage;
