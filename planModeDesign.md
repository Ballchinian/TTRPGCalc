# Plan mode: the design

planMode.md says what gets built and in what order. This says what the code is: the modules, the
signatures, the shapes that cross the wire, and the decisions that stop being cheap the moment
something imports them.

Written for phases 0 to 3 only. Phase 0 is allowed to kill everything after it, so designing phase 5
now is work with a coin flip on it. What is designed here beyond phase 3 is the handful of shapes that
phases 4 and up have to be able to arrive at, because getting those wrong is what makes a refactor a
rewrite.

Section 1 is the part to read first: three things in the code contradict the plan, and one of them
moves work from phase 5 back into phase 3. Section 9 is what phase 0 measured once it was built, which
corrected one of the decisions below and found a missing rule that changes an answer by a factor of
six.

---

## 1. What the code says that the plan does not

### 1.1 The turn machinery is not only battleStore, and the extra part is the risky part

planMode section 1 sizes the move at `battleStore.js`, 866 lines. The resolver does not finish an
action, though: it returns a candidate result, and the frontend decides what actually lands.

| File | Lines | What it owns that a headless run needs |
| --- | --- | --- |
| `frontend/src/store/battleStore.js` | 866 | action economy, MAP, endTurn, endRound, persistent damage and its recovery check, the step-downs, off-guard sync, initiative, the expiry clocks in `selectTarget` |
| `frontend/src/utils/applyPendingAction.js` | 394 | duration hydration, condition hierarchy, off-guard sourcing, temp HP pools, overkill, rider spending, deferred resource consume |
| `frontend/src/components/utility/manageOffGuard.js` | 46 | the off-guard source ledger and its provenance |
| `frontend/src/utils/critSpecPrompts.js` | 127 | crit spec saves and the axe's adjacent damage, rolled client side |
| `frontend/src/utils/traitFlatChecks.js` | 66 | the pre-action flat checks |
| `frontend/src/data/classFeatures.js` | 245 | rider eligibility, once-per-turn traits |
| `frontend/src/data/conditionHierarchy.js` | 16 | restrained covers grabbed, blinded covers dazzled |

Call it 1800 lines rather than 866. Phase 3 is therefore the largest phase by a factor of two, and
that is the phase planMode already names as the one with regression risk and no user-visible value.

The sharp version of the correction is narrower than the table, and it is about pins.

**In luck and avg mode the backend already applied everything**, and `applyPendingAction`'s auto branch
only hydrates turn-relative durations (`endOfNextTurn`, `startOfNextTurn`, `sustained`,
`startOfTargetTurn` need an actor id and a round the backend has not got), syncs off-guard sources, and
builds the recap. That is roughly a hundred lines to port and it is mechanical.

**In choose mode the frontend applies the effects itself**, through `applyEffectsToChar`, and that
function is where the condition hierarchy, the reapplication rules, the temp HP pool and the off-guard
ledger live. A pinned line is choose mode. So the loop cannot pin anything until that path exists
server-side, and planMode has pins in phase 5 with the engine move in phase 3.

*Consequence:* `commit.js` is a phase 3 file, not a phase 5 one, and it ports both branches. Doing the
auto branch alone leaves phase 5 unable to build its own premises block.

### 1.2 There is a second undeclared parity hazard, and it is in the same function

`CONDITION_COVERS` is defined twice: `backend/modules/resolveActionHelper/actionResolution.js:96` and
`frontend/src/data/conditionHierarchy.js:3`. Both implement `isCoveredByHigher` and `supersededBy`
against it. Neither file says the other exists, unlike the two `classFeatures.js` copies, which at
least warn.

Today the two agree. They agree because they are three lines of data each, not because anything checks.
This is exactly the drift class toDo section 7 raises about the editor, arriving through a file nobody
listed. Collapsing it is free during phase 3 (`commit.js` imports the backend copy, the frontend copy
is deleted along with `applyEffectsToChar`), so the design's answer is to collapse it rather than to
test it.

### 1.3 The resolve endpoint refetches from Mongo on every call

`battleController.resolveAction` does `Action.findOne({ _id, playerID: req.userID })` per resolve, on
purpose, so a client cannot inject an arbitrary action payload into the resolver. Twenty thousand
resolves cannot each do that.

So the loop needs a **catalog**: one fetch of the requester's characters and actions per run request,
resolved into an in-memory map, and a resolver call that takes the already-fetched document. The same
validation property is kept, and kept in the same place, because the catalog is built from the
database with the same owner scope. It is one function extracted out of the controller:

```js
//backend/modules/encounter/catalog.js
export async function buildCatalog(userID, characterIds) { ... }
//→ { charactersById, actionsByName: { weapon: Map, spell: Map }, actionsById, globalActions, featureActions, effectDefs }
```

Two things fall out of it that are not obvious. `express.json({ limit: "50kb" })` is the app-wide body
limit (`server.js:66`), and a scenario carrying two full character payloads plus foes will run at it,
so the run request sends ids rather than characters. And the catalog is what makes a plan portable
between slot occupants, which is decision D2 below.

---

## 2. Module layout

```
backend/modules/encounter/
    rng.js          //named streams, addressed rather than sequential
    ids.js          //derived instance ids, replacing Date.now + Math.random
    catalog.js      //one database read per run request (1.3)
    combatant.js    //the stored battle character, normalised, and back again
    legality.js     //may this be authored, may this be taken: one answer to both
    questions.js    //the confirm-time choice registry
    commit.js       //what a resolved action does to the state (1.1)
    turn.js         //startTurn, endTurn, endRound, the expiry clocks
    outcome.js      //isOut, isOver, the round cap, the out rule
    engine.js       //create, rollInitiative, takeAction: the public face
    plan/
        select.js       //the priority list read
        clauses.js      //the when tests
        targeting.js    //the targeting rules
    run.js          //N runs of a scenario, in process
    aggregate.js    //distributions, the line table, the premises block
```

Endpoints, all under the existing `tokenVerification`:

| Route | Phase | Body | Returns |
| --- | --- | --- | --- |
| `POST /api/battles` | exists | as today, plus optional `answers` (D5) | as today |
| ~~`POST /api/battles/end-turn`~~ | - | withdrawn in phase 3: the store imports the engine instead (section 11) | |
| ~~`POST /api/battles/end-round`~~ | - | withdrawn for the same reason | |
| `POST /api/plans/options` | 2 | `{ characterId, state }` | what a line may legally carry |
| `POST /api/plans/run` | 5 | `{ scenarioId }` or `{ scenario }` | aggregate, premises, line table |

