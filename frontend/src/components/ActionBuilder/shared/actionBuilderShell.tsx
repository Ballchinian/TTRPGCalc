import type { ReactNode, CSSProperties } from "react";
import { Button, ButtonGroup, Card, Dropdown, Form } from "react-bootstrap";
import { FaTrashAlt } from "react-icons/fa";
import InputField from "../../utility/InputField";
import "../actionBuilder.css";
import type { SavedAction } from "../../../store/gameDataStore";
import type { FormErrors } from "./useActionBuilder";

interface BuilderControls {
    form: { name: string };
    choices: SavedAction[];
    saved: SavedAction | null;
    isEditing: boolean;
    errors: FormErrors;
    saveError: string;
    open: (action?: SavedAction) => void;
    change: (patch: { name: string }) => void;
    save: () => void;
    remove: () => void;
    swap: () => void;
}

interface BuilderPartProps {
    title: string;
    builder: BuilderControls;
}

const shellStyle: CSSProperties = { display: "flex", justifyContent: "center", maxWidth: "320px", margin: "0 auto" };

const SavedPicker = ({ title, builder: { form, choices, saved, open, change } }: BuilderPartProps) => (
    <ButtonGroup className="d-flex align-items-end mb-3">
        <Form.Control
            type="text" name="name" aria-label="Name" placeholder={`Select ${title.toLowerCase()} to change`}
            value={form.name} disabled={!saved} onChange={e => change({ name: e.target.value })}
        />
        <Dropdown as={ButtonGroup} onSelect={i => open(choices[Number(i)])}>
            <Dropdown.Toggle split aria-label={`Select ${title.toLowerCase()} to change`} />
            <Dropdown.Menu>
                {choices.map((action, i) => <Dropdown.Item key={action._id} eventKey={i}>{action.name}</Dropdown.Item>)}
            </Dropdown.Menu>
        </Dropdown>
    </ButtonGroup>
);

const EditButtons = ({ title, builder: { saved, save, remove, swap } }: BuilderPartProps) => (
    <div className="d-grid gap-2">
        <div className="d-flex gap-2">
            <Button variant="success" className="flex-grow-1" onClick={save}>✔️ Change {title}</Button>
            {saved && <Button variant="danger" onClick={remove}><FaTrashAlt /> Delete</Button>}
        </div>
        <Button variant="secondary" onClick={swap}>↪ Add New {title}s</Button>
    </div>
);

const AddButtons = ({ title, builder: { save, swap } }: BuilderPartProps) => (
    <div className="d-grid gap-2">
        <Button variant="success" onClick={save}>✔️ Add {title}</Button>
        <Button variant="secondary" onClick={swap}>↪ Edit Previous {title}s</Button>
    </div>
);

function ActionBuilderShell({ title, builder, children }: BuilderPartProps & { children: ReactNode }) {
    const { form, isEditing, errors, saveError, change } = builder;
    const Buttons = isEditing ? EditButtons : AddButtons;
    return (
        <div className="action-builder mt-5" style={shellStyle}>
            <Card>
                <h2 className="text-center mb-4">{isEditing ? "Change" : "Add"} {title}</h2>
                <Form key={isEditing ? "edit" : "add"} onSubmit={e => e.preventDefault()}>
                    {isEditing ? <SavedPicker title={title} builder={builder} /> : (
                        <InputField
                            label="Name" type="text" name="name" error={errors.name}
                            value={form.name} onChange={e => change({ name: e.target.value })}
                        />
                    )}
                    {children}
                    {saveError && <div role="alert" className="text-danger mb-2" style={{ fontSize: "13px" }}>{saveError}</div>}
                    <Buttons title={title} builder={builder} />
                </Form>
            </Card>
        </div>
    );
}

export default ActionBuilderShell;
