import { GAMES } from "../../data/games";
import { useGameStore } from "../../store/gameStore";
import OptionResult from "./OptionResult";
import {
    attackerLines, flipLine, headline, healthLine, joinNames, optionNames, unattackedLines, type Comparison, type Named,
} from "./worthWords";
import type { UsualPicks } from "../../store/worthStore";

interface VerdictProps {
    comparison: Comparison;
    notes: string[];
    heroName: string;
    heroes: Named[];
    foes: Named[];
    usualById: UsualPicks;
    order: string[];
}

const useNames = ({ options, choices }: Comparison) => optionNames(options, choices, GAMES[useGameStore(state => state.game)].spellLevel);

const weakenedBy = ({ options, choices }: Comparison, foes: Named[]) => {
    const onlyWeakens = options.map(o => o.degrees.length > 0 && o.direct === 0);
    const ids = new Set(choices.filter((_, i) => onlyWeakens[i]).flatMap(choice => choice.targetIds));
    return foes.filter(f => ids.has(f.id));
};

function assumptions({ comparison, notes, heroName, heroes, foes, usualById, order }: VerdictProps) {
    const held = [...new Set(comparison.options.flatMap(o => o.heldThroughout))];
    return [
        `Counts three turns for everyone, starting with ${heroName}'s turn now. Nobody drops out of the fight.`,
        ...notes,
        ...attackerLines(weakenedBy(comparison, foes), heroes, usualById, order),
        held.length > 0 && `Has no end set, so it counts for all three turns: ${joinNames(held)}.`,
    ].filter(line => line !== false);
}

export function Answer({ comparison, heroes }: Pick<VerdictProps, "comparison" | "heroes">) {
    const names = useNames(comparison);
    const flip = flipLine(comparison, names, heroes);
    return (
        <div role="status" className="mb-3">
            <p className="fs-3 text-white mb-1">{headline(comparison, names)}</p>
            {flip && <p className="fs-5 mb-0">{flip}</p>}
        </div>
    );
}

export function Breakdown(props: VerdictProps) {
    const { comparison, heroes, foes, usualById } = props;
    const names = useNames(comparison);
    const scale = Math.max(...comparison.options.map(o => o.total), 1);
    const reasons = [
        ...unattackedLines(weakenedBy(comparison, foes), heroes, usualById),
        healthLine(comparison, names),
    ].filter(line => line !== null);

    return (
        <>
            <div className="row g-3 mb-3">
                {comparison.options.map((result, i) => (
                    <div key={names[i]} className="col-12 col-lg-6">
                        <OptionResult name={names[i] ?? result.name} result={result} scale={scale} wins={comparison.winner === i} />
                    </div>
                ))}
            </div>
            {reasons.map(line => <p key={line}>{line}</p>)}
            <details className="border border-secondary rounded p-3 mb-3">
                <summary className="fw-semibold">What this counts</summary>
                <ul className="ps-3 mt-2 mb-0">{assumptions(props).map(line => <li key={line}>{line}</li>)}</ul>
            </details>
        </>
    );
}
