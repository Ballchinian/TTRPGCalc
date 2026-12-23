import { test, expect } from "vitest";
import {
    deriveStat, deriveStats, emptyProficiencies, rankFromBonus, rankFromIndex,
    trainedSkillAllowance, trainedSkillCount, NO_DEX_CAP,
    type Proficiencies, type StatBuild,
} from "./proficiency";

//A level 5 character with a spread of ranks, enough to exercise every shape of derived stat
const build = (): StatBuild => ({
    level: 5,
    abilities: { str: 4, dex: 2, con: 1, int: 3, wis: 0, cha: -1 },
    proficiencies: {
        ...emptyProficiencies(),
        attack: "expert", ac: "trained", dc: "master", perception: "expert",
        fortitude: "expert", reflex: "trained", will: "trained",
        athletics: "trained", arcana: "legendary",
    },
    dcAbility: "int",
    armour: { bonus: 2, dexCap: 1 },
});

test("trained or better adds level and the proficiency bonus, untrained adds neither", () => {
    const b = build();
    expect(deriveStat("strHit", b)).toBe(13);     //5 + 4 + str(+4)
    expect(deriveStat("athletics", b)).toBe(11);  //5 + 2 + str(+4)
    //Untrained is the ability alone: no level, which is the whole reason it hurts
    expect(deriveStat("stealth", b)).toBe(2);
    expect(deriveStat("medicine", b)).toBe(0);
});

test("the DC is a full DC built from the ability the sheet names", () => {
    //10 + 5 + master(6) + int(+3)
    expect(deriveStat("dc", build())).toBe(24);
    expect(deriveStat("dc", { ...build(), dcAbility: "cha" })).toBe(20);
});

test("AC caps Dexterity at the armour's limit and adds its item bonus", () => {
    //10 + 5 + trained(2) + min(dex +2, cap +1) + item 2
    expect(deriveStat("ac", build())).toBe(20);
    //No cap: the whole modifier reaches AC
    expect(deriveStat("ac", { ...build(), armour: { bonus: 0, dexCap: NO_DEX_CAP } })).toBe(19);
    //Untrained armour keeps the ability and the item bonus but loses the level
    const untrained = build();
    untrained.proficiencies.ac = "untrained";
    expect(deriveStat("ac", untrained)).toBe(13);
});

test("the three attack stats share one rank and differ only by ability", () => {
    const stats = deriveStats(build());
    expect(stats.strHit).toBe(13);
    expect(stats.dexHit).toBe(11);
    expect(stats.intHit).toBe(12);
});

test("a stat with no proficiency behind it is not the builder's to work out", () => {
    expect(deriveStat("health", build())).toBeUndefined();
    expect(deriveStat("speed", build())).toBeUndefined();
});

test("ranks come back from the two shapes the exporters store them in", () => {
    expect(rankFromBonus(6)).toBe("master");
    expect(rankFromBonus(0)).toBe("untrained");
    //A bonus between ranks rounds down to the one it clears
    expect(rankFromBonus(3)).toBe("trained");
    expect(rankFromIndex(4)).toBe("legendary");
    expect(rankFromIndex(undefined)).toBe("untrained");
});

test("the trained skill allowance counts the class, the background, INT and skill increases", () => {
    //Rogue at 5th: 7 class + 2 background + 3 INT + 2 increases
    expect(trainedSkillAllowance({ classFeature: "rogue", level: 5, intMod: 3 }).total).toBe(14);
    //An unlisted class gets the 3 most of them grant, and a negative INT takes nothing away
    expect(trainedSkillAllowance({ classFeature: "fighter", level: 1, intMod: -1 }).total).toBe(5);
});

test("only trained-or-better skills count against the allowance, and Perception is not one", () => {
    const proficiencies: Proficiencies = { ...emptyProficiencies(), athletics: "trained", arcana: "legendary", perception: "master" };
    expect(trainedSkillCount(proficiencies)).toBe(2);
});
