import { useState } from "react";
import { useGameDataStore } from "../../../store/gameDataStore";
import { capitalise } from "../../../utils/capitalise";
import { removeFromArsenals, renameInArsenals } from "./arsenalNames";
import { deleteAction, saveAction, useSavedActions } from "./useSavedActions";

function nameProblem(name, others, category) {
    if (!name.trim()) return "Name is required";
    const taken = others.some(a => a.name.toLowerCase() === name.trim().toLowerCase());
    return taken ? `A ${capitalise(category)} With This Name Already Exists.` : null;
}

export function useActionBuilder({ category, blank, fromSaved, toPayload }) {
    const { choices, refresh } = useSavedActions(category);
    const [form, setForm] = useState(blank);
    const [saved, setSaved] = useState(null);
    const [isEditing, setEditing] = useState(false);
    const [errors, setErrors] = useState({});
    const [saveError, setSaveError] = useState("");

    const open = (action) => { setSaved(action); setForm(action ? fromSaved(action) : blank); setErrors({}); };
    const reset = () => { open(null); setSaveError(""); };
    const attempt = async (verb, work) => {
        try { await work(); reset(); }
        catch (err) {
            console.error(`Failed to ${verb}:`, err);
            setSaveError(`Failed to ${verb}. Please try again.`);
        }
    };

    const save = () => {
        const name = nameProblem(form.name, choices.filter(a => a._id !== saved?._id), category);
        const { errors: problems, payload } = toPayload(form);
        const found = { ...problems, ...(name && { name }) };
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        attempt("save", async () => {
            await saveAction(saved?._id, payload);
            if (saved && saved.name !== payload.name) renameInArsenals(category, saved.name, payload.name);
            await refresh();
            await useGameDataStore.getState().refreshItems();
        });
    };
    const remove = () => attempt("delete", async () => {
        await deleteAction(saved._id);
        removeFromArsenals(category, saved.name);
        await refresh();
    });

    return {
        form, choices, saved, isEditing, errors, saveError, open, save, remove,
        change: (patch) => setForm(f => ({ ...f, ...patch })),
        swap: () => { setEditing(e => !e); reset(); },
    };
}
