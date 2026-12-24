import type { ReactNode } from "react";
import SelectField from "../utility/SelectField";
import OptionPicker, { type PickerDetails } from "./OptionPicker";
import { Answer, Breakdown } from "./Verdict";
import type { ChosenAction } from "../../../../backend/modules/worth/outcomes.ts";
import type { PickedOption, UsualPicks } from "../../store/worthStore";
import type { Comparison, Named } from "./worthWords";

interface WorthComparisonProps {
    comparison: Comparison | null;
    heroes: Named[];
    foes: Named[];
    hero: Named;
    onHero: (id: string) => void;
    situation?: ReactNode;
    options: (PickedOption | null)[];
    actions: ChosenAction[];
    detailsOf: (option: PickedOption | null) => PickerDetails | null;
    onPick: (index: number, action: ChosenAction | null) => void;
    onChange: (index: number, option: PickedOption) => void;
    usualById: UsualPicks;
    order: string[];
    notes: string[];
    children: ReactNode;
}

function WorthComparison({
    comparison, heroes, foes, hero, onHero, situation, options, actions, detailsOf, onPick, onChange, usualById, order, notes, children,
}: WorthComparisonProps) {
    return (
        <>
            {comparison ? <Answer comparison={comparison} heroes={heroes} /> : <p role="status" className="fs-5">Choose two actions and who they hit.</p>}
            <div className="d-flex flex-wrap gap-4 align-items-end mb-3">
                <SelectField
                    arrow label="Who is acting?" className="" options={heroes.map(h => ({ value: h.id, label: h.name }))}
                    value={hero.id} onChange={e => onHero(e.target.value)}
                />
                {situation}
            </div>
            <div className="row g-3 mb-3">
                {["This action", "Or this one"].map((label, i) => (
                    <div key={label} className="col-12 col-md-6">
                        <OptionPicker
                            label={label} name={`worth-${i}`} option={options[i] ?? null} actions={actions} details={detailsOf(options[i] ?? null)}
                            onPick={action => onPick(i, action)} onChange={option => onChange(i, option)}
                        />
                    </div>
                ))}
            </div>
            {comparison && (
                <Breakdown
                    comparison={comparison} heroes={heroes} foes={foes} usualById={usualById}
                    order={order} notes={notes} heroName={hero.name}
                />
            )}
            {children}
        </>
    );
}

export default WorthComparison;