`end-turn` and `end-round` are stateless in exactly the way `POST /api/battles` already is: they take
the combatants, return the combatants, and hold nothing between calls. That is what keeps the live
simulator working unchanged in shape while the rules move behind the wire.

---

## 3. The seven decisions that have to be settled before anything imports them

### D1. The engine's combatant is the store's battle character

Not a new normalised shape. The engine reads and returns exactly what `createBattleCharacter` produces
and what `battleData_v2` persists and what `battleSnapshot` saves:

```js
{ id, sourceID, side, name, level, classOption, critSpec,
  stats: { currentHealth, maxHealth, tempHP, ac, perception, fortitude, ... },
  effects: [ { slug, value, duration, source, against?, damageType? } ],
  offGuardSources: [], resistances: [], weaknesses: [], immunities: [], resources,
  actionsRemaining: [bool], mapAttacks, spentRiders: [], turnEndedRound }
```

Everything else is a temptation to be refused. A cleaner engine shape means a translation layer on
every endpoint, a second shape in the saved-battle blob, and a migration for battles saved before it.
The store's shape is already the wire shape today, and phase 3 is a move, so it stays the wire shape.
`combatant.js` holds the small amount of derivation the engine wants on top (`isOut`, `actionsLeft`,
`hasCondition`, `conditionValue`) as functions over that object rather than fields on it.

The one addition is a plan-mode-only field: `lineState: { firedThisTurn: [], firedThisEncounter: [] }`
for the `once` flag, absent in live play.

### D2. A line addresses an action by name and type, never by database id

```js
action: { name: "Rapier", type: "weapon" }        //not { _id: "6f2c..." }
```

Three reasons, and the first is the whole point of the feature. A scenario is addressed by slot, so
"the melee striker" is a swashbuckler in one arm and a fighter in the other, and a plan referencing an
`_id` belongs to one character's inventory and cannot be handed over. Second, a default plan shipped
with the app cannot name a document that does not exist on the user's account yet. Third, the catalog
already indexes by name because that is how `useResolveTurn` looks weapons up today
(`allItems.weapons?.find(w => w.name === action.selected)`).

The cost is that a name can miss. That is not a new failure: it is the same "could not find action
data" the live path already handles, and under a plan it is a legality failure with a reason, which is
what the line table exists to report.

### D3. The rng address is the slot and the round, not the creature

planMode says streams addressed by `hash(seed, runIndex, actorId, purpose)`. Two changes, and phase 0
measured the second one rather than arguing it (section 9):

```js
rng.for(slotId, purpose)   //where rng was built for this round
//address = hash(seed, runIndex, round, slotId, purpose), counter within
```

**The slot, not the actor.** A class comparison puts a swashbuckler and a fighter in the same slot, and
they have different creature ids, so an actor-addressed stream hands the two arms entirely different
dice and the pairing that the whole comparison rests on never happens. Phase 0 ran it both ways: an
actor-addressed comparison cancelled 11% of the noise, and the same comparison addressed by slot
cancelled 32%.

The reason is the same reason the streams are split at all. A per-actor-per-purpose counter that runs
the length of a fight still misaligns from the first divergence onward: if arm A's round 2 Strike
misses where arm B's hits, and the miss costs one damage draw, every damage draw after it is offset.
Rebuilding the streams each round bounds the damage of a divergence to the round it happened in, and
rounds are exactly the unit an ablation is trying to compare. It costs one hash per actor per purpose
per round, which is nothing.

The engine holds `state.rng`, rebuilt in `endRound`. Nothing outside `engine.js` constructs one.

Combatants therefore carry a `slotId`, which D1 did not have on them. In live play it is the creature's
own id, so nothing changes; in a scenario it is what the slot was called.

### D4. The purpose taxonomy is defined by what an ablation removes

This is the part that decides whether pairing works, and it is a naming decision rather than an
algorithm. If Demoralize's intimidation check draws from the same stream as a Strike's attack roll,
then removing the Demoralize shifts every attack roll after it and the pairing is gone before it
starts.

```js
"attack"     //a Strike's d20, and only a Strike's
"skill"      //a skill action's d20: Demoralize, Tumble Through, Feint, Bon Mot
"spellAttack"
"save"       //drawn on the SAVING creature's stream, not the caster's
"damage"
"flatCheck"  //visibility, grabbed manipulate, and anything else gated
"recovery"   //persistent damage
"critSpec"
"initiative"
"targetPick"
"assumption" //flanking, movement, reach, drawn once per turn (planMode section 4)
```

A save being addressed to the defender rather than the attacker is the same argument one level down: if
two arms cast different numbers of spells at a creature, that creature's saves should still line up.

### D5. Answers ride as a bag, and the named parameters become an adapter

`battleController` destructures seven named fields off the request body today. The registry replaces
them with `answers: { [questionId]: value }`, and the named fields stay accepted for one release so the
live path is not rewritten in the same commit as the registry.

```js
//backend/modules/encounter/questions.js
{ id: "grip",
  label: "Hands",
  appliesTo: (action, actor, state) => action.type === "weapon" && hasGripChoice(action),
  options:   (action, actor, state) => [ { id: "one", label: "One hand" }, ... ],
  default:   (action, actor, state) => action.storedGrip ?? "one",
  ride:      (payload, value) => ({ ...payload, grip: value }) }
```

Two kinds of thing were being lumped together, and separating them is what makes the registry finite:

- **Choices** go in the registry: `strikeRider`, `versatileDamageType`, `grip`, `rangeIncrement`,
  `movedBeforeStrike`, `castRank`, `critSpecGroup`. Seven, matching toDo's count. `critSpecGroup` is a
  derived one with no control, because it comes off the actor's own toggle and the weapon's group.
- **Rolls** do not: the target visibility flat check and the grabbed manipulate check are dice, not
  decisions. Live they are modals showing a roll a person clicks through, which is theatre over an
  outcome nobody chose. In the loop they are `rng.for(id, "flatCheck")`. So they move into
  `engine.takeAction` as pre-action rolls, and no line ever answers them.

The shape test asserts that every parameter the controller reads is a registered choice. Rolls are
excluded by being absent from the request body at all, which is the property that makes the test
possible to write.

### D6. The run request sends ids, and the server holds the caps

```js
POST /api/plans/run
{ scenarioId }                      //saved
{ scenario: { ...slots by characterId... } }   //an unsaved draft, still ids not payloads
```

Caps enforced server-side and reported back rather than clamped silently: `runs <= 2000`,
`roundCap <= 20`, twelve combatants, and a wall-clock budget. On the budget being hit, return the runs
that finished and say how many, because runs are independent and 640 of them is a smaller sample rather
than a wrong one. A dedicated rate limiter goes on the route, in the pattern `authRoutes` already uses:
a thousand-run request is the cheapest denial of service in the app.

