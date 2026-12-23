import { useState } from "react";
import { comparisonWarnings } from "./battleComparison";
import { summarizeRecap } from "./recapMetrics";
import { getSavedBattle } from "./savedBattlesApi";
import { migrateSnapshot } from "./snapshotMigration";

const toColumn = ({ battle, result }) => ({
    id: battle._id,
    name: battle.name,
    summary: summarizeRecap(result.data?.recap, result.data?.battle?.parties),
    migrationNotes: result.notes,
    notes: battle.notes ?? "",
    tags: battle.tags ?? [],
    settings: result.data?.battle?.settings ?? {},
    parties: result.data?.battle?.parties ?? null,
});

const differ = (battles, read) => new Set(battles.map(read)).size > 1;

//The baseline is kept apart from the fetched battles so choosing another one costs no request
export function useBattleComparison({ setError }) {
    const [battles, setBattles] = useState(null);
    const [baselineId, setBaselineId] = useState("");
    const [comparing, setComparing] = useState(false);

    const compare = async (ids) => {
        setError("");
        if (ids.length < 2) { setError("Pick at least two battles to compare."); return; }
        setComparing(true);
        try {
            const fetched = await Promise.all(ids.map(id => getSavedBattle(id)));
            //Refuse the whole set rather than tabulating one battle a migration could not vouch for
            const migrated = fetched.map(battle => ({ battle, result: migrateSnapshot(battle.data) }));
            const refused = migrated.find(m => !m.result.ok);
            if (refused) {
                setBattles(null);
                setError(`Can't compare "${refused.battle.name}": ${refused.result.reason}`);
                return;
            }
            const columns = migrated.map(toColumn);
            setBattles(columns);
            setBaselineId(columns[0].id);
        } catch (err) {
            setError(err.message);
        } finally {
            setComparing(false);
        }
    };

    const warnings = battles ? comparisonWarnings(battles, baselineId) : null;
    return {
        battles, baselineId, setBaselineId, comparing, compare, warnings,
        clear: () => setBattles(null),
        //Baseline first, so the control is where the eye starts and the deltas read left to right
        columns: warnings ? [warnings.baseline, ...warnings.others] : [],
        lengthsDiffer: !!battles && (differ(battles, b => b.summary.rounds) || differ(battles, b => b.summary.actions)),
    };
}
