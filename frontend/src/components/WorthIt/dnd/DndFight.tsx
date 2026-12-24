import { FOES } from "../../../../../backend/data/dnd/creatures.ts";
import { useDndStore, type FoeKey } from "../../../store/dndStore";
import SmallButton from "../../utility/SmallButton";
import { SIDE_NAMES } from "../../Fighters/sideNames";
import { actionsFor, type DndSides } from "./dndRequest";
import type { DndCreature } from "../../../../../backend/modules/worth/dnd/creature.ts";

const MOST_FOES = 6;
const FOE_KINDS = Object.keys(FOES) as FoeKey[];

function Fighter({ fighter, onRemove }: { fighter: DndCreature; onRemove?: () => void }) {
    const { name, level, ac, stats } = fighter;
    return (
        <li className="d-flex align-items-center gap-2 py-2 border-top border-secondary">
            <div className="me-auto">
                <div className="text-white">{name}</div>
                <div className="small">{level && `Level ${level}, `}AC {ac}, {stats.currentHealth} HP</div>
                <div className="small">{actionsFor(fighter).map(a => a.name).join(", ")}</div>
            </div>
            {onRemove && <SmallButton aria-label={`Remove ${name}`} onClick={onRemove}>Remove</SmallButton>}
        </li>
    );
}

function DndFight({ heroes, foes }: DndSides) {
    const { addFoe, removeFoe } = useDndStore();
    return (
        <section className="border border-secondary rounded p-3 mb-3" aria-labelledby="the-fight">
            <h2 id="the-fight" className="fs-5">Who is in the fight</h2>
            <div className="row g-3">
                <div className="col-12 col-md-6">
                    <h3 className="fs-6">{SIDE_NAMES.hero.many}</h3>
                    <ul className="list-unstyled mb-0">{heroes.map(h => <Fighter key={h.id} fighter={h} />)}</ul>
                </div>
                <div className="col-12 col-md-6">
                    <h3 className="fs-6">{SIDE_NAMES.foe.many}</h3>
                    <ul className="list-unstyled mb-2">{foes.map(f => <Fighter key={f.id} fighter={f} onRemove={() => removeFoe(f.id)} />)}</ul>
                    {foes.length < MOST_FOES && (
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            <span>Add:</span>
                            {FOE_KINDS.map(kind => <SmallButton key={kind} aria-label={`Add ${FOES[kind].name}`} onClick={() => addFoe(kind)}>{FOES[kind].name}</SmallButton>)}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}

export default DndFight;
