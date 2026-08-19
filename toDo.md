# Working rules

How Claude should write things in this repo.

## Comments

Keep only what the line below cannot say for itself: a hard limit and its number,
an old number beside the new one, a constraint that will bite again, an invisible
past failure and its symptom, a placement that looks arbitrary but isn't, a
deliberate absence. Cut anything that restates the block, relists what the code
already lists, narrates an obvious choice, or congratulates a fix. Expect to lose
about half the lines you'd default to writing. Often one line is right, or none.

Present tense, describing the code as it stands. How it got that way is the
commit message, not the comment. Rejected approaches go in that folder's
`history.md` instead, never in code comments. Voice is a note to self: what the
thing does, plus what not to do to it. No first person, no third person naming,
nothing addressed to a reviewer.

No em-dashes in comments or UI text: use commas, colons, or a plain hyphen.
Unhyphenate the re- prefix: reseed, reembed, rerun.

- Python: `#` for comments.
- JS/TS/CSS: `/* */` block for multiline, indented:
  ```
  /*
      explanation across a couple of lines, in plain language,
      saying why this exists / where it is shared from.
  */
  ```
  `//` for single-line, no space after the slashes: `//Grab the planner role by id`.

## Commits

One commit per finished issue, a single lowercase line, no trailers. That holds
when several issues touch the same file: build the work up issue by issue and
commit each one, rather than bundling them because the diffs overlap. Reset and
redo the change set in order if that is what it takes. Stage files by name,
never with a blanket add. Commits go straight on main, no branch. Pushing stays
manual, always confirm first. Before committing, suggest a short commit message.

## Verification

When something needs to be seen running, start it and hand over a live link
rather than asking for a local run.

(possible idea)
> Add a pie chart as an option in battle recap. It has damage as part of it but also condition damage added. So if possible, do damage seperate from damage buffed by spells. What this does is measure individual contribution. So its pure damage vs the damage you buffed everyone else by. If selecting, 'if off-guard' in settings, include that in theoretical and it takes up space with how much damage it would of added. neutral damage buffs not given by players such as flank have their own section. When hovering, each chart would explain where they've come from (which player and what it represents with colour to show if its damage or conditions etc...) damage would be different shades of red. So it doesnt merge together.
Finally I would like a damage reduced pie chart seperate from damage, while it cant measure the impact of slow, it could tell you how much damage was removed from the game.

---

# Revamp: comparing battles and reading debuff impact

Review pass over the whole app against the stated goal: work out mathematically what a
round or a set of rounds actually did, especially what a caster's debuffs were worth, and
make comparing two stored battles the easy path rather than the hard one. Grouped by what
blocks what. Nothing below is a code change yet.

## 1. Foundations the rest depends on

Do these first. Several later items are impossible without them.

- [x] **Give conditions provenance.** Effects are stored as `{ slug, value, description, duration }`
      (backend/modules/resolveActionHelper/actionResolution.js:117, frontend/src/utils/applyPendingAction.js:301).
      Nothing records who applied a condition, in which round, or with which action. Because of that
      `conditionBreakdown` can only ever be keyed by condition name, so the app can say "frightened was
      worth 34 damage" but never "your Fear in round 2 was worth 34 damage". Add
      `appliedBy: { id, name, side }`, `appliedRound`, `appliedByAction`, and a stable `instanceId` at
      application time, carry them through the recap entry, and key attribution on the instance rather
      than the slug. This is the single change that unlocks the whole point of the site.
- [x] **Version the saved-battle payload.** `data` is `Mixed` with no version field
      (backend/models/savedBattleModel.js), and `restoreBattle` defends only with `??` fallbacks
      (frontend/src/components/SavedBattles/battleSnapshot.js). Any recap reshape from the items below
      silently degrades every battle already saved. Add `schemaVersion` plus a migration step on load,
      and decide what happens to a battle too old to migrate (refuse to compare rather than compare
      wrong numbers).
- [x] **Store the settings a battle was recorded under, and show them.** `settings` is already inside
      the snapshot but the compare view never reads it. Comparing an `avg` battle against a `luck`
      battle, or one with `capOverkill` on against one with it off, produces a table of numbers that
      cannot be compared, with nothing saying so. Show the mode on each column and warn loudly on a
      mismatch.
- [x] **Add a level field to characters.** backend/models/characterModel.js has no level. Without it
      there is no incapacitation handling, no level-based DC sanity check, and no way to flag "these
      two battles are not comparable, the parties are four levels apart".
- [x] **Track damage prevented, not just damage dealt.** Only HP lost is recorded. Resistance,
      weakness, immunity, temp HP absorbed and misses forced by debuffs are all computed during
      resolution and then thrown away. Persist them per action so the "damage removed from the game"
      view in the note above has a real source.
- [x] **Keep the Strength modifier out of persistent damage.** `withStrMod`
      (backend/modules/resolveActionHelper/formatAction.js:169) patches every damage effect of every
      outcome, including the ones marked `category: "persistent"`. A melee weapon's 1d6 persistent
      rider is therefore stored as 1d6+4 and burns for 7 a round rather than 3, and the error is
      carried for the whole duration because the condition holds the inflated value. PF2e adds no
      ability modifier to persistent damage. Skip persistent effects there the same way the function
      already skips `_critSpec` and `_classRider`.
