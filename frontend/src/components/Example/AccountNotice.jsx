import { Button, Card } from "react-bootstrap";
import { Link } from "react-router-dom";

const WITHOUT_ACCOUNT = [
    "Read a battle somebody has shared with you",
    "Read the example battle end to end",
];
const WITH_ACCOUNT = [
    "Build characters, weapons and spells, or import them from Pathbuilder 2e and Foundry",
    "See which of two actions deals more damage on average, and play encounters out turn by turn",
    "Keep up to 30 battles and compare them against each other",
];

const AccountNotice = () => (
    <Card>
        <Card.Body>
            <h5 className="mb-3">Reading this needed no account. Running your own does.</h5>
            <div className="small">
                <div className="text-muted mb-1">No account needed:</div>
                <ul className="mb-3">{WITHOUT_ACCOUNT.map(item => <li key={item}>{item}</li>)}</ul>
                <div className="text-muted mb-1">Needs a free account, because it is stored against you rather than in this browser:</div>
                <ul className="mb-0">{WITH_ACCOUNT.map(item => <li key={item}>{item}</li>)}</ul>
            </div>
            <div className="d-flex flex-wrap gap-2 mt-3">
                <Button as={Link} to="/register" variant="success">Create a free account</Button>
                <Button as={Link} to="/" variant="outline-light">Sign in</Button>
            </div>
        </Card.Body>
    </Card>
);

export default AccountNotice;
