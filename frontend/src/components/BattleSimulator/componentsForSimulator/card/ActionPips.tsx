import Pip from "../../../utility/Pip";

interface ActionPipsProps {
    actions?: boolean[];
    compact: boolean;
    onToggle: (index: number) => void;
}

const ActionPips = ({ actions = [true, true, true], compact, onToggle }: ActionPipsProps) => (
    <div className={`d-flex justify-content-center ${compact ? "mb-2" : "mb-3"}`}>
        {actions.map((left, i) => (
            <Pip key={i} lit={left} compact={compact} label={`Action ${i + 1}: ${left ? "left" : "spent"}`} onClick={() => onToggle(i)} />
        ))}
    </div>
);

export default ActionPips;