- [x] **Make end of round apply resistance and weakness in the documented order.** `applyMods` inside
      `endRound` (frontend/src/store/battleStore.js:96) is commented as mirroring the backend and does
      not: it subtracts resistance and clamps at 0 before adding weakness, where `applyDamageModifiers`
      (backend/modules/resolveActionHelper/actionResolution.js:7) adds weakness first and clamps once
      at the end. A creature with both a resistance and a weakness to one type diverges whenever the
      damage is smaller than the resistance: raw 3 against resistance 5 and weakness 4 is 2 on the
      server and 4 here. Persistent damage sits in exactly that size range, so the two halves of the
      app disagree about a number the recap then attributes to whoever applied the condition.

## 2. Comparing stored battles

- [x] **Raise the 5 battle cap, or stop it being the constraint.** A tool whose purpose is comparing
      variants runs out of slots after two experiments with a control. Either raise
      `MAX_SAVED_BATTLES` (backend/controllers/savedBattleController.js) substantially, or add
      lightweight local-only saves for scratch runs and keep the cloud slots for keepers.
- [x] **Fork a battle instead of overwriting it.** The natural workflow is: run the encounter with the
      Fear, save, rewind, run it without the Fear, save, compare. Right now loading a battle blows away
      whatever is in progress with no warning and no prompt to save first, and there is no "duplicate"
      or "branch from round N". Add duplicate, and add a guard on load when the current battle has
      unsaved actions.
- [x] **Show `byActor` in the compare table.** `summarizeRecap` already builds a per-actor damage map
      and SavedBattles.jsx never renders it. Per-actor rows are the most useful part of a comparison
      and the data is sitting there unused.
- [x] **Normalise the metrics.** A three round battle and a six round battle are compared on raw
      totals. Add per-round and per-action columns, and a percent-of-total column, so "did the debuff
      build do more" is answerable when the fights ran different lengths.
- [x] **Compare more than two, and compare against a baseline.** Fix one battle as the control and show
      every other as a delta against it. Two-at-a-time forces repeated manual pairing.
- [x] **Preview a battle before loading it.** The list shows name and date only
      (frontend/src/components/SavedBattles/SavedBattles.jsx). Add rounds, participants, total damage,
      dice mode, and the top condition, so a battle can be identified without loading it and destroying
      the current one.
- [x] **Confirm before delete.** Deleting is irreversible, one click, and against a hard slot cap.
- [x] **Let a comparison leave the app.** Export a battle or a comparison as JSON and CSV, and add a
      read-only share link. Discussing results with a table is the whole reason someone runs these.
- [x] **Stop matching actors to sides by name.** `summarizeRecap` maps `actorName -> side` via the saved
      parties; a renamed or duplicated character silently reports 0 hero damage and 0 foe damage rather
      than failing. Key on id, and surface a warning when an actor in the recap is not in the parties.
- [x] **Give battles notes and tags.** A saved battle needs a line of "what was I testing" or the
      comparison is archaeology a week later.

## 3. The analysis surface

- [x] **Promote the recap out of the modal.** The core purpose of the app is reached through a button in
      a 260px sticky column, opening a `size="lg"` scrollable modal
      (frontend/src/components/BattleSimulator/componentsForSimulator/RecapPanel.jsx). Give it its own
      route and full width, and keep a compact in-simulator summary for the at-a-glance case.
- [x] **Persist the recap toggles.** All nine live in component `useState` and reset every time the
      modal is opened. Move them into settings alongside `showDamageModifiers`, which already persists.
- [x] **Rework the toggle row.** Nine identical pills labelled Buffs, Luck, MAP, Thresholds with the
      explanation hidden behind hover. Group them (attribution, probability, dice detail), and show
      the current view as a preset such as "what did my debuffs do" rather than nine independent flags.
- [ ] **Add the charts from the note above.** Nothing in the app is visual today, and there is no
      charting dependency in frontend/package.json, so pick one deliberately as part of this. The
      damage split by source (own damage, damage enabled for others, neutral sources such as flanking,
      hypothetical off-guard) is exactly what section 1's provenance work makes computable.
- [x] **Add a per-battle contribution view.** The recap groups by round then by actor, so a single
      actor's total across the fight has to be assembled by eye. Add an actor-first view: total dealt,
      total enabled, total prevented, conditions applied and what each was worth.
- [ ] **Make a condition traceable end to end.** Clicking a condition should show where it came from,
      how long it stuck, every action it modified afterwards, and the running total it was worth. This
      is the "what did that Fear three rounds ago actually do" question, stated literally.
- [x] **Filter the recap.** By actor, target, condition, action, and round range. Long fights are a wall
      of indented arrow rows.
- [x] **Surface the 20 round cap.** recapStore silently drops the oldest round past 20. A long fight
      loses its early rounds, which are exactly the rounds a debuff question is usually about. Warn, or
      raise the cap and manage size properly.