### D7. Scenarios get their own collection

`planScenarioModel.js`, shaped like `savedBattleModel`: `ownerID`, `name`, `notes`, `data` as Mixed,
`schemaVersion` mirrored out of the blob. Not embedded in a saved battle, because a scenario outlives
the battle that drafted it and is compared against other scenarios, and because `savedBattle.data` is
already the largest thing this app writes.

Shipped default plans and creature presets are code, not documents. They are versioned with the app and
named in the readout, per planMode section 9.

---

## 4. rng.js, in full

Everything downstream depends on this and it is forty lines, so it is worth being concrete rather than
describing it.

```js
//backend/modules/encounter/rng.js

/*
    Streams are addressed, not sequential: a draw is identified by who is rolling, what for, and in
    which round, so two runs of nearly the same plan keep the same dice where they overlap. One global
    sequence cannot do that, because the first divergence offsets every draw after it.
*/

function cyrb128(str) { /* four 32 bit words from the address string */ }
function sfc32(a, b, c, d) { /* small-state generator, returns a float in [0, 1) */ }

export function roundStreams(seed, runIndex, round) {
    const made = new Map();
    return {
        for(actorId, purpose) {
            const key = `${actorId}|${purpose}`;
            let stream = made.get(key);
            if (!stream) {
                const [a, b, c, d] = cyrb128(`${seed}|${runIndex}|${round}|${key}`);
                const next = sfc32(a, b, c, d);
                stream = {
                    next,
                    int: (faces) => Math.floor(next() * faces) + 1,
                    d20: () => Math.floor(next() * 20) + 1,
                };
                made.set(key, stream);
            }
            return stream;
        },
    };
}
```

**Threading it.** Every consumer takes an rng argument that defaults to `Math.random`, so live play
changes in no way and phase 1 ships with no user-visible difference:

```js
sumOfDice(number, multiplier = 1, rng = Math.random)
sumOfDiceDetailed(number, multiplier = 1, rng = Math.random)
formatAction(diceMode, actor, targets, action, options = {})   //options.rng, options.newId
resolveActionHelper(..., options)                              //options.rng, options.newId
```

`formatAction` is the one place that needs to know whose stream it is drawing from, and it already
holds the answer: `reverseOutcome` is true when the roller is the target.

```js
const stream = reverseOutcome
    ? options.rng.for(id, "save")
    : options.rng.for(activeActor.id, purposeOf(effectiveMod));
const diceRolls = Array.from({ length: rollCount(rollAdjust) }, () => stream.d20());
```

Damage draws go through `diceUtils`, which does not know who is rolling, so `resolveActionHelper` binds
one damage stream per resolve and passes the bound function down:

```js
const damageRng = options.rng ? options.rng.for(actor.id, "damage").next : Math.random;
```

**Ids.** `options.newId` follows the same shape. `buildConditionSource` takes an optional id factory,
defaulting to today's `Date.now()` plus `Math.random`; the engine passes one derived from
`(runIndex, round, actorId, actionIndex, slug)`. Ids change no outcome and are exactly what an ablation
has to name to say which Demoralize it removed.

**The phase 1 test** is one assertion and it is the point of the phase: the same seed run twice
produces byte-identical output, and two seeds do not.

---

## 5. legality.js, and the parity problem it inherits

### What moves

| From | Function | Note |
| --- | --- | --- |
| `frontend/src/data/classFeatures.js` | `getEligibleStrikeRider`, `traitSpendKey`, `spentReasonFor` | backend stops at `getStrikeRider`, `weaponMatchesFilter`, `getAutoRiders` |
| `frontend/src/store/battleStore.js` | `canSpendActions`, `canAffordCast` | store methods today |
| `frontend/src/utils/resources.js` | `castCost`, `canAfford`, `spendResource`, `costLabel` | no backend copy exists |
| `frontend/src/utils/traitFlatChecks.js` | `getGatingFlatChecks`, `getTargetFlatChecks` | rolls, not choices (D5), but the *gate* is legality |
| `frontend/src/hooks/useResolveTurn.js` | the action cost resolution | rider cost overrides weapon cost, reaction is zero |

### One entry point, two callers

```js
legalityOf(state, actor, line) → { ok: true, cost, resolved } | { ok: false, code, reason }
//codes: noAction | notEnoughActions | missingResource | riderUnavailable | traitSpent
//     | noSuchAction | noLegalTarget | outOfFight
```

`select()` calls it to decide whether a line fires. `POST /api/plans/options` calls it per candidate to
decide whether the editor greys a row and what it says on it. One function answers "may this be
authored" and "may this be taken", which is section 7's requirement enforced by construction. The
codes are also the `passedOver` buckets in the line table, so the readout's vocabulary and the engine's
are the same list.

### The parity problem, and a cheaper answer than a parity test

The frontend still needs rider eligibility at confirm time, to build the Attack Options modal. Asking
the server for it is a round trip on every Strike, which is a real latency cost for a UI question. So
two copies survive, and planMode's answer is to extend `classFeatures.test.js` past labels into the
eligibility rules.

Worth noticing what is actually duplicated. The two `classFeatures.js` files are a **data table** of
roughly 240 lines plus a **predicate** of roughly 40. The data is what drifts, because it is what gets
edited whenever a class is added. The predicate has not changed in the history.

So serve the data instead of copying it: `GET /api/actions/classFeatures`, alongside the
`globalActions`, `featureActions`, `traitModules` and `effects` this app already serves the same way.
The frontend's `CLASS_FEATURES` literal is deleted, `gameDataStore` holds the served copy, and only the
predicate is written twice. The drift surface goes from 240 lines to 40, and the 40 are the lines a
test can cover exhaustively with a case matrix:

```js
//run in both suites against the same fixture list
[ { actor: swashWithPanache,   weapon: rapier,    expect: ["preciseStrike", "normal", "finisher"] },
  { actor: swashNoPanache,     weapon: rapier,    expect: null },
  { actor: fighterFlourishSpent, weapon: longsword, expect: ["normal", "powerAttack:spent"] }, ... ]
```

The backend copy is already the superset (it carries `damage` on each option), so serving it costs one
route and no shape work.

---

## 6. commit.js

The file section 1.1 argues into phase 3. It is the applyPendingAction rules with the store taken out
of them, which is most of what makes it tractable: `applyEffectsToChar` reads
`useGameDataStore.getState().offGuardActions` and writes through `updateCharacterInList`, and both
become arguments.

