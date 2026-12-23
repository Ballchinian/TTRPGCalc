import { Form, type FormSelectProps } from "react-bootstrap";
import { PROFICIENCY_RANKS, type ProficiencyRank } from "../../utils/proficiency";

interface RankSelectProps extends Omit<FormSelectProps, "value" | "onChange"> {
    rank?: ProficiencyRank;
    onRank: (rank: ProficiencyRank) => void;
}

const RankSelect = ({ rank = "untrained", onRank, ...props }: RankSelectProps) => (
    <Form.Select size="sm" value={rank} onChange={e => onRank(e.target.value as ProficiencyRank)} {...props}>
        {PROFICIENCY_RANKS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
    </Form.Select>
);

export default RankSelect;