- [x] **Explain suppressed percentages in place.** Percentages are hidden outside `avg` mode by design
      (RoundSummary.jsx), but the row just goes missing with no note saying why.
- [x] **Fix the crit spec attachment assumption.** `appendCritSpec` attaches to the last entry of the
      round on the assumption that prompts always resolve immediately after their action. Attach by
      action id instead of position.

## 4. Counterfactuals

- [ ] **Generalise the off-guard hypothetical.** Off-guard is the only "what if" the engine models
      (`analyzeOffGuardImpact` in backend/modules/resolveActionHelper/statsCollector.js). The goal
      calls for potential damage under debuffs generally. Turn it into a counterfactual list: without
      condition X, with condition X at value N, with flanking, with the target one step better on its
      save. Same machinery, driven by data instead of one hardcoded case.
- [ ] **Add a rewind.** There is no undo anywhere. A misclicked target can only be repaired by hand
      editing HP and conditions, and re-running a round with one change means rebuilding the state
      manually. Snapshot per action and allow stepping back, which also gives fork-from-round-N in
      section 2 for free.
- [ ] **Separate neutral sources from player-granted ones.** Flanking, aid and cover are not modelled as
      attributable sources at all, so damage they enable currently lands in the wrong bucket or
      nowhere. Needed before the contribution chart can be honest.

## 5. Simulator usability

- [ ] **Rebuild the left panel.** End Round, Settings, active character, targets, initiative, recap,
      actions and the combat log all share one fixed 260px sticky column
      (frontend/src/components/BattleSimulator/componentsForSimulator/LeftPanel.jsx), and BattleUI is a
      flat `d-flex flex-row` that does not wrap. Nothing here works on a narrow window.
- [ ] **Cut the clicks per action.** Selecting a target means entering a target mode, clicking cards,
      then leaving it. This happens several times per turn. Allow direct target clicking while an
      action is selected, and add keyboard shortcuts for the repeated path.
- [ ] **Handle large parties.** Character cards are a fixed 230px and wrap loosely; six versus six is
      unpleasant. Add a compact card mode.
- [ ] **Split the settings modal.** Dice mode sits next to automation switches, and the interaction
      between "Ignore HP changes" and "Cap overkill damage" is explained only in small print. Separate
      "how the maths is done" from "what the app does for me", and state which combination suits
      repeated experiments.
- [ ] **Rename what users see.** "Turn Commence!", "Niche prompts", "Bravado actions" are internal
      names on the surface.
- [ ] **Write empty states.** A fresh simulator, an empty recap and an empty saved battle list all say
      nothing about what to do next.

## 6. Coverage: casters, conditions, classes

The stated purpose is an in depth look at casters, and casters are the least covered part of the app.

- [ ] **Add the missing conditions.** Nineteen effect modules exist
      (backend/modules/effects/effectModules/effectModules.js). Absent: enfeebled, stupefied, drained,
      sickened, dazzled, blinded, deafened, confused, doomed, wounded, paralyzed, unconscious,
      quickened, encumbered, controlled, fascinated. Several of those are the bread and butter of the
      debuff casters this tool exists to measure. Note that actionResolution.js already lists
      `confused` and `stupefied` in `CONDITION_TRAITS` for immunity purposes while neither exists as a
      module.
- [ ] **Add concealed, hidden, undetected and cover.** Visibility is a large slice of caster and rogue
      maths and is entirely missing.
- [ ] **Handle the incapacitation trait.** Spell rank against creature level shifts the outcome one
      step. Without it, incapacitation spells report damage and durations that will not happen at the
      table. Depends on the level field in section 1.
- [ ] **Model spell rank and heightening.** Actions have no rank (backend/models/actionModel.js), so a
      heightened spell has to be rebuilt as a separate action. Comparing ranks is a core caster
      question.
- [ ] **Track resources.** Spell slots, focus points and sustain are untracked, so "was that worth the
      slot" cannot be asked. Sustain in particular is a duration the engine has no concept of.
- [ ] **Add counteract.** Dispelling and condition removal are a normal part of caster versus caster
      rounds.
- [ ] **Fill in the remaining classes.** Nine classes have features; the rest have none, so the claim
      that every class is supported at its simplest is not currently true. Audit what each missing
      class needs at minimum, which for most is one stance or one Strike rider.
- [ ] **Handle fortune and misfortune.** Roll twice take better or worse is not modelled, and several
      caster effects use it.

## 7. Onboarding

- [ ] **Say what the app is for on the homepage.** frontend/src/components/Homepage/Homepage.jsx offers
      three cards and the line "a simple calculator for tabletop RPG players", which undersells it and
      does not mention the thing that makes it worth using.
- [ ] **Ship a loadable example battle.** A prebuilt encounter with a caster, a few rounds already
      resolved and a recap worth reading demonstrates the whole point in one click, without an account.
- [ ] **Explain that saving needs an account before the user hits the wall.**
- [ ] **Bring the README's explanation in-app.** The README explains resolution modes, durations and
      attribution well; none of that reaches a user inside the app.
