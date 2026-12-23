import { Link } from "react-router-dom";
import { Button, Card } from "react-bootstrap";

/*
    Where the account line falls, said in the same words everywhere a person without one can reach.

    Almost nothing here works signed out, and the part that does is the part somebody lands on first:
    a share link, or the example battle. Left unsaid, the next thing they learn is that the fight they
    have just spent twenty minutes on cannot be kept. Saying it on the way in costs a paragraph.
*/

export const WITHOUT_ACCOUNT = [
    "Read a battle somebody has shared with you",
    "Read the example battle end to end",
];

export const WITH_ACCOUNT = [
    "Build characters, weapons and spells, or import them from Pathbuilder 2e and Foundry",
    "See which of two actions deals more damage on average, and play encounters out turn by turn",
    "Keep up to 30 battles and compare them against each other",
];

/*
    `variant` picks how loudly it asks. "cta" is the version for somebody who has just finished
    reading something and might want their own, "quiet" is the footnote version for a page that was
    about something else.
*/
function AccountNotice({ variant = "cta", heading = "What an account is for" }) {
    const lists = (
        <div className="small">
            <div className="text-muted mb-1">No account needed:</div>
            <ul className="mb-3">{WITHOUT_ACCOUNT.map(item => <li key={item}>{item}</li>)}</ul>
            <div className="text-muted mb-1">Needs a free account, because it is stored against you rather than in this browser:</div>
            <ul className="mb-0">{WITH_ACCOUNT.map(item => <li key={item}>{item}</li>)}</ul>
        </div>
    );

    if (variant === "quiet") {
        return (
            <div className="mt-4 pt-3 border-top border-secondary">
                <div className="fw-semibold mb-2">{heading}</div>
                {lists}
                <div className="mt-3 small">
                    <Link to="/register">Create one</Link> or <Link to="/">sign in</Link>.
                </div>
            </div>
        );
    }

    return (
        <Card>
            <Card.Body>
                <h5 className="mb-3">{heading}</h5>
                {lists}
                <div className="d-flex flex-wrap gap-2 mt-3">
                    <Link to="/register"><Button variant="success">Create a free account</Button></Link>
                    <Link to="/"><Button variant="outline-light">Sign in</Button></Link>
                </div>
            </Card.Body>
        </Card>
    );
}

export default AccountNotice;
