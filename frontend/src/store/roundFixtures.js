import { useBattleStore } from "./battleStore";

export const character = (overrides = {}) => ({
    id: "c1",
    sourceID: "src-1",
    name: "Goblin",
    side: "foe",
    level: 3,
    effects: [],
    offGuardSources: [],
    mapAttacks: 0,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    resistances: [],
    weaknesses: [],
    immunities: [],
    ...overrides,
});

export const settings = (overrides = {}) => ({
    diceMode: "avg",
    autoActions: true,
    autoMAP: true,
    autoDecrementConditions: true,
    ignoreHP: false,
    ...overrides,
});

export const endRoundWith = (char, settingOverrides = {}) => {
    useBattleStore.setState({
        parties: { heroes: [], foes: [char] },
        settings: settings(settingOverrides),
        round: 1,
        target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
        log: {},
        persistCheckResults: [],
    });
    useBattleStore.getState().endRound();
    const state = useBattleStore.getState();
    return { char: state.parties.foes[0], state };
};

export const effectNames = char => char.effects.map(e => e.slug);

export const fixRoll = face => { Math.random = () => (face - 1) / 20 + 0.001; };
