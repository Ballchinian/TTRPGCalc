import { Button, Form } from "react-bootstrap";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { useWorthStore } from "../../store/worthStore";
import { loadExampleBattle } from "../Example/loadExampleBattle";
import SelectField from "../utility/SelectField";
import OptionPicker from "./OptionPicker";
import TheFight from "./TheFight";
import { useComparison, type Party, type Sides } from "./useComparison";
import UsualTurns from "./UsualTurns";
import { Answer, Breakdown } from "./Verdict";
import { actionsFor } from "./worthRequest";
import type { Combatant } from "../../../../backend/types/combatant.ts";

const hasMembers = (party: Combatant[]): party is Party => party.length > 0;

function TurnFields({ heroes, hero }: { heroes: Combatant[]; hero: Combatant }) {
    const { foesOffGuard, setHero, setFoesOffGuard } = useWorthStore();
    return (
        <div className="d-flex flex-wrap gap-4 align-items-end mb-3">
            <SelectField
                arrow label="Who is acting?" className="" options={heroes.map(h => ({ value: h.id, label: h.name }))}
                value={hero.id} onChange={e => setHero(e.target.value)}
            />
            <Form.Check
                type="switch" id="worth-off-guard" label="Enemies are off-guard, which makes them easier to hit" className="mb-2"
                checked={foesOffGuard} onChange={e => setFoesOffGuard(e.target.checked)}
            />
        </div>
    );
}

function Comparison({ heroes, foes }: Sides) {
    const { setOption, setUsual } = useWorthStore();
    const { game, hero, actions, options, order, isRolled, usualById, comparison } = useComparison({ heroes, foes });

    return (
        <>
            {comparison ? <Answer comparison={comparison} heroes={heroes} /> : <p role="status" className="fs-5">Choose two actions and who they hit.</p>}
            <TurnFields heroes={heroes} hero={hero} />
            <div className="row g-3 mb-3">
                {["This action", "Or this one"].map((label, i) => (
                    <div key={label} className="col-12 col-md-6">
                        <OptionPicker
                            label={label} name={`worth-${i}`} option={options[i] ?? null} actions={actions} game={game}
                            heroes={heroes} foes={foes} level={hero.level} onChange={option => setOption(i, option)}
                        />
                    </div>
                ))}
            </div>
            {comparison && (
                <Breakdown
                    comparison={comparison} heroes={heroes} foes={foes} usualById={usualById}
                    order={order} isRolled={isRolled} heroName={hero.name}
                />
            )}
            <TheFight />
            <UsualTurns heroes={heroes} foes={foes} usualById={usualById} actionsOf={c => actionsFor(c, game)} onChange={setUsual} />
        </>
    );
}

const NoFight = () => (
    <>
        <div className="inset-panel p-3 mb-3">
            <p>A comparison needs at least one hero and one enemy.</p>
            <Button variant="success" onClick={loadExampleBattle}>Use the example fight</Button>
        </div>
        <TheFight />
    </>
);

function WorthItPage() {
    const heroes = useBattleStore(state => state.parties.heroes);
    const foes = useBattleStore(state => state.parties.foes);
    const loading = useGameDataStore(state => state.loading);

    return (
        <div className="mx-auto" style={{ maxWidth: "1100px" }}>
            <h1 className="fs-2 text-white mb-1">Which action is worth it?</h1>
            <p className="mb-4">Pick two Pathfinder 2e actions to see which one deals more damage on average, over three turns.</p>
            {loading && <p>Loading your characters...</p>}
            {!loading && (hasMembers(heroes) && hasMembers(foes) ? <Comparison heroes={heroes} foes={foes} /> : <NoFight />)}
        </div>
    );
}

export default WorthItPage;
