import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "prone",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    offGuard: true,
    //The AC penalty comes from off-guard, and listing it here would count it twice
    statModifier: { bonusType: "circumstance", affectedStats: ["strHit", "dexHit"], operation: "subtract", fixedValue: 2 },
    description: `You're lying on the ground. You are off-guard and take a -2 circumstance penalty to attack rolls. The only move actions you can use while you're prone are Crawl and Stand. Standing up ends the prone condition. You can Take Cover while prone to hunker down and gain greater cover against ranged attacks, even if you don't have an object to get behind, which grants you a +4 circumstance bonus to AC against ranged attacks (but you remain off-guard).`
} satisfies EffectModule;
