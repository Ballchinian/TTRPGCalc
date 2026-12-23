//PF2e initiative tie-break: a foe tied with a PC acts first, so foes sort ahead of heroes
const sideOrder = (entry) => (entry.side === "foe" ? 0 : 1);

export const createInitiativeSlice = (set, get) => ({
    /*
        Builds the turn order from the current parties. mode "avg" sorts by raw Perception;
        "luck" rolls d20+Perception for each. ("choose" is driven by the tracker UI via
        setInitiativeOrder.) PF2e breaks a tie by side: a foe tied with a PC goes first, and
        tied creatures on the same side choose their order among themselves, which the sort
        leaves to the party list's own order rather than inventing one.
    */
    rollInitiative: (mode) => set(state => {
        const everyone = [...state.parties.heroes, ...state.parties.foes];
        if (everyone.length === 0) return {};
        const entries = everyone.map(c => {
            const perception = c.stats?.perception ?? 0;
            const roll = mode === "luck" ? Math.floor(Math.random() * 20) + 1 : null;
            const total = mode === "luck" ? roll + perception : perception;
            return { side: c.side, id: c.id, sourceID: c.sourceID, name: c.name, perception, roll, total };
        });
        //Stable sort: same total and same side keeps the party order, for the players to rearrange
        entries.sort((a, b) => (b.total - a.total) || sideOrder(a) - sideOrder(b));
        const first = entries[0];
        return {
            initiative: { order: entries, turnIndex: 0 },
            target: { ...state.target, activeActor: first ? { side: first.side, id: first.id, sourceID: first.sourceID } : state.target.activeActor },
        };
    }),

    //Replace the order outright (used by Choose mode and after a manual edit)
    setInitiativeOrder: (order) => set(state => ({
        initiative: { order, turnIndex: 0 },
        target: { ...state.target, activeActor: order[0] ? { side: order[0].side, id: order[0].id, sourceID: order[0].sourceID } : state.target.activeActor },
    })),

    //Drag-to-reorder: move an entry, keeping the same creature highlighted as the current turn
    reorderInitiative: (from, to) => set(state => {
        const order = [...state.initiative.order];
        if (from < 0 || to < 0 || from >= order.length || to >= order.length) return {};
        const currentId = order[state.initiative.turnIndex]?.id;
        const [moved] = order.splice(from, 1);
        order.splice(to, 0, moved);
        const turnIndex = Math.max(0, order.findIndex(e => e.id === currentId));
        return { initiative: { order, turnIndex } };
    }),

    clearInitiative: () => set({ initiative: { order: [], turnIndex: 0 } }),

    //Jump to a specific combatant's turn (click an entry in the tracker)
    setCurrentTurn: (index) => set(state => {
        const cur = state.initiative.order[index];
        if (!cur) return {};
        return {
            initiative: { ...state.initiative, turnIndex: index },
            target: { ...state.target, activeActor: { side: cur.side, id: cur.id, sourceID: cur.sourceID } },
        };
    }),

    /*
        Advance to the next combatant. The one being left ends its turn first (persistent
        damage, its flat check, the per-turn step-downs), then wrapping past the last ends
        the round. Sets the new combatant as the active actor.
    */
    nextTurn: () => {
        const { initiative } = get();
        const { order, turnIndex } = initiative;
        if (order.length === 0) return;
        const isWrap = turnIndex + 1 >= order.length;
        if (order[turnIndex]) get().endTurn(order[turnIndex].id);
        /*
            Both the turn end and the round end write the recovery checks they rolled, and on
            a wrap they happen a line apart, so the round's are added to the turn's instead of
            replacing them.
        */
        const fromTurn = isWrap ? get().persistCheckResults : [];
        if (isWrap) get().endRound();
        set(state => {
            const nextIndex = isWrap ? 0 : turnIndex + 1;
            const cur = state.initiative.order[nextIndex];
            return {
                initiative: { ...state.initiative, turnIndex: nextIndex },
                target: { ...state.target, activeActor: cur ? { side: cur.side, id: cur.id, sourceID: cur.sourceID } : state.target.activeActor },
                ...(fromTurn.length > 0 && { persistCheckResults: [...fromTurn, ...state.persistCheckResults] }),
            };
        });
    },
});
