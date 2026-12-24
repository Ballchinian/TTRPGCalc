import { test, describe } from "node:test";
import assert from "node:assert/strict";
import Action from "../../../models/actionModel.ts";
import { library, withLibrary, libraryAction } from "../../../modules/library/library.ts";
import { pathfinder } from "../../../modules/worth/pathfinder/pathfinder.ts";
import { compareWorth } from "../../../modules/worth/worth.ts";
import { makeCatalog } from "../../../modules/encounter/catalog.ts";
import { mage, fighter, ogre } from "../encounter/branches/fixtures.js";
import { averages } from "./fixtures.js";

const entries = [...library.weapons, ...library.spells];
const names = list => list.map(e => e.name).sort();

describe("promise 1: every entry can be told apart and explained", () => {
    test("names are unique within each list, and ids across both", () => {
        for (const values of [names(library.weapons), names(library.spells), entries.map(e => e._id)]) {
            assert.deepEqual([...new Set(values)], values);
        }
    });

    for (const { name, _id, description } of entries) {
        test(`${name} has its id and a one-line description`, () => {
            assert.equal(_id, `library:${name}`);
            assert.match(description, /^\S.{0,159}$/);
        });
    }
});

describe("promise 2: a player can save a copy of any entry", () => {
    const savedCopy = ({ _id, ...entry }) => new Action({ ...entry, playerID: "507f1f77bcf86cd799439011" });

    for (const entry of entries) {
        test(`${entry.name} is a valid action`, () => {
            assert.equal(savedCopy(entry).validateSync(), undefined);
        });
    }

    test("the saved copy deals the same damage as the entry", () => {
        for (const entry of entries.filter(e => e.type === "roll")) {
            const heightened = { castRank: 5, level: 9 };
            assert.deepEqual(averages(savedCopy(entry).toObject(), heightened), averages(entry, heightened), entry.name);
        }
    });
});

describe("promise 3: the library joins what the player saved", () => {
    const own = (name, category) => ({ _id: `own-${category}-${name}`, name, category });
    const called = (list, name) => list.filter(e => e.name === name);

    test("a player with nothing saved gets just the library", () => {
        for (const saved of [{}, { weapons: [], spells: [] }]) {
            const { weapons, spells } = withLibrary(saved);
            assert.deepEqual(names(weapons), names(library.weapons));
            assert.deepEqual(names(spells), names(library.spells));
        }
    });

    test("a player with only weapons saved still gets the library's spells", () => {
        const trident = own("Trident", "weapon");
        const { weapons, spells } = withLibrary({ weapons: [trident] });
        assert.deepEqual(names(weapons), names([...library.weapons, trident]));
        assert.deepEqual(names(spells), names(library.spells));
    });

    test("a player's own Fear and Dagger replace the library's and nothing else", () => {
        const dagger = own("Dagger", "weapon");
        const fear = own("Fear", "spell");
        const { weapons, spells } = withLibrary({ weapons: [dagger], spells: [fear] });
        assert.deepEqual(called(weapons, "Dagger"), [dagger]);
        assert.deepEqual(called(spells, "Fear"), [fear]);
        assert.equal(weapons.length, library.weapons.length);
        assert.equal(spells.length, library.spells.length);
    });

    test("a weapon never hides a spell, nor a spell a weapon", () => {
        const { weapons, spells } = withLibrary({ weapons: [own("Fear", "weapon")], spells: [own("Dagger", "spell")] });
        assert.deepEqual(called(spells, "Fear").map(e => e._id), ["library:Fear"]);
        assert.deepEqual(called(weapons, "Dagger").map(e => e._id), ["library:Dagger"]);
    });

    test("two saved items with one name are both kept", () => {
        const pair = [own("Fear", "spell"), { ...own("Fear", "spell"), _id: "second" }];
        assert.deepEqual(called(withLibrary({ weapons: [], spells: pair }).spells, "Fear"), pair);
    });

    test("neither the saved lists nor the library change", () => {
        const saved = { weapons: [own("Dagger", "weapon")], spells: [own("Fear", "spell"), own("Hobble", "spell")] };
        const before = structuredClone({ saved, library });
        withLibrary(saved);
        assert.deepEqual({ saved, library }, before);
    });
});

describe("promise 4: finding an entry by its id", () => {
    test("every id finds its own entry", () => {
        for (const entry of entries) assert.deepEqual(libraryAction(entry._id), entry);
    });

    const ODD = [
        "library:Nonsense", "Fear", "", "library:", "constructor", "__proto__", "library:constructor", "library:__proto__",
        null, undefined, 42, {},
    ];
    for (const id of ODD) {
        test(`${typeof id} ${JSON.stringify(id)} finds nothing`, () => {
            assert.equal(libraryAction(id), null);
        });
    }
});

test("promise 5: Fear and Breathe Fire can be compared with nothing built by hand", () => {
    const cast = name => ({ type: "spell", name, targetIds: ["ogre"] });
    const { options: [scare, blast] } = compareWorth({
        combatants: [mage(), fighter(), ogre()], order: ["mage", "fighter", "ogre"], heroId: "mage",
        rules: pathfinder({ catalog: makeCatalog(withLibrary({})) }),
        usual: { fighter: { type: "weapon", name: "Longsword", times: 1, targetId: "ogre" } },
        options: [cast("Fear"), cast("Breathe Fire")],
    });
    const rounded = value => Number(value.toFixed(3));
    //Will +8 against DC 19 is 5 / 45 / 45 / 5, and each point of frightened adds 0.85 to a Longsword Strike:
    //0.45 x 0.85 + 0.45 x (1.7 + 0.85) + 0.05 x (2.55 + 1.7 + 0.85)
    assert.equal(rounded(scare.setUp), 1.785);
    //Reflex +6 against DC 19 is 5 / 35 / 45 / 15: 0.35 x 3.5 + 0.45 x 7 + 0.15 x 14
    assert.equal(rounded(blast.direct), 6.475);
});
