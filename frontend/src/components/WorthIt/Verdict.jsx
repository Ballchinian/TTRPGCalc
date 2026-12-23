import OptionResult from "./OptionResult";
import { attackerLines, catchUpLine, headline, healthLine, joinNames, optionNames } from "./worthWords";

//The enemies whose conditions decide what an option sets up
const weakenedBy = (comparison, choices, foes) => {
    const ids = new Set(choices.filter((_, i) => comparison.options[i].degrees.length > 0 && comparison.options[i].direct === 0)
        .flatMap(choice => choice.targetIds));
    return foes.filter(f => ids.has(f.id));
};

function assumptions({ comparison, isRolled, heroName }) {
    const held = [...new Set(comparison.options.flatMap(o => o.heldThroughout))];
    return [
        `Counts three turns for everyone, starting with ${heroName}'s turn now. Nobody drops out of the fight.`,
        !isRolled && "Initiative isn't rolled, so heroes act before enemies.",
        held.length > 0 && `Has no end set, so it counts for all three turns: ${joinNames(held)}.`,
    ].filter(Boolean);
}

function Verdict({ comparison, choices, heroes, foes, usualById, order, isRolled, heroName }) {
    const names = optionNames(comparison.options, choices);
    const scale = Math.max(...comparison.options.map(o => o.total), 1);
    const reasons = [
        catchUpLine(comparison, names),
        ...attackerLines(weakenedBy(comparison, choices, foes), heroes, usualById, order),
        healthLine(comparison, names),
    ].filter(Boolean);

    return (
        <>
            <div role="status" className="mb-3">
                <p className="fs-3 text-white mb-1">{headline(comparison, names)}</p>
                {reasons.map(line => <p key={line} className="mb-1">{line}</p>)}
            </div>
            <div className="row g-3 mb-3">
                {comparison.options.map((result, i) => (
                    <div key={names[i]} className="col-12 col-lg-6">
                        <OptionResult name={names[i]} result={result} scale={scale} wins={comparison.winner === i} />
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
