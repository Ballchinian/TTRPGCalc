export const character = (effects = []) => ({
    id: "c1",
    name: "Test",
    effects,
    stats: {
        attributes: { ac: 20, dc: 25, hp: 50, str: 4, strHit: 12, dexHit: 10, speed: 25, resilient: 0 },
        saves: { fortitude: 10, reflex: 8, will: 12 },
        perception: 6,
        skills: { athletics: 9, acrobatics: 7, stealth: 5, thievery: 3, arcana: 4 },
        currentHealth: 50,
        maxHealth: 50,
    },
});

export const cond = (slug, value, duration = { type: "manual" }) => ({ slug, value, duration });
