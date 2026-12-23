import type { CSSProperties } from "react";
import { Dropdown } from "react-bootstrap";
import { isCantrip, rankLabel } from "../../../../data/spellRanks";
import { castCost, costLabel, remainingFor } from "../../../../utils/resources";
import { rankOptions } from "./castRank";
import FixedValue from "./FixedValue";
import type { SavedAction } from "../../../../store/gameDataStore";
import type { ResourcePool } from "../../../../utils/resources";

interface RemainingCastsProps {
    spell: SavedAction;
    castRank: number;
    resources?: ResourcePool | null;
}

interface CastRankPickerProps extends RemainingCastsProps {
    onPick: (rank: number) => void;
}

const FIXED_CANTRIP = "A cantrip is always cast at half the caster's level rounded up, so there is nothing to pick.";
const FIXED_TOP_RANK = "This spell is written at the highest rank there is.";
const remainingStyle: CSSProperties = { width: "auto", padding: "6px 10px" };

function RemainingCasts({ spell, castRank, resources }: RemainingCastsProps) {
    const cost = castCost(spell, castRank);
    const left = remainingFor(resources, cost);
    if (left === null) return null;
    return (
        <FixedValue
            hint={left > 0 ? "Spent when the cast resolves." : "Nothing left to spend, so this cast is blocked."}
            style={{ ...remainingStyle, color: left > 0 ? "#9ad" : "var(--app-danger)" }}
        >
            {left} {costLabel(cost)}{left === 1 ? "" : "s"} left
        </FixedValue>
    );
}

function CastRankPicker({ spell, castRank, resources, onPick }: CastRankPickerProps) {
    const options = rankOptions(spell);
    return (
        <div className="d-flex align-items-center gap-2 mb-3">
            {options.length > 1 ? (
                <Dropdown className="flex-grow-1" onSelect={val => onPick(Number(val))}>
                    <Dropdown.Toggle variant="outline-primary" className="w-100" bsPrefix="btn">
                        Cast at: {rankLabel(castRank)}
                    </Dropdown.Toggle>
                    <Dropdown.Menu>
                        {options.map(r => (
                            <Dropdown.Item key={r} eventKey={String(r)}>
                                {rankLabel(r)}{r === spell.rank ? " (as written)" : ""}
                            </Dropdown.Item>
                        ))}
                    </Dropdown.Menu>
                </Dropdown>
            ) : (
                <FixedValue hint={isCantrip(spell.rank ?? null) ? FIXED_CANTRIP : FIXED_TOP_RANK}>
                    Cast at: {rankLabel(castRank)}
                </FixedValue>
            )}
            <RemainingCasts spell={spell} castRank={castRank} resources={resources} />
        </div>
    );
}

export default CastRankPicker;
