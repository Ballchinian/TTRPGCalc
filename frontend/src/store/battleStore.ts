import { create } from "zustand";
import { persist } from "zustand/middleware";
import { initialState } from "./battle/initialState";
import { createInitiativeSlice } from "./battle/initiativeSlice";
import { createNoticeSlice } from "./battle/noticeSlice";
import { createPartySlice } from "./battle/partySlice";
import { persistence } from "./battle/persistence";
import { createSessionSlice } from "./battle/sessionSlice";
import { createSpendingSlice } from "./battle/spendingSlice";
import { createTargetingSlice } from "./battle/targetingSlice";
import { createTurnSlice } from "./battle/turnSlice";
import type { BattleStore } from "./battle/battleState";

export const useBattleStore = create<BattleStore>()(persist(
    (set, get) => ({
        ...initialState,
        ...createPartySlice(set, get),
        ...createTurnSlice(set, get),
        ...createSpendingSlice(get),
        ...createInitiativeSlice(set, get),
        ...createTargetingSlice(set),
        ...createNoticeSlice(set, get),
        ...createSessionSlice(set, get),
    }),
    persistence,
));