```js
commitResolved(state, { actor, targets, resolved, context })   //the auto path: luck and avg
commitChosen(state, { actor, target, effects, outcomeKey, context })  //the choose path: a pinned line
```

What it owns, in the order it runs:

1. duration hydration, which is the actor id and round the resolver has not got
2. the condition hierarchy and the reapplication rules, imported from `actionResolution.js` rather
   than reimplemented (1.2)
3. the off-guard source ledger, ported from `manageOffGuard`
4. temp HP absorption, already in `backend/utility/hpPools.js`
5. rider spending on a hit, and the deferred resource consume a Finisher owes
6. the run record: line firings, condition landings, damage by actor

Point 6 is the only new behaviour in the file. Everything else is a move, which is what makes the
existing frontend tests the right guard: `endRound.test.js`, `endTurn.test.js`,
`takeObviousAction.test.js` and `selectTarget.test.js` move to `backend/test/modules/encounter/` and
are repointed before the code moves, per planMode phase 3.

The recap is not ported. The recap is a reading of one fight for a person, the run record is a count
across a thousand, and they are different objects. `buildRecapEntry` stays in the frontend and the live
path keeps calling it with what the endpoint returns.

---

## 7. turn.js and outcome.js

`turn.js` is `runTurnEnd` and `endRound` out of the store, unchanged in behaviour, plus the expiry
clocks that currently live in `selectTarget` (the `endOfNextTurn` / `startOfNextTurn` / `sustained` /
`startOfTargetTurn` scan). Those are in the store's selection handler because live they surface as a
notification a person dismisses; headless they are just expiry, so the engine applies them and the
endpoint returns them as a list for the live UI to show.

```js
startTurn(state, actorId)   //draws this turn's assumptions (planMode section 4), clears currentTurn conditions
endTurn(state, actorId)     //persistent damage, recovery check, step-downs, the turnEndedRound stamp
endRound(state)             //duration ticks, action refresh, the sweep for anyone the order skipped,
                            //and the rng rebuild (D3)
```

`outcome.js` is the piece nothing has today:

```js
isOut(combatant, outRule)   //"zeroHP": currentHealth <= 0. "dying": the dying value and its recovery checks
isOver(state)               //one side entirely out
```

Out-at-zero arrives in live play as a setting, defaulting to off so nothing about a played fight
changes. In a run it defaults to on, because the alternative is a thousand fights where the dead keep
swinging.

---

## 8. Phase 0, specified

A throwaway probe. It answers four questions and then it is deleted, and the point of writing it down
in this much detail is that a probe that grows an editor has stopped being a probe. **Built. What it
reported is section 9.**

```
backend/scripts/planProbe/
    probe.js       //node scripts/planProbe/probe.js --runs 1000 --seed 7
    fixtures.js    //two level 4 heroes and one moderate level 4 foe, as plain objects
    crudeLoop.js   //the turn loop, deliberately approximate
    report.js      //the readouts
    verify.js      //the smoke test: every piece the conclusions depend on, shown firing
    bench.js       //20,000 resolves, timed away from the loop's own overhead
```

`verify.js` was not in the original list and is the file that earned its place. The probe's numbers are
only worth reading if the real machinery is firing underneath them, and a strike rider that silently
resolves to no damage looks exactly like a class that is worse than the other one.

It imports `resolveActionHelper`, `diceUtils` and `classFeatures` directly. It imports nothing from
`modules/encounter/`, which does not exist yet, and it touches no store, no endpoint and no database.

**What has to be real**, because the questions depend on it:

- `resolveActionHelper` itself, in `luck` mode, with `lite: true`
- MAP, and the three-action turn
- panache granted by Tumble Through and Demoralize and consumed by a Finisher
- frightened's step-down at the end of the frightened creature's turn
- out of the fight at zero hit points, and a ten round cap reported separately
- seeded dice, threaded the phase 1 way, because the timing number is worthless otherwise

**What is allowed to be crude**, because approximation does not change the answers being asked for:

- fixed initiative order, no roll
- no persistent damage, no flat checks, no reactions
- flanking as a flat two-point AC modifier drawn once per turn, not an off-guard condition with sources
- conditions taken straight off the resolver's returned characters, with no hierarchy pass
- plans hardcoded as arrays in the real Line shape, which gives that shape its first test for free

**The four questions, and the number that answers each:**

| Question | Readout | What it decides |
| --- | --- | --- |
| Does fear move the needle | paired difference in rounds to kill and in hero damage taken, base plan against the plan with the Demoralize line removed, same seed | whether the flagship question has an answer worth printing |
| Is the distribution worth recovering | histogram of rounds and of damage taken | if it is one tight hump, avg mode already answers it and the loop is slower at the same thing |
| Does the swashbuckler and fighter gap survive its own error bars | paired gap, and whether the sign holds at flanking 0, 50 and 100 percent | whether comparison is a feature or a coin flip with a confidence interval on it |
| What does the loop cost | wall clock for 20,000 `lite` resolves | under two seconds, `POST /api/plans/run` is synchronous; over ten, it is a job with polling |

**Kill criteria, written before the numbers arrive**, per planMode 13.5:

- If the paired fear gap is under 0.2 rounds with an interval spanning zero at 1000 runs, the fear
  question is not answerable by this method and the mode loses its flagship claim.
- If the rounds distribution is unimodal with an interquartile range under one round, the distribution
  is not worth a thousand runs.
- If the class gap flips sign across the flanking sweep, planMode 13.2 has happened, and the honest
  readout is "it depends where you stand" rather than a comparison.

Any one of those firing does not stop phases 1 to 3, which planMode 13.5 correctly argues are worth
doing on their own terms. It stops phases 4 and up.

---

## 9. What phase 0 reported

Built and run. `backend/scripts/planProbe/`, five files, roughly 700 lines, deleted at the end of the
phase. `node scripts/planProbe/probe.js --runs 1000 --seed 7` from `backend/`, plus `verify.js` for the
smoke test and `bench.js` for the timing. Same seed twice is byte identical output, which is the
property phase 1 has to keep.

### The four questions

**Fear is real and much smaller than folklore.** One Demoralize, fighter against a moderate level 4
creature, paired at 1000 runs: it makes the fight **0.11 rounds longer** [0.07, 0.15], and does nothing
measurable to damage taken (-0.10, spanning zero). The action it costs is worth more than the -1 it
buys, because frightened 1 lasts one enemy turn. Holds at a second seed (+0.08 [0.04, 0.12]).

