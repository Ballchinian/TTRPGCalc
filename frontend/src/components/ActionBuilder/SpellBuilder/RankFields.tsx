import type { CSSProperties } from "react";
import { Col, Form, Row } from "react-bootstrap";
import { isCantrip, rankLabel, SPELL_RANKS } from "../../../data/spellRanks";
import Hint from "../../utility/Hint";
import type { HeighteningDraft, SpellFieldsProps } from "./spellData";

interface HeighteningProps {
    value: HeighteningDraft;
    onChange: (patch: Partial<HeighteningDraft>) => void;
}

const RANK_HINT = "The rank the spell is written at. A cantrip is always cast at half the caster's level rounded up, so it is never chosen at cast time.";
const HEIGHTENING_HINT = "What one step up the ranks adds, e.g. \"Heightened (+1) the damage increases by 2d6\". The dice and the flat amount are added to the spell's first damage effect, or its first healing effect when it deals no damage.";
const hintStyle: CSSProperties = { display: "block", marginBottom: "0.5rem" };

const Heightening = ({ value: { interval, dice, flat }, onChange }: HeighteningProps) => (
    <Row>
        <Col xs={4}>
            <Form.Control as="select" aria-label="Heightened every" value={interval} onChange={e => onChange({ interval: Number(e.target.value) })}>
                <option value={1}>Every rank</option>
                <option value={2}>Every 2 ranks</option>
            </Form.Control>
        </Col>
        <Col xs={4}>
            <Form.Control type="text" aria-label="Dice added" placeholder="e.g. 2d6" value={dice} onChange={e => onChange({ dice: e.target.value })} />
        </Col>
        <Col xs={4}>
            <Form.Control type="number" aria-label="Flat amount added" min={0} placeholder="flat" value={flat} onChange={e => onChange({ flat: e.target.value })} />
        </Col>
    </Row>
);

const RankFields = ({ form: { rank, heightening }, change, error }: SpellFieldsProps & { error?: string }) => (
    <Row className="mb-4">
        <Col md={4}>
            <Hint text={RANK_HINT} style={hintStyle}>Rank ?</Hint>
            <Form.Control as="select" name="rank" aria-label="Rank" value={rank} onChange={e => change({ rank: Number(e.target.value) })}>
                {SPELL_RANKS.map(r => <option key={r} value={r}>{rankLabel(r)}</option>)}
            </Form.Control>
        </Col>
        <Col md={8}>
            <Hint text={HEIGHTENING_HINT} style={hintStyle}>Heightening ?</Hint>
            <Heightening value={heightening} onChange={patch => change({ heightening: { ...heightening, ...patch } })} />
            {isCantrip(rank) && (
                <div className="text-muted mt-1" style={{ fontSize: "0.8em" }}>
                    A cantrip's rank rises with the caster's level, so this is applied at cast time without anyone picking it.
                </div>
            )}
            {error && <div role="alert" className="text-danger">{error}</div>}
        </Col>
    </Row>
);

export default RankFields;
