import type { CSSProperties } from "react";
import { Form } from "react-bootstrap";
import { rankLabel } from "../../data/spellRanks";
import { MAX_RANK } from "../../utils/resources";
import Hint from "../utility/Hint";
import SheetCard from "./SheetCard";
import type { SheetProps } from "./useCharacterForm";

interface SlotRowProps {
    rank: number;
    slots: number;
    onChange: (slots: number) => void;
}

const RANKS = Array.from({ length: MAX_RANK }, (_, i) => i + 1);
const MAX_FOCUS_POINTS = 3;
const MAX_SLOTS = 20;
const FOCUS_TOOLTIP = "Focus points pay for focus spells. Leave at 0 for anyone who has none: an empty pool is never checked.";
const SLOTS_TOOLTIP = "Slots per rank, per day. A rank left at 0 is not tracked at all, so casting from it is never blocked.";
const listStyle: CSSProperties = { maxHeight: "220px", overflowY: "auto", paddingRight: "4px" };

const count = (text: string, max: number) => Math.max(0, Math.min(max, Number(text) || 0));

function SlotRow({ rank, slots, onChange }: SlotRowProps) {
    return (
        <Form.Group className="d-flex align-items-center gap-2 mb-1" controlId={`slots-${rank}`}>
            <Form.Label className="mb-0" style={{ width: "48px", fontSize: "13px" }}>{rankLabel(rank)}</Form.Label>
            <Form.Control type="number" size="sm" min={0} max={MAX_SLOTS} value={slots} onChange={e => onChange(count(e.target.value, MAX_SLOTS))} />
        </Form.Group>
    );
}

function SpellResources({ sheet: { form: { resources }, change } }: SheetProps) {
    const { focusPoints, spellSlots } = resources;
    const setSlots = (rank: number, slots: number) => {
        const others = spellSlots.filter(s => s.rank !== rank);
        const next = slots > 0 ? [...others, { rank, slots }] : others;
        change({ resources: { ...resources, spellSlots: next.sort((a, b) => a.rank - b.rank) } });
    };

    return (
        <SheetCard width="220px" title="Spellcasting">
            <div className="mb-3">
                <div className="mb-2"><Hint text={FOCUS_TOOLTIP}>Focus points ?</Hint></div>
                <Form.Control
                    type="number" aria-label="Focus points" min={0} max={MAX_FOCUS_POINTS} value={focusPoints}
                    onChange={e => change({ resources: { ...resources, focusPoints: count(e.target.value, MAX_FOCUS_POINTS) } })}
                />
            </div>
            <div className="mb-2"><Hint text={SLOTS_TOOLTIP}>Spell slots ?</Hint></div>
            <div style={listStyle}>
                {RANKS.map(rank => (
                    <SlotRow key={rank} rank={rank} slots={spellSlots.find(s => s.rank === rank)?.slots ?? 0} onChange={n => setSlots(rank, n)} />
                ))}
            </div>
        </SheetCard>
    );
}

export default SpellResources;
