import { Container, Nav, Navbar as BsNavbar } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import { logout } from "../../auth";
import "./Navbar.css";

interface NavbarProps {
    authed: boolean | null;
    onLogout: () => void;
}

const COMPARE = { "/": "Compare" };
const GUIDE = { "/guide": "Guide" };
const SIGNED_IN_LINKS = {
    ...COMPARE,
    "/home": "Home",
    "/action-builder": "Weapon/Spell Builder",
    "/battle-calculator": "Calculator",
    "/character-selection": "Character Select",
    ...GUIDE,
};
const SIGNED_OUT_LINKS = { ...COMPARE, ...GUIDE, "/sign-in": "Sign in", "/register": "Create account" };

function linksFor(authed: boolean | null) {
    if (authed === null) return { ...COMPARE, ...GUIDE };
    return authed ? SIGNED_IN_LINKS : SIGNED_OUT_LINKS;
}

function Navbar({ authed, onLogout }: NavbarProps) {
    const navigate = useNavigate();
    const logOut = async () => {
        await logout();
        onLogout();
        navigate("/");
    };

    return (
        <BsNavbar bg="dark" variant="dark" expand="md" className="site-navbar">
            <Container className="d-flex justify-content-between align-items-center">
                <Link to="/" className="site-name h4">TTRPG Calculator</Link>
                <Nav className="ms-auto">
                    {Object.entries(linksFor(authed)).map(([path, label]) => <Nav.Link key={path} as={Link} to={path}>{label}</Nav.Link>)}
                    {authed && <Nav.Link as="button" type="button" className="log-out" onClick={logOut}>Log out</Nav.Link>}
                </Nav>
            </Container>
        </BsNavbar>
    );
}

export default Navbar;
