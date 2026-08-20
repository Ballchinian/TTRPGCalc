export default {
    name: "persistent",
    maxLevel: "infinite",
    persistent: true,
    defaultDuration: { type: "manual" },
    description: `You take [amount] [type] damage, then attempt a DC 15 flat check to end this condition. PF2e runs both at the end of your own turn; here they run at the end of the round instead, so a creature dropped before its turn comes round never takes the tick.`,
};
