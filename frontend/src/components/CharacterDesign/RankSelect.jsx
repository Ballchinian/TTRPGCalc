import { Form } from "react-bootstrap";
import { PROFICIENCY_RANKS } from "../../utils/proficiency";

const RankSelect = ({ rank = "untrained", onRank, ...props }) => (
    <Form.Select size="sm" value={rank} onChange={e => onRank(e.target.value)} {...props}>
        {PROFICIENCY_RANKS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
    </Form.Select>
);

export default RankSelect;
