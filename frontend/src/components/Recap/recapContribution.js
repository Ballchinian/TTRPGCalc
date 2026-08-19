/*
    The recap read actor-first instead of round-first. Grouped by round then by actor, one
    combatant's contribution across a fight has to be added up by eye, which is exactly the figure a
    caster wants: their own damage is usually small and the point of them is what everyone else got.

    Four figures per actor, none of which overlap:
      dealt          damage their own actions did
      enabledOthers  damage other combatants' actions gained from conditions this actor applied
      enabledSelf    the same, on this actor's own later actions
      prevented      damage taken off the board by conditions this actor applied, from the negative
                     half of the same per-condition impacts

    Resistance, immunity and temp HP are deliberately not counted as prevention here: they belong to
    the creature that has them, not to anyone's turn.
*/

const keyOf = (who) => who?.id ?? who?.name ?? null;

function blankActor(key, name, side) {
    return {
        key,
        name,
        side: side ?? null,
        actions: 0,
        dealt: 0,
        enabledOthers: 0,
        enabledSelf: 0,
        prevented: 0,
        conditions: [],
    };
}

//Conditions are collected per instance, so two castings of the same spell stay separate rows
function blankCondition(instanceKey, from) {
    return {
        key: instanceKey,
        conditionName: from.conditionName ?? "condition",
        appliedRound: from.appliedRound ?? null,
        appliedByAction: from.appliedByAction ?? null,
        onName: from.onName ?? from.targetName ?? null,
        level: from.level ?? null,
        worth: 0,
        prevented: 0,
    };
}

export function contributionByActor(recapHistory = {}) {
    const actors = new Map();
    //Gains from conditions whose applier was never recorded (applied by hand, or before provenance)
    const unattributed = { enabled: 0, prevented: 0 };

    const actorFor = (key, name, side) => {
        if (!actors.has(key)) actors.set(key, blankActor(key, name, side));
        const actor = actors.get(key);
        if (!actor.name && name) actor.name = name;
        if (!actor.side && side) actor.side = side;
        return actor;
    };

    const conditionFor = (actor, instanceKey, from) => {
        let cond = actor.conditions.find(c => c.key === instanceKey);
        if (!cond) {
            cond = blankCondition(instanceKey, from);
            actor.conditions.push(cond);
        }
        if (cond.onName === null && (from.onName ?? from.targetName)) cond.onName = from.onName ?? from.targetName;
        if (cond.appliedRound === null && from.appliedRound !== undefined) cond.appliedRound = from.appliedRound;
        if (cond.appliedByAction === null && from.appliedByAction) cond.appliedByAction = from.appliedByAction;
        if (cond.level === null && from.level !== undefined) cond.level = from.level;
        return cond;
    };

    Object.keys(recapHistory).map(Number).sort((a, b) => a - b).forEach(round => {
        (recapHistory[round] ?? []).forEach(entry => {
            const actingKey = keyOf({ id: entry.actorId, name: entry.actorName });
            if (actingKey !== null) {
                const acting = actorFor(actingKey, entry.actorName, entry.actorSide);
                acting.actions += 1;
                acting.dealt += entry.totalDamage ?? 0;
            }

            Object.entries(entry.conditionInstances ?? {}).forEach(([instanceKey, impact]) => {
                const gain = impact.damageGain ?? 0;
                const applierKey = keyOf(impact.appliedBy);

                if (applierKey === null) {
                    if (gain > 0) unattributed.enabled += gain;
                    else unattributed.prevented += -gain;
                    return;
                }

                const applier = actorFor(applierKey, impact.appliedBy?.name, impact.appliedBy?.side);
                const cond = conditionFor(applier, instanceKey, impact);
                if (gain > 0) {
                    cond.worth += gain;
                    if (applierKey === actingKey) applier.enabledSelf += gain;
                    else applier.enabledOthers += gain;
                } else if (gain < 0) {
                    cond.prevented += -gain;
                    applier.prevented += -gain;
                }
            });

            //A condition that never modified a roll still belongs on its caster's list, at nil worth
            (entry.conditionsApplied ?? []).forEach(applied => {
                const applierKey = keyOf(applied.appliedBy);
                if (applierKey === null || !applied.instanceId) return;
                const applier = actorFor(applierKey, applied.appliedBy?.name, applied.appliedBy?.side);
                conditionFor(applier, applied.instanceId, applied);
            });
        });
    });

    const list = [...actors.values()].map(a => ({
        ...a,
        total: a.dealt + a.enabledOthers,
        conditions: a.conditions.sort((x, y) => (y.worth + y.prevented) - (x.worth + x.prevented)),
    }));

    //Ordered by what they put on the board, which is the question the view is here to answer
    list.sort((a, b) => (b.total + b.prevented) - (a.total + a.prevented));

    return { actors: list, unattributed };
}
