import ActionBuilderShell from "../shared/actionBuilderShell";
import { useActionBuilder } from "../shared/useActionBuilder";
import { BLANK_WEAPON, weaponFromSaved, weaponPayload } from "./weaponData";
import WeaponForm from "./WeaponForm";

function WeaponBuilder() {
    const builder = useActionBuilder({ category: "weapon", blank: BLANK_WEAPON, fromSaved: weaponFromSaved, toPayload: weaponPayload });
    return (
        <ActionBuilderShell title="Weapon" builder={builder}>
            <WeaponForm form={builder.form} change={builder.change} errors={builder.errors} />
        </ActionBuilderShell>
    );
}

export default WeaponBuilder;
