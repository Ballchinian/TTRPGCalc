import type { CSSProperties } from "react";
import { Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import "./actionBuilder.css";

const buttonStyle: CSSProperties = { width: "200px" };

function ActionBuilder() {
    const navigate = useNavigate();
    return (
        <div className="container text-center" style={{ marginTop: "8vh" }}>
            <h4>Please choose below what you would like to make</h4>
            <div className="mt-4">
                <Button variant="success" className="m-2" style={buttonStyle} onClick={() => navigate("/action-builder/weapon")}>Weapon</Button>
                <Button variant="success" className="m-2" style={buttonStyle} onClick={() => navigate("/action-builder/spell")}>Spell</Button>
            </div>
        </div>
    );
}

export default ActionBuilder;
