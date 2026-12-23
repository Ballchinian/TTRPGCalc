import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { RANGED_GROUPS } from "../../data/weaponGroups";
import { useGameDataStore } from "../../store/gameDataStore";
import { weaponAction } from "../../utils/weaponAction";

const ACTIONS_URL = `${BACKEND_BASE_URL}/actions`;
const ATTACK = { name: "attack", label: "Attack" };
const RANGED = { name: "ranged", label: "Ranged" };

//Pathbuilder counts Strength in a melee weapon's damage bonus, and the engine adds it again
function flatDamage({ group, damageBonus }, strMod) {
    if (damageBonus == null) return 0;
    return RANGED_GROUPS.has(group) ? damageBonus : damageBonus - strMod;
}

const importedAction = (weapon, strMod) => weaponAction({
    ...weapon,
    traits: RANGED_GROUPS.has(weapon.group) ? [ATTACK, RANGED] : [ATTACK],
    number: { numRolled: weapon.numRolled, diceRolled: weapon.diceRolled, modifier: flatDamage(weapon, strMod) },
});

async function savedWeaponNames() {
    const res = await apiFetch(ACTIONS_URL);
    if (!res?.ok) return new Set();
    const { weapons = [] } = await res.json();
    return new Set(weapons.map(w => String(w.name).toLowerCase()));
}

function uniqueName(name, taken) {
    let candidate = name;
    for (let n = 1; taken.has(candidate.toLowerCase()); n++) candidate = `${name} (imported${n > 1 ? ` ${n}` : ""})`;
    return candidate;
}

export async function addImportedWeapons(weapons, strMod) {
    const taken = await savedWeaponNames();
    let added = 0;
    for (const weapon of weapons) {
        const name = uniqueName(weapon.name, taken);
        const res = await apiFetch(ACTIONS_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(importedAction({ ...weapon, name }, strMod)),
        });
        if (res?.ok) { taken.add(name.toLowerCase()); added++; }
    }
    await useGameDataStore.getState().refreshItems();
    return added;
}