That is a real answer and it is the kind nobody gets from a forum. It is also small enough that 1000
runs is the floor rather than a comfortable default, and small enough that the readout must never round
it into a headline.

**The distribution is worth recovering.** Rounds run 1 to 9 with the mode at 3 and an interquartile
range of 2, so the mean is hiding real spread. Damage taken is worse than spread, it is censored: it
piles up at exactly the hero's maximum hit points, because a dead hero stops taking damage. That is a
finding about the metric, not the fight. **Damage taken cannot be a headline number on its own**; it
has to be reported beside the win frequency or it reads as though the party in 31% of fights that died
merely had a bad day.

**The class gap does not flip, and it does not close.** Swashbuckler against fighter, same slot, same
foe, same seed: the swashbuckler deals 11.8 less damage [10.8, 12.8] at no flanking and 8.8 less
[7.9, 9.7] at full flanking, winning 326 of 1000 against 702, up to 515 against 846. Flanking helps the
swashbuckler more than the fighter, as precision damage should, but never enough to cross over.

Read it as a demonstration of planMode 13.6 rather than as a fact about the classes. It is two plans I
wrote and two builds I chose, and the shipped defaults exist precisely so this claim can be made
against something other than my own authoring.

**The loop is affordable and synchronous.** 20,000 lite resolves is **2.2 seconds** (8,895 a second);
the same call with the log and stats on is 3.1 seconds. So `POST /api/plans/run` is a synchronous
request at the 1000 run default with room to spare, and the job queue is only needed if the cap goes
much past 2000. Note the second number: `lite` is 1.4x, not the order of magnitude its comment implies.
Worth keeping, not worth designing around.

**No kill criterion fired.** Phases 1 to 3 proceed.

### What phase 0 changed about the design

| Finding | Change |
| --- | --- |
| Actor-addressed streams hand two arms of a class comparison different dice: 11% of noise cancelled, against 32% addressed by slot | D3, rewritten |
| Pairing is worth much more to an ablation (70% cancelled) than to a class comparison (27 to 30%) | Section 8's "almost nothing left in it" is true of ablations only, and the comparison readout must not promise the tighter interval |
| A `once` line reads in the line table as never passed over, so a plan looks like it was never offered the action it deliberately held back | The line table needs a third column, `already spent`, beside illegal and guard failed |
| A finisher plan cannot be written: nothing in the clause list tests the action economy, and spending panache on the first action of a turn throws the other two away | Add `actionsLeftAtMost` to the clause list |
| The finisher trait ends the turn, and no field on the Line or the action can say so | The action registry declares it; the plan does not, because it is a rule and not a choice |
| Damage taken is censored at the creature's maximum hit points | It is reported beside the win frequency, never alone |

### Re-measured after phase 1

The probe was rewired onto the real streams once phase 1 threaded them, which is worth recording for two
reasons.

**It is the completeness check on the threading.** The probe originally swapped `Math.random` out from
under the resolver, because there was nothing to pass in. It now hands `options.rng` and `options.newId`
over the way the engine will, swaps nothing, and still reproduces byte for byte. A single draw left
reaching for the global would break that, so the threading is provably complete rather than complete as
far as anyone looked.

**It settles what pairing is worth.** The probe's first pass addressed streams by action index, which is
cruder than the purpose split D4 specifies, so the low cancellation on a class comparison could have been
the probe's fault. It was not. On the real purpose-split streams: **70% cancelled on the ablation, 27 to
30% on the class comparison**, against 68% and 26 to 32% before. The ceiling is real. Two arms that take
different actions in different numbers can only share so much, and no addressing scheme fixes that.

The answers themselves moved by less than their intervals (fear +0.09 against +0.11, the class gap -11.5
against -11.8), which is the reassuring half: the conclusions do not depend on the dice scheme that
produced them.

### The finding that is not about plan mode

**Demoralize's temporary immunity is not implemented.** `modules/actions/demoralize.js` carries "the
target is temporarily immune to your attempts to Demoralize it for 10 minutes" in its description and
nowhere else. A plan is therefore free to Demoralize every round, which no player can do, and the probe
ran the fear question both ways: **0.11 rounds with the immunity, 0.62 without**, the same sign and 5.6x
apart (7.9x at the second seed).

Three things follow.

- The rule belongs in section 2 of toDo.md, as a missing PF2e mechanic, and it is worth more than most
  of the ones there because it is load bearing for a question the app is being built to answer.
- Until it exists, `once: "perEncounter"` is the only way to write a plan a player could actually
  execute. The flag planMode 13.3 conceded reluctantly, for "the handful of lines state cannot gate",
  turns out to be the only way to express a rule the engine does not hold. It earns its place.
- It generalises past Demoralize, and that is the uncomfortable part. Every rule the engine does not
  model is a rule a plan is free to exploit, and the loop will find the exploit because a priority list
  is a very small optimiser. A live simulator with a person at the wheel does not have this problem,
  because the person knows the rule. **The premises block has to name the rules that are not modelled,
  not only the assumptions that were declared**, and the list starts at reactions and temporary
  immunity.

---

## 10. Phase 2, and the drift it found

Shipped. `legality.js`, `questions.js`, `planOptions.js` and `POST /api/plans/options`, guarded by 54
new tests.

**The move found a live drift on its first day, which is the argument for doing it.** The two
`classFeatures.js` copies were checked by `frontend/src/data/classFeatures.test.js` on labels, granted
actions, config fields, weapon filters, MAP costs, action costs and once-per-turn traits. Not on
`requiresCondition`, which sits on each option and is the field eligibility filters by. The backend copy
did not have it at all.

It was not a live bug: the injector reads the rider-level gate, and for the swashbuckler both say
panache. It was worse than a bug for this phase, because it meant the backend registry could not answer
"is the Finisher available" at all, which is the question the flagship comparison turns on. The fix is
two words of data; the finding is that a parity test comparing shape had been passing for months over a
field that decides behaviour.

So the parity test now compares the **decision** as well as the data: `getEligibleStrikeRider` on the
frontend against `eligibleStrikeRider` on the server, over 576 combinations of class, style, weapon,
condition, MAP index and spent flourish. Reverting the two words fails it in both places, which is the
check that it is not passing vacuously.

**Two things got better rather than duplicated.** The flat checks read `effectModules` directly instead
of taking a served copy of the effect definitions as a parameter, so the backend version is the frontend
version minus an argument. And `legalityOf` gained `outOfFight`, which nothing enforced anywhere: the
live simulator lets a creature at zero hit points keep acting, and now at least one caller knows better.

