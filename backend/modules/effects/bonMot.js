export default {
    name: "bon-mot",
    //value is the size of the penalty: 2 on a success, 3 on a critical success
    maxLevel: 3,
    category: "effect",
    //PF2e runs it to the end of the encounter or until the target Retorts; neither has a clock here
    defaultDuration: { type: "manual" },
    statModifier: { bonusType: "status", affectedStats: ["perception", "will"], operation: "subtract" },
    description: `A quip has gotten under your skin. You take a status penalty of this size to Perception checks and Will saves. It lasts until the end of the encounter, or until you Retort.`,
};
