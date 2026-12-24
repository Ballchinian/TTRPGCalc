import { useState } from "react";
import { useGameDataStore, type SavedAction } from "../../../store/gameDataStore";
import { capitalise } from "../../../utils/capitalise";
import { removeFromArsenals, renameInArsenals } from "./arsenalNames";
import { deleteAction, saveAction, useSavedActions, type ActionPayload, type ItemCategory } from "./useSavedActions";

export type FormErrors = Partial<Record<string, string>>;

interface BuilderSetup<Draft> {
    category: ItemCategory;
    blank: Draft;
    fromSaved: (action: SavedAction) => Draft;
    toPayload: (draft: Draft) => { errors: FormErrors; payload: ActionPayload | null };
}

function nameProblem(name: string, others: SavedAction[], category: ItemCategory) {
    if (!name.trim()) return "Name is required";
    const taken = others.some(a => a.name.toLowerCase() === name.trim().toLowerCase());
    return taken ? `A ${capitalise(category)} With This Name Already Exists.` : null;
}

export function useActionBuilder<Draft extends { name: string }>({ category, blank, fromSaved, toPayload }: BuilderSetup<Draft>) {
    const { choices, refresh } = useSavedActions(category);
    const [form, setForm] = useState(blank);
    const [saved, setSaved] = useState<SavedAction | null>(null);
    const [isEditing, setEditing] = useState(false);
    const [errors, setErrors] = useState<FormErrors>({});
    const [saveError, setSaveError] = useState("");

    const open = (action: SavedAction | null = null) => { setSaved(action); setForm(action ? fromSaved(action) : blank); setErrors({}); };
    const reset = () => { open(null); setSaveError(""); };
    const attempt = async (verb: string, work: () => Promise<void>) => {
        try { await work(); reset(); }
        catch (err) {
            console.error(`Failed to ${verb}:`, err);
            setSaveError(`Failed to ${verb}. Please try again.`);
        }
    };

    const save = () => {
        const name = nameProblem(form.name, choices.filter(a => a._id !== saved?._id), category);
        const { errors: problems, payload } = toPayload(form);
        const found: FormErrors = { ...problems, ...(name && { name }) };
        setErrors(found);
        if (Object.keys(found).length > 0 || !payload) return;
        attempt("save", async () => {
            await saveAction(saved?._id, payload);
            if (saved && saved.name !== payload.name) renameInArsenals(category, saved.name, payload.name);
            await refresh();
            await useGameDataStore.getState().refreshItems();
        });
    };
    const remove = () => attempt("delete", async () => {
        if (!saved) return;
        await deleteAction(saved._id);
        removeFromArsenals(category, saved.name);
        await refresh();
        await useGameDataStore.getState().refreshItems();
    });

    return {
        form, choices, saved, isEditing, errors, saveError, open, save, remove,
        change: (patch: Partial<Draft>) => setForm(f => ({ ...f, ...patch })),
        swap: () => { setEditing(e => !e); reset(); },
    };
}