**One thing had to be duplicated:** `resources.js`. The frontend needs it synchronously to grey out a
spell and the loop needs it server-side, and a round trip per render is not a trade worth making. Held
together the same way, by running both copies over the same pools and costs.

**The questions-and-rolls split held up.** Seven registry entries, matching toDo's count, and the two
pre-action flat checks stayed out of it: they are dice, not decisions, so they live in `legality.js` as
gates and no line ever answers them. The shape test parses the destructure out of `battleController` and
checks both directions, so an unregistered parameter and a registered orphan both fail the build.

**Deferred on purpose.** `GET /api/actions/classFeatures` is served but nothing consumes it yet. The
frontend still reads its hand-copy, and migrating `CharacterDesign` and `pathbuilderImport` off a
module-scope literal onto async store data is a live-UI change with a loading-state hazard and no
user-visible payoff. Phase 3 rewrites those call sites anyway, so doing it now means doing it twice. The
endpoint exists because the editor in phase 4 needs it and because serving it costs one route.


---

## 11. Phase 3, and the premise that turned out to be wrong

Shipped: `turn.js`, `outcome.js`, `commit.js`, the store pointed at them, and four duplicated files
collapsed. 106 new engine tests, and the frontend's 456 still pass unchanged, which is the point of
them.

### The seam is an import, not an endpoint

planMode section 1 settled the architecture on one claim: "a top level `shared/` is outside both roots
and needs both deploys reconfigured before a line of it runs". Everything else followed from it,
including the `end-turn` and `end-round` endpoints in section 2 of this document.

Tested rather than inherited, and it does not hold for a **relative import**. `frontend/src/store`
importing `../../../backend/modules/encounter/turn.js` builds under Rollup and serves under the Vite dev
server, with no configuration change on either side: Netlify clones the whole repo before it enters the
base directory, and Vite's workspace root resolves to the git root, so `../backend` is inside
`server.fs.allow` already. The claim was true of a new top-level folder needing two build roots
reconfigured, and false of the thing that was actually needed.

What that bought, on the user's decision:

- **No endpoints.** No round trip on "Next turn", no new failure mode on an action that currently
  cannot fail, no rate limiting, no auth surface. Sections 2's `end-turn` and `end-round` rows are
  withdrawn rather than deferred.
- **One copy of the code, not two copies and a test.** Four duplicated pairs collapsed to re-exports:
  `classFeatures.js` (245 lines to 23), `resources.js` (85 to 9), `manageOffGuard.js`, and
  `conditionHierarchy.js`. Section 7 of toDo.md calls that duplication the standing risk of the whole
  feature; it is now a build error rather than a silent divergence.
- **The parity tests went with them.** A test comparing a module to its own re-export is worse than no
  test, because it reads like a guard and guards nothing. The eligibility matrix from phase 2 lasted
  one phase and was deleted in this one, which is the right lifetime for it.

The cost is real and worth naming: the frontend build now depends on backend source. Adding a node-only
import anywhere in `turn.js`'s or `commit.js`'s dependency closure breaks the frontend build. That is a
loud failure at build time, which is the trade being made against a silent one at analysis time.

### The store is a view now

`battleStore.js` is 866 lines down to 703, and what left was all of the rules: persistent damage and its
recovery check, the step-downs, the duration table, the action refresh with quickened before slowed,
the off-guard ledger, the expiry clocks. What stayed is selection, modals, the log, initiative and the
persisted shape.

`applyPendingAction.js` is 394 down to 251, and the half that left is the half section 1.1 said would
be: `applyEffectsToChar`, the condition hierarchy, the reapplication rules and the off-guard sourcing.
That is the choose path, which is the pinned path, which is what the premises block is built out of.

### What guards it

The store's own tests were not repointed at the engine, and deliberately. `endRound.test.js`,
`endTurn.test.js`, `takeObviousAction.test.js`, `selectTarget.test.js` and `applyEffectsToChar.test.js`
still drive the store and the apply path, which now delegate, so every one of them is a differential
test between the old behaviour and the new one. 456 assertions written against the frontend
implementation, passing unchanged against the server's, is a stronger statement than the same tests
moved across and passing.

`selectTarget.test.js` is worth a note against planMode's phase 3 list, which names it as one to move.
Most of it is which card click selects what, which is view behaviour and belongs where it is. Only the
expiry scan inside it was ever engine, and only that moved.

---

## 12. Phase 4: the plan is an object

Three of phase 4's four pieces landed first. The Line shape, the language that reads it and the
validation that refuses it (`plan/clauses.js`, `plan/targeting.js`, `plan/select.js`, `catalog.js`),
storage (`scenario.js`, `planScenarioModel.js`, five routes), and the recorder (`plan/recorder.js`,
plus the take log in `planRecorderStore` that `resolveTurn` writes to). Replay-diff is section 14; the
editor is not started.

### What the probe's findings became

`actionsLeftAtMost` is in the clause list, because phase 0 could not write its own finisher plan
without it and neither can anyone else: spending panache on the first action of a turn throws the other
two away. The `spent` bucket is in the line table's vocabulary alongside illegal and guard-failed, so a
`once` line no longer reads as never having been offered anything.

Two clauses were added past what either document called for, both because writing plans against the
language exposed the gap. `lowestHPFraction` targeting, because "lowest hit points" picks the wrong
creature when a big one and a small one are both hurt, and finishing something off is the whole reason
the rule exists. And `hpFractionBelow` over an absolute threshold, so one line works for a boss and a
minion.

### Two rules that came out of writing it

**A line missing an answer is refused and named, never defaulted.** planMode called for this and it is
now a `PASSED_OVER.UNANSWERED` bucket, which means it shows up in the readout rather than in a log
nobody reads. Defaulting is exactly how a plan comes to mean something the author did not write, and
the failure is invisible: a wrong distribution looks precisely like a right one.

**A stale answer that would change nothing is not a refusal.** This one was not in either document and
the tests forced it. A line saying "Strike, plainly" carries `strikeRider: "normal"`, and when the class
has no rider or the condition for it is gone, no choice is on offer at all. Refusing the line there
would make every plain Strike in a swashbuckler's plan illegal the moment panache dropped, which is
absurd. Ignoring the answer entirely would be worse in the other direction: a Finisher silently
resolving as an ordinary Strike is the substitution the whole design exists to prevent. So the rule is
whether the answer *would have changed anything*: an option carrying damage, an action cost or a MAP
cost is refused when it is unavailable, and one carrying none of them is let through.

The same pass found that `answers` stored an option id while `legalityOf` expected the request body's
`{ optionId }`, which is the sort of thing that only shows up when a second caller arrives. Both shapes
are read now, and the comment says which is which and why.

