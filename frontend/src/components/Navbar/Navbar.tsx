import { Container, Nav, Navbar as BsNavbar } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import { logout } from "../../auth";
import "./Navbar.css";

const LINKS = {
    "/home": "Home",
    "/action-builder": "Weapon/Spell Builder",
    "/battle-calculator": "Calculator",
    "/battle-calculator/battle-simulator/worth-it": "Is It Worth It?",
    "/character-selection": "Character Select",
    "/guide": "How It Works",
};

function Navbar({ onLogout }: { onLogout?: () => void }) {
    const navigate = useNavigate();
    const logOut = async () => {
        await logout();
        onLogout?.();
        navigate("/");
    };

    return (
        <BsNavbar bg="dark" variant="dark" expand="md" className="site-navbar">
            <Container className="d-flex justify-content-between align-items-center">
                <Link to="/home" className="site-name h4">TTRPG Calculator</Link>
                <Nav className="ms-auto">
                    {Object.entries(LINKS).map(([path, label]) => <Nav.Link key={path} as={Link} to={path}>{label}</Nav.Link>)}
                    <Nav.Link as="button" type="button" className="log-out" onClick={logOut}>Log Out</Nav.Link>
                </Nav>
            </Container>
        </BsNavbar>
    );
}

export default Navbar;
