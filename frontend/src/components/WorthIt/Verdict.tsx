import OptionResult from "./OptionResult";
import { attackerLines, catchUpLine, headline, healthLine, joinNames, optionNames, type Comparison } from "./worthWords";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { UsualPicks } from "../../store/worthStore";

interface AssumptionsProps {
    comparison: Comparison;
    isRolled: boolean;
    heroName: string;
}

interface VerdictProps extends AssumptionsProps {
    heroes: Combatant[];
    foes: Combatant[];
    usualById: UsualPicks;
    order: string[];
}

const weakenedBy = ({ options, choices }: Comparison, foes: Combatant[]) => {
    const onlyWeakens = options.map(o => o.degrees.length > 0 && o.direct === 0);
    const ids = new Set(choices.filter((_, i) => onlyWeakens[i]).flatMap(choice => choice.targetIds));
    return foes.filter(f => ids.has(f.id));
};

function assumptions({ comparison, isRolled, heroName }: AssumptionsProps) {
    const held = [...new Set(comparison.options.flatMap(o => o.heldThroughout))];
    return [
        `Counts three turns for everyone, starting with ${heroName}'s turn now. Nobody drops out of the fight.`,
        !isRolled && "Initiative isn't rolled, so heroes act before enemies.",
        held.length > 0 && `Has no end set, so it counts for all three turns: ${joinNames(held)}.`,
    ].filter(line => line !== false);
}

function Verdict({ comparison, heroes, foes, usualById, order, isRolled, heroName }: VerdictProps) {
    const names = optionNames(comparison.options, comparison.choices);
    const scale = Math.max(...comparison.options.map(o => o.total), 1);
    const reasons = [
        catchUpLine(comparison, names),
        ...attackerLines(weakenedBy(comparison, foes), heroes, usualById, order),
        healthLine(comparison, names),
    ].filter(line => line !== null);

    return (
        <>
            <div role="status" className="mb-3">
                <p className="fs-3 text-white mb-1">{headline(comparison, names)}</p>
                {reasons.map(line => <p key={line} className="mb-1">{line}</p>)}
            </div>
            <div className="row g-3 mb-3">
                {comparison.options.map((result, i) => (
                    <div key={names[i]} className="col-12 col-lg-6">
                        <OptionResult name={names[i] ?? result.name} result={result} scale={scale} wins={comparison.winner === i} />
                    </div>
                ))}
            </div>
            <ul className="small ps-3 mb-3">
                {assumptions({ comparison, isRolled, heroName }).map(line => <li key={line}>{line}</li>)}
            </ul>
        </>
    );
}

export default Verdict;