### The validator is a feature, not a guard

`planProblems` and `scenarioProblems` return the whole list rather than the first failure, because an
author fixing one problem at a time is an author making four round trips. One of the things they report
is not an error at all: a guard on the last line of a list means some turns will end with actions
unspent, which is occasionally meant and almost always someone forgetting the plain Strike at the
bottom. Saying so beats letting it show up as a turn that did nothing in 1000 runs.


---

## 13. Phase 5, and the five things that were quietly wrong

Shipped: `combatant.js`, `runScenario`, `aggregate.js` and `POST /api/plans/run`. The loop runs, the
readout has numbers in it, and the numbers are counts.

### The timing held

1000 runs of a fighter against a moderate level 4 creature, on the real engine rather than the probe's
approximation of it: **1.7 seconds, 9,097 resolves a second**, against phase 0's 8,895. The synchronous
request stands, and there is room between the default 1000 runs and the 2000 cap. The wall-clock budget
is therefore a ceiling on a pathological scenario, not a limit anyone should meet, and when it is hit
the batch returns what finished and says how many were asked for. Runs are independent, so 640 of them
is a smaller sample rather than a wrong one.

### Five things the loop found, and what they have in common

None of them was visible from a played fight. That is the point worth keeping: every one produced a
readout that looked exactly like a correct one.

| Found | What it did | Fix |
| --- | --- | --- |
| `normaliseLine` dropped `bonuses` | The recorder wrote them onto a drafted line, storage stripped them, and `act.js` then resolved every line with none. The bonuses live in `localStorage.battleSession`, are not saved with a battle and are not in the recap, so nothing else in the app holds them. | `bonuses` on the normalised line, plus a numeric walk in `planProblems`: a bonus that is not a number reaches the resolver as one and leaves it as NaN, which reads as an attack that always misses. |
| `conditionLandings` read the end of the fight | Only conditions still standing when the run stopped were counted. Frightened steps down at the end of the frightened creature's turn, so a Demoralize that landed in round 1 was invisible by round 3, and "did that prone actually land" was unanswerable. | `takeAction` diffs the effects it found against the effects it left and emits what it added; the run accumulates those. |
| The line table was keyed by the bare line id | Ids are unique inside one plan and nowhere else, and the recorder names them after the action, so two slots both carrying a rapier both call it "rapier" and the table reported one row that was the sum of two creatures. | `lineKey(slotId, lineId)`, exported from `select.js` so the run and the aggregate compose the same key. |
| The flanking off-guard was named off the clock | `drawForTurn` applied off-guard through `manageOffGuard` with no `newId`, so it fell back to `Date.now()`. Two runs of the same seed produced the same fight with different ids in it, which is exactly what a diff between two arms has to name. | `idFactory(runPrefix({ runIndex, round, actorId, actionIndex: "flank" }))`, and a test that reproducibility holds down to the ids rather than only down to the numbers. |
| The resolver did not return the degree it rolled | `outcomeKey` is on every entry and reaches the log, and the log is off in the hot loop, so a thousand runs could count how often a line fired and not whether it landed. Those are different questions and the second is most of what the mode is for. | `outcomeByTarget` on the resolver's return, counted per line in the run record. A pinned line reports its pin, so both paths read the same field. |

### What the aggregate refuses to let a caller do

The censoring finding from phase 0 is now structural rather than advisory. `damageTaken` and `downedIn`
are on the same object, so a readout that prints one has the other in its hand: damage taken piles up
at exactly the creature's maximum hit points, and without the count of runs it went down in, the 98
fights it lost read as fights where it merely had a bad day.

Two more of the same kind. A run stopped by the round cap ends *at* the cap, so it is counted in
`outcomes.unfinished` and left out of the rounds distribution, because folding it in reports a fight
that was still going as a fight that took ten rounds. And the line table is built from the plan rather
than from what the runs happened to touch, so a line that never fired gets a row saying so: a line
absent from the table is indistinguishable from a line the author never wrote.

`assumptionsHeld` was not in either document and is worth its place. It reports what the board actually
did against what was declared: a flanking chance of 0.5 that came out at 0.48 over 1750 turn-draws is a
check nobody needed, and one that came out at 0.2 because the creature kept dying in round 2 is the
sort of thing that halves an answer without saying so.

### One unit worth knowing about

`spent`, `illegal`, `guardFailed` and `unanswered` count **selection passes**, not turns. A
`once: "perEncounter"` line is re-read and passed over on every action for the rest of the fight, so a
line that fired 985 times reports `spent` in the thousands. That is consistent with the other three
buckets and it is the number `select.js` can produce without knowing about turns, but the column needs
a label that says so or it reads as a line that was refused more often than it was taken.

### Deferred, and why

**The joint prior** (planMode section 7) is not here. Counting how often the pinned lines all land the
way they were pinned needs a second batch with the pins removed, run paired against the first, and
paired runs are the machinery phase 8 is. The pins themselves are in the premises block already, so
what is missing is the number beside them rather than the fact that they were declared.

**Replay-diff and the editor** were the rest of phase 4. Replay-diff is the strongest test that a
recording is complete, because anything the plan forgot shows up as a diff, and it was worth doing
before the editor rather than after: the editor is where authoring mistakes start, and a validator that
has never been checked against a real fight is a validator nobody should trust. It is section 14, and
the editor is what is left.
---

## 14. Replay-diff, and the thing that cannot be pinned

Shipped, and it closes phase 4 bar the editor: `plan/replay.js`, `trace` and `pinFor` on `runOnce`, a
caller's pin on `takeAction`, `POST /api/plans/replay`, and 23 tests. The recorder learned to write
down two things it was not keeping.

The claim it makes is narrow on purpose. A recording is a sequence and a plan is a priority list, so a
plan that replays perfectly describes **one** fight faithfully, and whether it describes any others is
what the thousand runs are for. What it does test is the drafter, which nothing else could: every gate
`recorder.js` infers is a claim about why an action happened, and a claim like that is unfalsifiable
from the recording it came out of.

### The dice can be pinned and the damage cannot, which changed the verdict

Choose mode does not roll: it resolves every degree deterministically at the average and hands them
over for someone to pick. So a pinned step is applied at its degree with **average** damage, the
replayed fight drifts from the recorded one in hit points, and it ends when its own hit points run out
rather than when the recording's did. That is not a bug to fix from here. A played fight records what a
roll came to and nobody writes down the die behind it, so the degree is as much of a fight as exists to
pin.

