import { Button, Form } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { useWorthStore } from "../../store/worthStore";
import SelectField from "../utility/SelectField";
import OptionPicker from "./OptionPicker";
import { useComparison, type Party, type Sides } from "./useComparison";
import UsualTurns from "./UsualTurns";
import Verdict from "./Verdict";
import { actionsFor } from "./worthRequest";
import type { Combatant } from "../../../../backend/types/combatant.ts";

const SIMULATOR_PATH = "/battle-calculator/battle-simulator";

const hasMembers = (party: Combatant[]): party is Party => party.length > 0;

function TurnFields({ heroes, hero }: { heroes: Combatant[]; hero: Combatant }) {
    const { foesOffGuard, setHero, setFoesOffGuard } = useWorthStore();
    return (
        <div className="d-flex flex-wrap gap-4 align-items-end mb-3">
            <SelectField
                arrow label="Whose turn is it?" className="" options={heroes.map(h => ({ value: h.id, label: h.name }))}
                value={hero.id} onChange={e => setHero(e.target.value)}
            />
            <Form.Check
                type="switch" id="worth-off-guard" label="Enemies are off-guard" className="mb-2"
                checked={foesOffGuard} onChange={e => setFoesOffGuard(e.target.checked)}
            />
        </div>
    );
}

function Comparison({ heroes, foes }: Sides) {
    const { options, setOption, setUsual } = useWorthStore();
    const { game, hero, order, isRolled, usualById, comparison } = useComparison({ heroes, foes });

    return (
        <>
            <TurnFields heroes={heroes} hero={hero} />
            <div className="row g-3 mb-3">
                {["This action", "Or this one"].map((label, i) => (
                    <div key={label} className="col-12 col-md-6">
                        <OptionPicker
                            label={label} name={`worth-${i}`} option={options[i] ?? null} actions={actionsFor(hero, game)} game={game}
                            heroes={heroes} foes={foes} level={hero.level} onChange={option => setOption(i, option)}
                        />
                    </div>
                ))}
            </div>
            {comparison
                ? <Verdict comparison={comparison} heroes={heroes} foes={foes} usualById={usualById} order={order} isRolled={isRolled} heroName={hero.name} />
                : <p role="status" className="fs-5">Choose two actions and who they hit to see which deals more damage on average.</p>}
            <UsualTurns heroes={heroes} foes={foes} usualById={usualById} actionsOf={c => actionsFor(c, game)} onChange={setUsual} />
        </>
    );
}

function WorthItPage() {
    const navigate = useNavigate();
    const heroes = useBattleStore(state => state.parties.heroes);
    const foes = useBattleStore(state => state.parties.foes);
    const loading = useGameDataStore(state => state.loading);
    const fetchError = useGameDataStore(state => state.fetchError);

    return (
        <div className="w-100">
            <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
                <h1 className="fs-3 mb-0 me-auto">Is it worth it?</h1>
                <Button variant="secondary" onClick={() => navigate(SIMULATOR_PATH)}>↪ Back to simulator</Button>
            </div>
            {fetchError && <p role="alert">{fetchError}</p>}
            {loading && <p>Loading game data...</p>}
            {!loading && !fetchError && (hasMembers(heroes) && hasMembers(foes)
                ? <Comparison heroes={heroes} foes={foes} />
                : <p>Add at least one hero and one enemy in the simulator first.</p>)}
        </div>
    );
}

export default WorthItPage;
