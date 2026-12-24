import { HOUSE_RULES } from "../../data/houseRules";
import { useGameStore } from "../../store/gameStore";
import { useHouseRulesStore } from "../../store/houseRulesStore";
import SelectField from "../utility/SelectField";

function HouseRules() {
    const game = useGameStore(state => state.game);
    const rules = useHouseRulesStore(state => state.rules[game]);
    const changeRules = useHouseRulesStore(state => state.changeRules);
    const { usual, words } = HOUSE_RULES[game];
    const changed = words.filter(({ rule }) => rules[rule] !== usual[rule]).length;
    return (
        <details className="border border-secondary rounded p-3 mb-3">
            <summary className="fw-semibold">{changed > 0 ? `House rules (${changed} changed)` : "House rules"}</summary>
            <p className="mt-2">
                Change these if your group plays differently. They count for attack rolls on this page, not for saves.
                {game === "dnd" && " Flanking helps your party's attacks from up close."}
            </p>
            <div className="row g-3">
                {words.map(({ rule, label, choices }) => (
                    <SelectField
                        key={rule} arrow label={label} className="col-12 col-md-6" value={String(rules[rule])}
                        options={choices.map(({ label: text, change }) => ({
                            value: String(change[rule]), label: change[rule] === usual[rule] ? `${text} (usual)` : text,
                        }))}
                        onChange={e => changeRules(game, choices.find(({ change }) => String(change[rule]) === e.target.value)?.change ?? {})}
                    />
                ))}
            </div>
        </details>
    );
}

export default HouseRules;