What it costs is the obvious verdict. "Did the plan reproduce the fight" folds two questions together,
and the tail one is not about the plan, so there are two: `complete`, which is the strict claim, and
`decisionsMatched`, which is the same claim over the steps both fights have. The second is the one
worth acting on and the first is the one worth printing beside it.

The fixture fight, for the record: 17 actions over 3 rounds, drafted from its own trace, replayed
`complete` including the tail. The drift is real and it is not usually decisive.

### Three things the recording was not keeping

**The degree.** Phase 5 found the resolver did not return the degree it rolled and put `outcomeByTarget`
on it; the same gap was one layer up and nobody noticed, because `battleController` destructured the
result without it. And in choose mode the degree exists nowhere on the server at all: the resolver
rolled nothing and a person picked, so the recording now takes it from the click.

The distinction that mattered is three states rather than two. A take recorded before this has no
degrees; an automatic action rolled nothing and correctly has none; and from the replay's side they
look identical unless the empty case is written down. So an absent field is a gap in the recording,
worth a caveat, and an empty one is an action with nothing to pin, worth nothing at all.

**Who was targeted, in terms a scenario knows.** A fight names its creatures off the clock and a slot
names the sheet they were built from, so the join is the character id and the take was only keeping the
creature's. Which makes the join ambiguous in exactly one case, two slots holding the same sheet, and
that is a fight against two identical ogres: refused rather than guessed, because attributing the wrong
ogre's Strike reports a divergence in the plan for a reason that is entirely the replay's own.

**Initiative had to stop being rolled.** An order rolled fresh reorders every step after the first and
reports a whole fight as divergent for a reason that is not the plan, so the replay holds the order the
recording acted in and raises the round cap to fit it. Both are premises of the replay and both are
printed with it.

### The check that earns its place

Not the action name: the answers. A Finisher and a plain Strike are one weapon answered two ways, so a
draft that lost the answer replays as an ordinary Strike with the right name on it, and nothing about
the action would say so. That is the substitution the whole mode exists to prevent, and it is the one
divergence in the list that a person reading a log would not catch.

### One thing the validator had to learn

`planProblems` returns the guarded-last-line note in the same list as its errors, which is right for an
author about to store a plan and wrong for a replay about to run one: the drafter attaches gates, so
most drafted plans carry that note and every one of them would have been refused. It is now the one
entry a caller can turn off, and a replay runs with it off. The general shape is worth keeping in mind
for the editor, which will want the opposite setting and the whole list.

---

## 15. The editor, and the copy of the rules it did not grow

Shipped, and phase 4 is closed: `components/PlanMode/` (the page, the slot card, the line row, the
condition builder, the readout and the diff view), `planModeStore.js`, `POST /api/plans/draft`, a
route and a nav entry, and 47 tests. The readout is phase 5's other half, built here because an editor
with no run button is a pane that cannot answer anything.

### The editor imports the engine, and it costs 11kb

The obvious build is a dropdown listing the clauses, another listing the targeting rules, and a
validator that decides what to grey out. That is a third copy of the rules beside the two
`classFeatures.js` files, and it drifts the same way, except that its drift shows up as a plan that
quietly means something else rather than as a visible bug.

Measured instead of assumed: importing `plan/clauses.js`, `plan/targeting.js` and `planProblems` into
the frontend bundle costs **11.3kb raw, 3.5kb gzipped**, on a bundle already past a megabyte. The whole
mode's UI came to 52kb of it. So the editor's controls are built out of the engine's own lists and it
refuses exactly what the server refuses, with the same function.

What could not come across is the catalog, which is a database read, so the action picker is served by
`POST /api/plans/options` as planMode section 11 called for. That is the right split anyway: legality
depends on what the player owns, and the vocabulary does not.

`planVocabulary.test.js` is what keeps it honest. Every test in `TESTS` and `RUN_TESTS` has to have a
label and a field spec, and the editor may not offer anything the engine lacks. Add a clause to the
language and the frontend suite fails until the editor can author it, which is the same guard the
deleted eligibility parity test used to be, pointed at the authoring surface.

### Three things the editor made the server do properly

**A line may aim at nobody.** `targetingProblem` checks that a `namedSlot` names a slot and cannot
check that the slot exists, because a line does not know which scenario it is in. So a plan aimed at a
slot the author later deleted resolved to nobody and reported in the line table as illegal in all
thousand runs, which is what a line aimed at a creature that keeps dying looks like too. Now
`scenarioProblems` catches it and names the slot.

**The validator's advisory had to stop being an error.** Already recorded in section 14, and the editor
is the caller that wants the opposite setting: it shows the guarded-last-line note, and the replay does
not.

**Drafting needed its own route.** Replay drafts internally, but it refuses a recording it cannot line
up with the whole scenario, and drafting is what happens *before* there is a scenario. `POST
/api/plans/draft` is scoped to one character and filters the recording to their share of it.

### What the editor refuses to decide

The store holds lines partial and posts them that way, because `normaliseLine` exists to fill in what
an author has not said. A line with no `once` is a line whose author has not answered that question,
and the editor inventing `null` on their behalf is how a plan comes to mean something nobody wrote.
The same rule drives the answers control: an unanswered question renders as "not answered", marked
invalid, rather than pre-filled with the registry's default. The registry has a default and the live
modal uses it; the plan does not, because the run refuses an unanswered line by name and that refusal
is worth more than the convenience.

Removing a slot does take its assumptions and its place in a fixed initiative order with it. A chance
left behind under an id nobody occupies would be printed in the premises of every later run as a
declared assumption about a creature that is not in the fight.

### What is left

The editor is phase 4's last piece, so phases 0 to 5 are done bar the doors. Phase 6 is the default
plans, and the readout still wants what phase 8 brings: compare and ablate buttons, which is where the
fear question and the class question actually get answered rather than merely being runnable.

---

## 16. Decisions I have assumed, and would rather you confirmed

1. **The live simulator stays turn-by-turn over HTTP after phase 3.** The engine is stateless per call,
   exactly as `POST /api/battles` is today, and the store keeps the battle. The alternative is a
   server-held session with the client as a view, which is a much larger change and buys the loop
   nothing. Assumed: stateless.
2. **Phase 0 is committed and then deleted in its own commit**, so its numbers survive in the history
   even though the code does not. Assumed: yes.
3. **`options.lite`'s comment gets repointed at plan mode** during phase 1, since it names a Rotation
   Lab that does not exist and points at exactly this feature. One line, and toDo asks for it.
4. **`GET /api/actions/classFeatures`** (section 5) is a change to the live frontend's data loading, not
   only to the plan editor. It is small and it halves a known drift surface, but it lands in phase 2
   rather than being deferred.
