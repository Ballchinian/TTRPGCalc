import { Container, Nav, Navbar as BsNavbar } from "react-bootstrap";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { logout } from "../../auth";
import { useSignedIn } from "../../signedIn";
import "./Navbar.css";

const COMPARE = { "/": "Compare" };
const GUIDE = { "/guide": "Guide" };
const SIGNED_IN_LINKS = {
    ...COMPARE,
    "/battle-calculator/battle-simulator": "Battle",
    "/character-selection": "Characters",
    ...GUIDE,
};
const SIGNED_OUT_LINKS = { ...COMPARE, ...GUIDE, "/sign-in": "Sign in", "/register": "Create account" };

function linksFor(signedIn: boolean | null) {
    if (signedIn === null) return { ...COMPARE, ...GUIDE };
    return signedIn ? SIGNED_IN_LINKS : SIGNED_OUT_LINKS;
}

function Navbar({ onLogout }: { onLogout: () => void }) {
    const signedIn = useSignedIn();
    const navigate = useNavigate();
    const logOut = async () => {
        await logout();
        onLogout();
        navigate("/");
    };

    return (
        <BsNavbar bg="dark" variant="dark" expand className="site-navbar">
            <Container className="flex-wrap">
                <Link to="/" className="site-name h4">TTRPG Calculator</Link>
                <Nav className="flex-wrap">
                    {Object.entries(linksFor(signedIn)).map(([path, label]) => <Nav.Link key={path} as={NavLink} to={path} end={path === "/"}>{label}</Nav.Link>)}
                    {signedIn && <Nav.Link as="button" type="button" className="log-out" onClick={logOut}>Log out</Nav.Link>}
                </Nav>
            </Container>
        </BsNavbar>
    );
}

export default Navbar;
