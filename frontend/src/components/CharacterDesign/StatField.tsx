import { Form } from "react-bootstrap";
import HintLabel from "./HintLabel";
import { STAT_LABELS, STAT_TOOLTIPS } from "./statText";
import type { FlatStatName } from "../../utils/importedCharacter";
import type { SheetProps } from "./useCharacterForm";

const StatField = ({ stat, sheet: { form, builder, errors } }: SheetProps & { stat: FlatStatName }) => (
    <div>
        <div className="mb-1"><HintLabel tooltip={STAT_TOOLTIPS[stat]}>{STAT_LABELS[stat]}</HintLabel></div>
        <Form.Control
            type="number" aria-label={STAT_LABELS[stat]} value={form.characterStats[stat] ?? 0}
            onChange={e => builder.setStat(stat, Number(e.target.value))}
        />
        {errors[stat] && <div className="text-danger">{errors[stat]}</div>}
    </div>
);

export default StatField;
