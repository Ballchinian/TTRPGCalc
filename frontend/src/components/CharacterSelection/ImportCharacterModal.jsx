import { useState } from "react";
import { Button, ButtonGroup, Form } from "react-bootstrap";
import { capitalise } from "../../utils/capitalise";
import { RANK_IDS } from "../../utils/proficiency";
import DarkModal from "../utility/DarkModal";
import InputField from "../utility/InputField";
import SelectField from "../utility/SelectField";
import { readCode, readText } from "./readImport";

const SOURCES = { pathbuilder: "Pathbuilder 2e", foundry: "Foundry VTT" };
const METHODS = { code: "Reference code", paste: "Paste / upload JSON" };
const PASTE = {
    pathbuilder: { label: "Paste the exported JSON, or choose a .json file:", placeholder: '{ "success": true, "build": { ... } }' },
    foundry: {
        label: "In Foundry: right-click the actor -> Export Data. Paste that JSON, or choose the .json file:",
        placeholder: '{ "name": "...", "type": "character", "system": { ... } }',
    },
};
const BLANK = { code: "", text: "" };

const SourceButtons = ({ source, onChange }) => (
    <fieldset>
        <legend className="text-muted small mb-2">Source</legend>
        <ButtonGroup className="mb-3 w-100">
            {Object.entries(SOURCES).map(([id, label]) => (
                <Button key={id} variant={source === id ? "primary" : "outline-secondary"} aria-pressed={source === id} onClick={() => onChange(id)}>{label}</Button>
            ))}
        </ButtonGroup>
    </fieldset>
);

const MethodRadios = ({ method, onChange }) => (
    <fieldset>
        <legend className="text-muted small mb-2">Method</legend>
        <div className="d-flex gap-3 mb-3">
            {Object.entries(METHODS).map(([id, label]) => (
                <Form.Check key={id} type="radio" name="import-method" id={`import-method-${id}`} label={label} checked={method === id} onChange={() => onChange(id)} />
            ))}
        </div>
    </fieldset>
);

const CodeField = ({ value, onChange, onEnter }) => (
    <InputField
        className="" label={<span className="small">In Pathbuilder: <em>Export -&gt; Export to JSON</em>, then enter the number it gives you.</span>}
        type="text" inputMode="numeric" placeholder="e.g. 163111" value={value}
        onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === "Enter") onEnter(); }}
    />
);

function PasteField({ source, value, onChange, onError }) {
    const readFile = async ({ target }) => {
        const file = target.files?.[0];
        if (!file) return;
        try { onChange(await file.text()); }
        catch { onError("Couldn't read that file."); }
    };
    return (
        <>
            <Form.Group controlId="import-json">
                <Form.Label className="small">{PASTE[source].label}</Form.Label>
                <Form.Control
                    as="textarea" rows={5} placeholder={PASTE[source].placeholder} style={{ fontFamily: "monospace", fontSize: "12px" }}
                    value={value} onChange={e => onChange(e.target.value)}
                />
            </Form.Group>
            <Form.Control type="file" aria-label="Exported .json file" accept="application/json,.json" className="mt-2" onChange={readFile} />
        </>
    );
}

const WeaponRankField = ({ value, onChange }) => (
    <SelectField
        arrow className="mb-3" label={<span className="small">Weapon proficiency (used to estimate your attack bonus - adjust on the next screen):</span>}
        options={RANK_IDS.map(rank => ({ value: rank, label: capitalise(rank) }))} value={value} onChange={e => onChange(e.target.value)}
    />
);

function ImportCharacterModal({ show, onHide, onImported }) {
    const [source, setSource] = useState("pathbuilder");
    const [method, setMethod] = useState("code");
    const [martialRank, setMartialRank] = useState("expert");
    const [entry, setEntry] = useState(BLANK);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const byCode = source === "pathbuilder" && method === "code";

    const close = () => { setEntry(BLANK); setError(""); onHide(); };
    const changeSource = (next) => { setSource(next); setError(""); if (next === "foundry") setMethod("paste"); };
    const importCharacter = async () => {
        setError("");
        setLoading(byCode);
        try {
            const imported = byCode ? await readCode(entry.code) : readText(entry.text, { source, martialRank });
            close();
            onImported(imported);
        } catch (err) {
            console.error("Import failed:", err);
            setError(err.message || "Couldn't read that character.");
        }
        setLoading(false);
    };
    const footer = (
        <>
            <Button variant="outline-secondary" onClick={close} disabled={loading}>Cancel</Button>
            <Button variant="success" onClick={importCharacter} disabled={loading}>{loading ? "Importing..." : "Import"}</Button>
        </>
    );

    return (
        <DarkModal show={show} onHide={close} title="Import character" footer={footer}>
            <SourceButtons source={source} onChange={changeSource} />
            {source === "pathbuilder" && <MethodRadios method={method} onChange={next => { setMethod(next); setError(""); }} />}
            {source === "foundry" && <WeaponRankField value={martialRank} onChange={setMartialRank} />}
            {byCode
                ? <CodeField value={entry.code} onChange={code => setEntry({ ...entry, code })} onEnter={importCharacter} />
                : <PasteField source={source} value={entry.text} onError={setError} onChange={text => { setEntry({ ...entry, text }); setError(""); }} />}
            {error && <div role="alert" className="text-danger mt-3 small">{error}</div>}
        </DarkModal>
    );
}

export default ImportCharacterModal;
