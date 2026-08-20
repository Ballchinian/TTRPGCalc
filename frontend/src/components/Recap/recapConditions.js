/*
    One condition application, followed from where it came from to everything it changed afterwards.
    This is "what did that Fear three rounds ago actually do", stated literally: the recap already
    keys damage attribution on the condition instance, so the whole history of one is recoverable.

    What is NOT recoverable is when it wore off. Nothing records a condition being removed, only the
    rolls it moved, so the trace says which rounds it changed a result in and never claims a
    duration it cannot see.
*/

export const instanceKeyOf = (impact) => impact.instanceId ?? `unattributed:${impact.conditionName}`;

//Every condition application in the recap, most valuable first, for a list to pick from
export function conditionInstanceList(recapHistory = {}) {
    const byKey = new Map();

    const note = (key, from) => {
        if (!byKey.has(key)) {
            byKey.set(key, {
                key,
                conditionName: from.conditionName ?? "condition",
                appliedBy: from.appliedBy ?? null,
                appliedRound: from.appliedRound ?? null,
                appliedByAction: from.appliedByAction ?? null,
                origin: from.origin ?? null,
                onName: from.onName ?? from.targetName ?? null,
                level: from.level ?? null,
                worth: 0,
                prevented: 0,
            });
        }
        return byKey.get(key);
    };

    Object.keys(recapHistory).map(Number).sort((a, b) => a - b).forEach(round => {
        (recapHistory[round] ?? []).forEach(entry => {
            (entry.conditionsApplied ?? []).forEach(applied => {
                if (applied.instanceId) note(applied.instanceId, applied);
            });
            (entry.targets ?? []).forEach(t => {
                (t.perConditionImpacts ?? []).forEach(imp => {
                    const record = note(instanceKeyOf(imp), imp);
                    if (imp.damageGain > 0) record.worth += imp.damageGain;
                    if (imp.damageGain < 0) record.prevented += -imp.damageGain;
                });
            });
        });
    });

    return [...byKey.values()].sort((a, b) => (b.worth + b.prevented) - (a.worth + a.prevented));
}

export function traceCondition(recapHistory = {}, instanceKey = null) {
    if (!instanceKey) return null;

    let origin = null;
    let level = null;
    const events = [];

    Object.keys(recapHistory).map(Number).sort((a, b) => a - b).forEach(round => {
        (recapHistory[round] ?? []).forEach(entry => {
            (entry.conditionsApplied ?? []).forEach(applied => {
                if (applied.instanceId !== instanceKey) return;
                level = applied.level ?? level;
                origin = origin ?? {
                    conditionName: applied.conditionName,
                    appliedBy: applied.appliedBy ?? null,
                    appliedRound: applied.appliedRound ?? round,
                    appliedByAction: applied.appliedByAction ?? entry.actionName ?? null,
                    neutralOrigin: applied.origin ?? null,
                    onName: applied.targetName ?? null,
                };
            });

            (entry.targets ?? []).forEach(t => {
                (t.perConditionImpacts ?? []).forEach(imp => {
                    if (instanceKeyOf(imp) !== instanceKey) return;
                    events.push({
                        round,
                        actorName: entry.actorName ?? "someone",
                        actionName: entry.actionName ?? "an action",
                        targetName: t.name,
                        carriedBy: imp.onName ?? null,
                        damageGain: imp.damageGain ?? 0,
                    });
                    origin = origin ?? {
                        conditionName: imp.conditionName,
                        appliedBy: imp.appliedBy ?? null,
                        appliedRound: imp.appliedRound ?? null,
                        appliedByAction: imp.appliedByAction ?? null,
                        neutralOrigin: imp.origin ?? null,
                        onName: imp.onName ?? null,
                    };
                });
            });
        });
    });

    if (!origin) return null;

    let running = 0;
    const timeline = events.map(e => {
        running += e.damageGain;
        return { ...e, runningTotal: running };
    });

    const roundsChanged = [...new Set(events.map(e => e.round))].sort((a, b) => a - b);

    return {
        key: instanceKey,
        ...origin,
        level,
        timeline,
        roundsChanged,
        lastActiveRound: roundsChanged[roundsChanged.length - 1] ?? origin.appliedRound ?? null,
        worth: events.reduce((sum, e) => sum + Math.max(0, e.damageGain), 0),
        prevented: events.reduce((sum, e) => sum + Math.max(0, -e.damageGain), 0),
        net: running,
        //True when the applier was never recorded, so this key pools every application of the name
        pooled: instanceKey.startsWith("unattributed:"),
    };
}
