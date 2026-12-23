import { create } from "zustand";
import { persist } from "zustand/middleware";
import { initialState } from "./battle/initialState";
import { createInitiativeSlice } from "./battle/initiativeSlice";
import { createNoticeSlice } from "./battle/noticeSlice";
import { createPartySlice } from "./battle/partySlice";
import { persistence } from "./battle/persistence";
import { createSessionSlice } from "./battle/sessionSlice";
import { createTargetingSlice } from "./battle/targetingSlice";
import { createTurnSlice } from "./battle/turnSlice";

export const useBattleStore = create(persist(
    (set, get) => ({
        ...initialState,
        ...createPartySlice(set, get),
        ...createTurnSlice(set, get),
        ...createInitiativeSlice(set, get),
        ...createTargetingSlice(set, get),
        ...createNoticeSlice(set),
        ...createSessionSlice(set, get),
    }),
    persistence,
));
