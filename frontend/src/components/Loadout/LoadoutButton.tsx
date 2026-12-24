import { useState } from "react";
import SmallButton from "../utility/SmallButton";
import LoadoutDialog, { type LoadoutOwner } from "./LoadoutDialog";

function LoadoutButton({ owner, className }: { owner: LoadoutOwner; className?: string }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <SmallButton className={className} aria-label={`Weapons and spells for ${owner.name}`} onClick={() => setOpen(true)}>
                Weapons and spells
            </SmallButton>
            {open && <LoadoutDialog owner={owner} onClose={() => setOpen(false)} />}
        </>
    );
}

export default LoadoutButton;
