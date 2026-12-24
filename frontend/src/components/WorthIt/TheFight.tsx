import { useBattleStore } from "../../store/battleStore";
import ResetBattleButton from "../BattleSimulator/componentsForSimulator/ResetBattleButton";
import AddFighter, { WhereFightersComeFrom } from "../Fighters/AddFighter";
import { SIDE_NAMES } from "../Fighters/sideNames";
import LoadoutButton from "../Loadout/LoadoutButton";
import { useArsenal } from "../Loadout/useArsenal";
import SmallButton from "../utility/SmallButton";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Side } from "../../../../backend/types/condition.ts";

interface FightersProps {
    side: Side;
    fighters: Combatant[];
}

function Fighter({ fighter }: { fighter: Combatant }) {
    const { side, id, name, level, stats } = fighter;
    const remove = useBattleStore(state => state.deleteCharacterFromList);
    const { arsenal: { selectedSpells, selectedWeapons } } = useArsenal(fighter.sourceID);
    return (
        <li className="d-flex flex-wrap align-items-center gap-2 py-2 border-top border-secondary">
            <div className="me-auto">
                <div className="text-white">{name}</div>
                <div className="small">Level {level}, AC {stats.attributes?.ac ?? 0}, {stats.currentHealth ?? 0} HP</div>
                <div className="small">{[...selectedSpells, ...selectedWeapons].join(", ") || "No weapons or spells yet"}</div>
            </div>
            <div className="d-flex gap-2">
                <LoadoutButton owner={fighter} />
                <SmallButton aria-label={`Remove ${name}`} onClick={() => remove(side, id)}>Remove</SmallButton>
            </div>
        </li>
    );
}

const Fighters = ({ side, fighters }: FightersProps) => (
    <div className="col-12 col-md-6">
        <h3 className="fs-6">{SIDE_NAMES[side].many}</h3>
        <ul className="list-unstyled mb-2">{fighters.map(f => <Fighter key={f.id} fighter={f} />)}</ul>
        <AddFighter side={side} />
    </div>
);

function TheFight() {
    const { heroes, foes } = useBattleStore(state => state.parties);
    return (
        <section className="border border-secondary rounded p-3 mb-3" aria-labelledby="the-fight">
            <div className="d-flex align-items-center justify-content-between mb-2">
                <h2 id="the-fight" className="fs-5 mb-0">Who is in the fight</h2>
                <ResetBattleButton />
            </div>
            <WhereFightersComeFrom />
            <div className="row g-3">
                <Fighters side="hero" fighters={heroes} />
                <Fighters side="foe" fighters={foes} />
            </div>
        </section>
    );
}

export default TheFight;
