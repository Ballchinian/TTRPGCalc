import ActionBuilderShell from "../shared/actionBuilderShell";
import { useActionBuilder } from "../shared/useActionBuilder";
import { BLANK_SPELL, spellFromSaved, spellPayload } from "./spellData";
import SpellForm from "./SpellForm";

function SpellBuilder() {
    const builder = useActionBuilder({ category: "spell", blank: BLANK_SPELL, fromSaved: spellFromSaved, toPayload: spellPayload });
    return (
        <ActionBuilderShell title="Spell" builder={builder}>
            <SpellForm form={builder.form} change={builder.change} errors={builder.errors} />
        </ActionBuilderShell>
    );
}

export default SpellBuilder;
