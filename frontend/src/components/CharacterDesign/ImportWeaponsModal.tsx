import { useState, type CSSProperties } from "react";
import { Form } from "react-bootstrap";
import { WEAPON_GROUPS } from "../../data/weaponGroups";
import { capitalise } from "../../utils/capitalise";
import DarkModal from "../utility/DarkModal";
import DialogButtons from "../utility/DialogButtons";
import { addImportedWeapons } from "./addImportedWeapons";
import type { ImportedWeapon } from "../../utils/pathbuilderWeapons";

type ImportRow = ImportedWeapon & { include: boolean };

interface WeaponRowProps {
    id: string;
    weapon: ImportRow;
    onChange: (patch: Partial<ImportRow>) => void;
}

interface ImportWeaponsModalProps {
    weapons: ImportedWeapon[];
    strMod: number;
    onDone: () => void;
}

const rowStyle: CSSProperties = { display: "flex", alignItems: "center", gap: "10px", padding: "8px 0", borderTop: "1px solid rgba(255,255,255,0.08)" };
const damageStyle: CSSProperties = { minWidth: "92px", textAlign: "right" };

const damageText = ({ numRolled, diceRolled, striking, potency, damageType }: ImportedWeapon) =>
    `${numRolled + (striking || 0)}d${diceRolled} ${damageType.toLowerCase()}${potency ? ` · +${potency}` : ""}`;

const WeaponRow = ({ id, weapon, onChange }: WeaponRowProps) => (
    <div style={rowStyle}>
        <Form.Check
            id={id} className="flex-fill" label={weapon.name} checked={weapon.include}
            onChange={e => onChange({ include: e.target.checked })}
        />
        <Form.Select
            size="sm" className="w-auto" aria-label={`Weapon group for ${weapon.name}`}
            value={weapon.group} onChange={e => onChange({ group: e.target.value })}
        >
            <option value="">-- Group (none) --</option>
            {WEAPON_GROUPS.map(g => <option key={g} value={g}>{capitalise(g)}</option>)}
        </Form.Select>
        <span className="small text-muted" style={damageStyle}>{damageText(weapon)}</span>
    </div>
);

function ImportWeaponsModal({ weapons, strMod, onDone }: ImportWeaponsModalProps) {
    const [rows, setRows] = useState(() => weapons.map(w => ({ ...w, include: true })));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const chosen = rows.filter(r => r.include);
    const setRow = (i: number, patch: Partial<ImportRow>) => setRows(all => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));

    const add = async () => {
        setBusy(true);
        setError("");
        try {
            const added = await addImportedWeapons(chosen, strMod);
            if (added === chosen.length) { onDone(); return; }
            setError(`Added ${added} of ${chosen.length}. Some weapons couldn't be saved - you can add them manually in the Action Builder.`);
        } catch (err) {
            console.error("Importing weapons failed:", err);
            setError("Couldn't add weapons. You can still add them manually in the Action Builder.");
        }
        setBusy(false);
    };
    const footer = (
        <DialogButtons
            cancel="Skip" onCancel={onDone} busy={busy} disabled={chosen.length === 0} onConfirm={add}
            confirm={busy ? "Adding..." : `Add ${chosen.length} weapon${chosen.length === 1 ? "" : "s"}`}
        />
    );

    return (
        <DarkModal show backdrop="static" onHide={() => { if (!busy) onDone(); }} title="Add weapons from this character?" footer={footer}>
            <p className="text-muted small">
                These weapons came from the import. Pick which to add to your arsenal and confirm the weapon group (it sets
                critical specialisation and melee vs. ranged).
            </p>
            {rows.map((weapon, i) => <WeaponRow key={i} id={`import-weapon-${i}`} weapon={weapon} onChange={patch => setRow(i, patch)} />)}
            {error && <div role="alert" className="text-warning small mt-3">{error}</div>}
        </DarkModal>
    );
}

export default ImportWeaponsModal;
