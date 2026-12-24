import { Button, Form } from "react-bootstrap";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { useWorthStore } from "../../store/worthStore";
import { loadExampleBattle } from "../Example/loadExampleBattle";
import HouseRules from "./HouseRules";
import TheFight from "./TheFight";
import { useComparison, type Party, type Sides } from "./useComparison";
import UsualTurns from "./UsualTurns";
import WorthComparison from "./WorthComparison";
import { actionsFor, detailsFor, newOption } from "./worthRequest";
import type { Combatant } from "../../../../backend/types/combatant.ts";

const TIMES = [1, 2, 3];
const NOT_ROLLED = "Initiative isn't rolled, so heroes act before enemies.";

const hasMembers = (party: Combatant[]): party is Party => party.length > 0;

function OffGuardSwitch() {
    const { foesOffGuard, setFoesOffGuard } = useWorthStore();
    return (
        <Form.Check
            type="switch" id="worth-off-guard" label="Enemies are off-guard, which makes them easier to hit" className="mb-2"
            checked={foesOffGuard} onChange={e => setFoesOffGuard(e.target.checked)}
        />
    );
}

function Fight({ heroes, foes }: Sides) {
    const { setHero, setOption, setUsual } = useWorthStore();
    const { game, hero, actions, options, order, isRolled, usualById, comparison } = useComparison({ heroes, foes });
    return (
        <WorthComparison
            comparison={comparison} heroes={heroes} foes={foes} hero={hero} onHero={setHero} situation={<OffGuardSwitch />}
            options={options} actions={actions} detailsOf={option => detailsFor(option, game, [...foes, ...heroes])}
            onPick={(i, action) => setOption(i, action && newOption(action, game, foes, hero.level))} onChange={setOption}
            usualById={usualById} order={order} notes={isRolled ? [] : [NOT_ROLLED]}
        >
            <TheFight />
            <UsualTurns heroes={heroes} foes={foes} usualById={usualById} actionsOf={c => actionsFor(c, game)} timesFor={() => TIMES} onChange={setUsual} />
            <HouseRules />
        </WorthComparison>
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

function PathfinderWorth() {
    const heroes = useBattleStore(state => state.parties.heroes);
    const foes = useBattleStore(state => state.parties.foes);
    const loading = useGameDataStore(state => state.loading);

    if (loading) return <p>Loading your characters...</p>;
    return hasMembers(heroes) && hasMembers(foes) ? <Fight heroes={heroes} foes={foes} /> : <NoFight />;
}

export default PathfinderWorth;
