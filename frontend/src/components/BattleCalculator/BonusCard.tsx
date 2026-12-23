import { useState, type ReactNode } from "react";
import { Button, Card, Dropdown } from "react-bootstrap";
import { cardStyle } from "./cardStyle";

interface BonusCardProps {
    title: string;
    placeholder: string;
    choices: Record<string, string>;
    onReset: () => void;
    children: (choice: string) => ReactNode;
}

function BonusCard({ title, placeholder, choices, onReset, children }: BonusCardProps) {
    const [choice, setChoice] = useState<string | null>(null);
    return (
        <Card style={cardStyle}>
            <h2 className="text-center mb-4">{title}</h2>
            <div className="d-flex justify-content-between align-items-center gap-3" style={{ marginBottom: "20px" }}>
                <Dropdown onSelect={setChoice}>
                    <Dropdown.Toggle variant="primary">{choice ?? placeholder}</Dropdown.Toggle>
                    <Dropdown.Menu>
                        {Object.entries(choices).map(([key, label]) => <Dropdown.Item key={key} eventKey={key}>{label}</Dropdown.Item>)}
                    </Dropdown.Menu>
                </Dropdown>
                <Button size="sm" variant="outline-danger" onClick={() => { onReset(); setChoice(null); }}>Reset</Button>
            </div>
            {choice && children(choice)}
        </Card>
    );
}

export default BonusCard;
