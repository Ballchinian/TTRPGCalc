import { useDndStore, type HeroKey } from "../../../store/dndStore";
import HouseRules from "../HouseRules";
import UsualTurns from "../UsualTurns";
import WorthComparison from "../WorthComparison";
import DndFight from "./DndFight";
import { detailsFor, newOption, timesFor, usualActionsFor } from "./dndRequest";
import { useDndComparison } from "./useDndComparison";

const NOTES = [
    "Heroes act before enemies.",
    "Nobody loses concentration on a spell.",
    "Close-range attackers stand next to their target, and everyone else stands well back.",
    "The wizard is an evoker, so a cantrip that misses still deals half damage. The fighter is a champion, so a 19 is also a critical hit.",
    "Reactions, such as a knight's Parry, and features with limited uses, such as Action Surge, are left out.",
];

function DndWorth() {
    const { setHero, setOption, setUsual } = useDndStore();
    const { sides, hero, actions, options, usualById, order, comparison } = useDndComparison();
    const { heroes, foes } = sides;
    return (
        <>
            <p className="inset-panel p-2">
                D&D uses the 2024 rules with ready-made fighters. Your own characters and playing a battle out aren't available in D&D yet.
            </p>
            <WorthComparison
                comparison={comparison} heroes={heroes} foes={foes} hero={hero} onHero={id => setHero(id as HeroKey)}
                options={options} actions={actions} detailsOf={option => detailsFor(option, hero, sides)}
                onPick={(i, action) => setOption(i, action && newOption(action, sides))} onChange={setOption}
                usualById={usualById} order={order} notes={NOTES}
            >
                <DndFight heroes={heroes} foes={foes} />
                <UsualTurns heroes={heroes} foes={foes} usualById={usualById} actionsOf={usualActionsFor} timesFor={timesFor} onChange={setUsual} />
                <HouseRules />
            </WorthComparison>
        </>
    );
}

export default DndWorth;
