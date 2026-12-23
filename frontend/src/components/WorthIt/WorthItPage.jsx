import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Form } from "react-bootstrap";
import { compareWorth } from "../../../../backend/modules/worth/worth.js";
import { makeCatalog } from "../../../../backend/modules/encounter/catalog.ts";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { useWorthStore } from "../../store/worthStore";
import { readBattleSession } from "../../utils/battleSession";
import OptionPicker from "./OptionPicker";
import UsualTurns from "./UsualTurns";
import Verdict from "./Verdict";
import { actionsFor, bonusesFrom, readyOption, turnOrder, usualFor } from "./worthRequest";

const SIMULATOR_PATH = "/battle-calculator/battle-simulator";

function useGame() {
    const allItems = useGameDataStore(state => state.allItems);
    const globalActions = useGameDataStore(state => state.globalActions);
    const featureActions = useGameDataStore(state => state.featureActions);
    return useMemo(
        () => ({ session: readBattleSession(), allItems, globalActions, featureActions }),
        [allItems, globalActions, featureActions],
    );
}

function Comparison({ heroes, foes }) {
    const game = useGame();
    const initiative = useBattleStore(state => state.initiative);
    const round = useBattleStore(state => state.round) ?? 1;
    const activeActor = useBattleStore(state => state.target.activeActor);
    const { heroId, options, usual: saved, foesOffGuard, setHero, setOption, setUsual, setFoesOffGuard } = useWorthStore();

    const hero = heroes.find(h => h.id === heroId) ?? heroes.find(h => h.id === activeActor?.id) ?? heroes[0];
    const { order, isRolled } = useMemo(() => turnOrder(heroes, foes, initiative), [heroes, foes, initiative]);
    const usualById = useMemo(() => Object.fromEntries([
        ...heroes.map(c => [c.id, usualFor(c, { ...game, saved, opponents: foes })]),
        ...foes.map(c => [c.id, usualFor(c, { ...game, saved, opponents: heroes })]),
    ]), [heroes, foes, saved, game]);

    const combatants = useMemo(() => [...heroes, ...foes], [heroes, foes]);
    const ready = useMemo(() => options.map(o => readyOption(o, combatants, game)), [options, combatants, game]);
    const comparison = useMemo(() => (ready.every(Boolean)
        ? compareWorth({
            combatants, order, round, heroId: hero.id, options: ready, usual: usualById, foesOffGuard,
            bonuses: bonusesFrom(game.session, combatants), catalog: makeCatalog(game.allItems),
        })
        : null), [ready, combatants, order, round, hero.id, usualById, foesOffGuard, game]);

    return (
        <>
            <div className="d-flex flex-wrap gap-4 align-items-end mb-3">
                <div>
                    <Form.Label htmlFor="worth-hero">Whose turn is it?</Form.Label>
                    <Form.Select id="worth-hero" value={hero.id} onChange={e => setHero(e.target.value)}>
                        {heroes.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
                    </Form.Select>
                </div>
                <Form.Check
                    type="switch" id="worth-off-guard" label="Enemies are off-guard" className="mb-2"
                    checked={foesOffGuard} onChange={e => setFoesOffGuard(e.target.checked)}
                />
            </div>
            <div className="row g-3 mb-3">
                {["This action", "Or this one"].map((label, i) => (
                    <div key={label} className="col-12 col-md-6">
                        <OptionPicker
                            label={label} name={`worth-${i}`} option={options[i]} actions={actionsFor(hero, game)} game={game}
                            heroes={heroes} foes={foes} level={hero.level} onChange={option => setOption(i, option)}
                        />
                    </div>
                ))}
            </div>
            {comparison?.options.every(Boolean)
                ? <Verdict comparison={comparison} choices={ready} heroes={heroes} foes={foes} usualById={usualById} order={order} isRolled={isRolled} heroName={hero.name} />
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
            {!loading && !fetchError && (heroes.length && foes.length
                ? <Comparison heroes={heroes} foes={foes} />
                : <p>Add at least one hero and one enemy in the simulator first.</p>)}
        </div>
    );
}

export default WorthItPage;
