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

---

# PF2e rules audit

A pass over every rule the engine implements, checked against Archives of Nethys. The engine is
PF2e throughout: no PF1e mechanics or terminology anywhere. Degrees of success, MAP and the agile
-4, basic saves, the weakness-then-resistance order, counteract ranks, incapacitation for spells,
temporary HP, the condition hierarchy, all thirty condition modules, the critical specialisation
effects (including the flail and hammer saves, which are real), fortune and misfortune weighting,
and the Pathbuilder proficiency and HP maths were all checked and are correct. What follows is only where the PF2e-specific rule is wrong
or missing, ordered by how much it moves the numbers the app exists to report.

## 1. Rules that resolve wrong today

- [x] **Keen upgrades a miss into a hit.** `if (diceResult >= critThreshold) degreeOfSuccess++`
      (backend/utility/successTable.js:21) fires whatever the total was, so a 19 on a keen weapon
      turns a failure into a success. The rune reads "a critical hit on a 19 on the die as long as
      that result is a success. This property has no effect on a 19 if the result would be a
      failure." Gate the threshold branch on the total already meeting the DC; the natural 20 step
      stays unconditional. backend/utility/likelihoodTable.js:21 mirrors the same block and has a
      parity test against it, so both must change together. Separately, the keen editor field
      (backend/modules/actions/traitModules/traitModules.js:107) offers thresholds down to 15, which
      is a PF1e threat range: nothing in PF2e crits below 19, so clamp the minimum.
- [x] **Power Attack costs nothing.** PF2e Power Attack is two actions, has the flourish trait,
        (ALSO IMPORTANT TO NOTE, this is renmaed to vicious swing in remastered)
      counts as two attacks when calculating the multiple attack penalty, and adds one die of weapon
      damage (two at 10th level, three at 18th). backend/data/classFeatures.js:186-192 grants the die
      and never charges the MAP, because `newMapAttacks = Math.min(mapIndex + 1, MAX_MAP_ATTACKS)`
      (backend/modules/resolveActionHelper/formatAction.js:263) has no channel for a rider to add 2.
      Needs a `mapCost` on the rider option, carried from `injectStrikeRider` through to formatAction.
      `onlyFirstAttack: true` on the same rider is invented: Strike then Power Attack is a legal
      three-action turn, so remove it once the MAP is charged properly. Mirror the change in
      frontend/src/data/classFeatures.js:130-136. The flourish limit of one per turn is unmodelled.
- [x] **Rage is missing both of its costs.** backend/modules/effects/rage.js applies the damage and
      the temporary HP and nothing else. PF2e Rage also gives a -1 penalty to AC (add a `statModifier`
      subtracting 1 from `ac` with `fixedValue: 1`), and halves the rage damage when the weapon or
      unarmed attack is agile. The `strikeDamage` shape has no notion of halving on a trait: it needs
      a flag read in `conditionStrikeAugments`
      (backend/modules/classFeatures/classFeatureResolution.js:139).
- [x] **Tempest Surge is wrong on four counts.**
      backend/modules/classFeatures/featureActions/tempestSurge.js sets `actionCost: 1` where the
      spell is two actions; applies clumsy 1 on a failure and clumsy 2 on a critical failure where
      PF2e is clumsy 2 on any failed save; omits the 1 persistent electricity damage a failed save
      also deals; and never sets `basicSave`, so the log does not label it as one.
- [x] **Arcane Cascade hits ranged Strikes with the wrong damage type.**
      backend/modules/effects/arcaneCascade.js:10 uses `filter: "allStrikes"`, but PF2e restricts the
      stance's extra damage to melee Strikes, so it should be `[{ melee: true }]`. The damage is also
      force by default (or the damage type of the caster's most recent spell), not the weapon's
      physical type, so `damageType: "same"` should default to force. Resistances make the difference
      visible.
- [x] **Precise Strike refuses agile weapons.** The melee clause of the swashbuckler's weaponFilter
      is `{ traitsAny: ["finesse"], melee: true }` (backend/data/classFeatures.js:35). PF2e is "an
      agile or finesse melee weapon or agile or finesse unarmed attack", so an agile non-finesse
      weapon silently gets no Precise Strike and no finisher. The rogue's sneak attack filter twenty
      lines below already has this right. Fix both copies: frontend/src/data/classFeatures.js:21.
- [x] **Rascal grants panache from Tumble Through.** backend/data/classFeatures.js:14 lists
      `["Dirty Trick", "Tumble Through"]`. PF2e's Rascal style is Dirty Trick only; Tumble Through was
      the pre-remaster panache route and no current style grants it. Drop it from the style, and drop
      the Tumble Through action module if nothing else reaches it. While in the same block, Gymnast
      (line 16) is missing Reposition.
      (Just to correct, all swashbucklers gain panache from tumble through, all the options should gain it)
- [x] **Dirty Trick has no effects.** All four outcomes in
      backend/modules/classFeatures/featureActions/dirtyTrick.js carry an empty `effects` array, so
      the action does nothing but hand out panache. PF2e: critical success, the target is clumsy 1
      until it spends an Interact action to end the impediment; success, the same but it ends after 1
      round; critical failure, the actor falls prone. The in-file comment proposes off-guard, which is
      the wrong condition. The Rascal style's extra -10 circumstance penalty to Speed has no Speed
      concept to attach to, so leave that in the description.
- [x] **Ranger precision edge keys off the wrong event.** `onlyFirstAttack: true`
      (backend/data/classFeatures.js:98-104) reads `mapAttacks === 0`, meaning the first Strike
      attempt of the turn. PF2e is "the first time you hit your hunted prey in a round", so a missed
      opening Strike should not forfeit the 1d8. Needs a per-turn "has hit prey yet" flag rather than
      a MAP read. The same machinery would let `devised` and `ki-strike` be spent by the Strike that
      actually uses them rather than by position.
- [x] **Lesser cover is too generous.** backend/modules/effects/cover.js:7 applies
      `["ac", "reflex", "stealth"]` at every value. In PF2e lesser cover is +1 to AC only and is not
      even enough to Hide; only standard and greater cover reach Reflex saves against area effects and
      Stealth checks. Gate the reflex and stealth stats on a value of 2 or more.
- [x] **Pick critical specialisation ignores the striking rune.**
      backend/controllers/battleController.js:77 builds the crit spec effect from the raw `dbAction`,
      but `withStriking` does not run until
      backend/modules/resolveActionHelper/formatAction.js:235. "2 additional damage per weapon damage
      die" on a +1 striking pick therefore reads one die and gives +2 where PF2e gives +4. Either move
      crit spec injection after striking, or have the pick factory in backend/data/critSpecDefs.js:32
      add `dbAction.striking` to the die count. The axe spec passes `weaponDice` from the frontend and
      wants the same check.
- [x] **Melee versus ranged has two sources of truth.**
      backend/modules/resolveActionHelper/formatAction.js:230-236 decides Strength-to-damage and
      strHit-versus-dexHit from the `ranged` trait on the action, while every class-feature filter
      decides the same question from `RANGED_GROUPS` on the weapon group
      (backend/data/classFeatures.js:263). ImportWeaponsModal.jsx:40 adds the trait for imported
      weapons, but the weapon editor never derives it, so a hand-built weapon with group "bow" and no
      ranged trait gets Strength added to its damage and rolls strHit, while Rage correctly declines
      to apply to it. Derive `ranged` from the group inside `buildTraitProfile`, or auto-tick the
      trait in WeaponBuilder. Neither thrown (full Strength to damage on a ranged Strike) nor
      propulsive (half Strength) is modelled at all.
- [x] **Precision damage is never checked against immunity.** `applyDamageModifiers`
      (backend/modules/resolveActionHelper/actionResolution.js:7) matches on damage type only. The
      `category: "precision"` tag that sneak attack, the precision hunter's edge and Precise Strike
      all set is never read, so a creature immune to precision damage takes it in full. Add a category
      check alongside the damage-type one, and a precision entry to the immunity picker.

## 2. Missing PF2e mechanics

- [x] **deadly and fatal are stored but inert.**
      backend/modules/actions/traitModules/traitModules.js:113-131 carries each trait's die in
      `trait.data` and resolves to nothing. For a crit-damage calculator this is the largest gap:
      deadly adds an extra die of the listed size on a critical hit and that die is not doubled, and
      fatal changes the weapon's damage die to the fatal die and adds one extra die of that size on a
      critical hit. Both need a hook into the criticalSuccess outcome applied after striking and
      before the outcome multiplier. `two-hand` (a larger damage die while wielded in two hands) and
      `forceful` (+1 damage per weapon die on the second Strike of a turn, +2 on the third) are inert
      in the same way.
- [x] **Devise a Stratagem models only the damage.**
      backend/modules/classFeatures/featureActions/deviseAStratagem.js applies the Strategic Strike
      dice and nothing else. The defining mechanic is absent: roll the d20 before the Strike and use
      that result for the attack roll, substituting Intelligence for Strength or Dexterity. Also
      backend/modules/effects/devised.js uses `filter: "allStrikes"` where PF2e requires an agile or
      finesse weapon or unarmed attack.
- [x] **Ki Strike's attack bonus is never spent.** backend/modules/effects/kiStrike.js grants the +1
      status bonus through a plain `statModifier`, so it applies to every Strike that turn while the
      dice are gated to the first. Both halves should be consumed by the same Strike. The Remaster
      also renamed the spell Inner Upheaval, and the app uses Remaster naming everywhere else.
- [x] **Feint, Create a Diversion and Bon Mot apply nothing.** Their outcome blocks are empty and the
      in-file comments acknowledge it. PF2e: Feint success makes the target off-guard against the
      actor's next melee attack (critical success, against all of them until the end of the actor's
      next turn; critical failure, the actor is off-guard against it instead); Create a Diversion
      makes the actor hidden; Bon Mot success gives the target -2 status to Perception and Will saves,
      -3 on a critical success. The first two need the one-sided off-guard model that
      backend/modules/effects/hidden.js also asks for: off-guard currently belongs to a creature
      rather than to a pair of them.

## 3. Small corrections

- [x] **Initiative ties are broken by the PF1e rule.** frontend/src/store/battleStore.js sorts ties on
      the higher Perception modifier and the comment claims that mirrors PF2e. PF2e has no such rule:
      a foe tied with a PC goes first, and tied PCs choose their order among themselves. Either
      implement the side-based tie-break or correct the comment to say it is a house rule.
- [x] **Sword and spear crit spec run about a turn long.** backend/data/critSpecDefs.js:42-43 use
      `endOfNextTurn`, which is the end of the applier's next turn, for effects PF2e ends "at the
      start of your next turn". No existing duration matches, and `startOfTargetTurn` is keyed to the
      wrong creature. Add a `startOfNextTurn` duration keyed to the applier, or document the overshoot
      on the tooltip.
- [x] **Incapacitation for non-spell effects is off by one on odd levels.**
      backend/modules/actions/incapacitation.js uses `ceil(level / 2)` as a stand-in rank and compares
      `targetLevel > 2 * rank`, so a level 5 actor's ability needs a level 7 target rather than a
      level 6 one. PF2e's rule for a non-spell effect is simply that a creature of higher level than
      the effect improves its degree of success. Compare against the actor's level directly.
- [x] **Demoralize is missing its traits.** backend/modules/actions/demoralize.js has `traits: []`
      where PF2e lists auditory, concentrate, emotion, fear and mental. The frightened it applies is
      still blocked correctly by immunity, because that check runs off the condition rather than the
      action, but nothing else can match on it. Feint, Create a Diversion and Bon Mot carry partial
      lists for the same reason.
- [x] **Divine Font Heal's default is missing the flat bonus.** backend/data/classFeatures.js:171
      defaults `fontHealDice` to "2d8". A two-action Heal is 1d8 + 8 at rank 1 and grows by 1d8 + 8
      per rank. The field already parses "1d8+8", so this is a default value, not a mechanic.
- [x] **resolveItemBonus is dead code.** backend/utility/resolveItemBonus.js is referenced only by its
      own test. It sums every value in a bonus group, which would treat a potency rune plus a striking
      rune as one stacking item bonus if anything ever called it. Delete it with its test, or fix the
      semantics before use.
- [x] **Unused trait profile flags.** traitModules.js sets `heavy`, `light` and `reach` on the profile
      and nothing reads any of them. PF2e also has no heavy or light weapon trait: those are armour
      and shield terms. Either remove them from traitModules and the weapon trait picker, or demote
      them to inert catalogue names alongside the rest.
- [x] **End of round stands in for end of turn.** Persistent damage and its recovery flat check, and
      the frightened decrement, all run inside `endRound` (frontend/src/store/battleStore.js:109). In
      PF2e each of these happens at the end of the affected creature's own turn. The difference shows
      when a creature is dropped before its turn comes round, or when a condition is applied after a
      creature has already acted. Documented on the condition descriptions, but worth revisiting if
      turn-level hooks ever exist.

- Cant rename character to Loki? Is this because there is a character already named it in a test battle? Either way it causes the entire character not be able to be saved.
      (Not reproduced. The name check is roster-wide and blocks the whole save on a clash, so almost
      certainly another saved character holds the name. The error now says which one and its level;
      if it fires with no such character on the list, that is a real bug and worth reporting again.)
- [x] I tried to set acrobatics but it made all the skill boxes disapear
- [x] I want to make the estimations to the user appear up to 1 bullet point as well. Currently ~ 6 could mean 6.9
      (done for the combat log. The recap's `~N exp dmg` figures are still whole numbers: they are summed
      and charted downstream, so a decimal there is a separate change.)
- [x] When clicking the action buttons: it should remove the latest green action point if you click a green/unused action point. If you click a grey action point then it would add the earliest possible action point. This is so an action point isnt in the middle or to the right of grey squares.
- [x] When I use vicious swing, it uses one action, not two like it should. It also lets me use it on one action remaining
- [x] ![alt text](image.png) when looking at the combat log, its very difficult to tell where the rolls are coming from, its nice to know its bludgening but what dice were used to calculate the average would be nice to add as well.

- [x] Add profencencies - right now someone has to manually fill in STR Hit, I personally want to introduce a smart character builder, it will use profecencys such as expert, master, legendary, trained etc... That will determine your to hit. This will also make dex/int hit obsolute and we should replace it with Dex/int Mod. At this point it would make sense to get al the Stats of the character (str,dex,con,int,wis,cha) to decide things) This should also leak into the skills such as athletics, you can choose which each one are trained at. Your characeters int will tell you how many you're allwoeed but it will let you break that rule as this is a test simulator. With this you dont need to put a number as it will be calculated automaticly (put a way to manually edit it as a failsafe).

Everything else that uses profencies should use it and simply the calculations the user has to do and just the raw stats will be needed. I want it to be similar to pathbuilder2e.

      (Done. The sheet takes six ability modifiers and a rank per stat, and works out the two attack
      bonuses, the Intelligence one, AC, the Spell or Class DC, all three saves, Perception and every
      skill: level + rank bonus + ability, or the ability alone while untrained, which is the rank
      that does not add your level. AC caps Dexterity at the worn armour's limit and adds its item
      bonus, the DC names which ability builds it, and one weapon rank covers all three attack
      bonuses, since the sheet keeps a single melee and ranged number rather than one per weapon
      category. The totals are written into the same fields the engine has always read, so nothing
      downstream knows a builder exists.
      Any stat can be pinned and typed instead, per stat, and the value it had is put back if it is
      pinned again after being handed over, so the toggle cannot lose a number. A character saved
      before this owns nothing until a stat is handed over, so no saved sheet's numbers move.
      Both importers fill the ranks in, and a stat becomes the builder's only where a rank reproduces
      the number the export shipped: a Foundry actor's item bonuses and a Pathbuilder weapon carrying
      more than its rank stay as they were rather than being rebuilt into something smaller. An
      export with no weapon at all now gets its attack bonus from the rank instead of a 0.
      The skills page reports how many skills PF2e would let you train (class + background + INT +
      one per skill increase) and takes any number of them, as asked.
      Not modelled: HP, which no proficiency builds, so it is still typed in; a simple/martial/
      advanced split, which has nowhere to land while the sheet keeps one bonus per side; and
      ability scores, since everything here compares modifiers and str always was one.)

---

# Left undone by the audit pass

Everything above (not included the - messages) is now applied. What follows is what that pass deliberately did not model,
recorded so the next one starts from a true picture. Nothing here is broken: each is a rule the
engine declines to apply, a value nothing fills in, or a reading worth a second opinion.

## 4. Rules the engine still declines to apply

- [x] **Flourish is unlimited.** Vicious Swing charges its two attacks against the MAP now
      (backend/data/classFeatures.js, the fighter strikeRider) but nothing stops a turn taking two
      flourish actions. A once-per-turn gate would need the same per-turn ledger `spentRiders`
      already keeps on the actor, keyed by trait rather than by rider id.
      This should be gapped and a messaging telling the user why they cant use it again to avoid confusion
- [x] **Arcane Cascade always deals force.** backend/modules/effects/arcaneCascade.js defaults to
      force, which is the stance with no spell behind it. PF2e swaps the type for the damage type of
      the caster's most recent spell, and no spell history is kept. A `cascadeDamageType` config
      field on the magus would cover it without one.
      (Done. The magus names the type on the sheet, from the damage list the backend already serves;
      force remains the default. Force was missing from that list entirely, so it is added, which
      also makes a resistance to it something a creature can be given. An unrecognised word falls
      back to force rather than reaching the log. The stance still cannot follow a spell it was not
      told about: cast a different type and the sheet has to be changed to match.)
- [x] **The grip is stored, not chosen.** `two-hand` reads a Wielded field off the weapon
      (backend/modules/actions/traitModules/traitModules.js), so a bastard sword needs two entries to
      be swung both ways. PF2e picks the grip per Strike, which is what the versatile damage-type
      prompt already does at confirm time. `fatal-aim` is inert for the same reason: it is fatal only
      in two hands, and charging a one-handed shot for it would be worse than leaving it alone.
      (Done. The Wielded field is gone from the weapon editor and the grip is a One hand / Two hands
      choice in the Attack Options modal, riding the request as `grip`. `fatal-aim` is fatal only
      when that choice is Two hands, so it stops being inert. Weapons saved with the old field keep
      it: it seeds the prompt and stands as the fallback when no grip is chosen, so nobody's numbers
      move under them and the duplicate entries people built become unnecessary rather than wrong.
      Not modelled: what the other hand was doing. A two-handed grip in PF2e also puts a shield down
      and frees no hand to Grapple, and neither of those exists here, so the choice only moves dice.)
- [x] **jousting is still stored and inert.** Same shape deadly and fatal had before this pass: the
      die is collected and shown, and resolves to nothing.
      (Done. The die is added to a hit and doubles on a critical, gated on the 10 feet of movement
      the trait buys it with. Nothing has a position, so that movement is a checkbox in the Attack
      Options modal, off by default, alongside the versatile and rider choices. Mounted is not
      checked: nothing knows what a mount is, so the checkbox is the whole gate. This is the
      per-Strike prompt the grip and the range increment then reused.)
- [x] **Nothing has a position.** Forced movement is narrative in every action that deals it
      (Reposition, Shove, Tumble Through, and the club, polearm and shield crit specs), the Rascal's
      -10 circumstance penalty to Speed has no Speed to apply to, and no weapon has a range. Any of
      these needs a board first.

      (Settled without one, because a board is the wrong shape for this app: position decides which
      actions are legal and whether you are in range, not what a Strike does once made, and it would
      cost a grid plus movement plus reach plus ranges plus cover plus placement UI plus positions in
      saved battles, each its own pass. It would also compete with the VTT or table this calculator
      is meant to sit beside. What the board was actually wanted for is done instead:
        - Range increments are a per-Strike prompt: -2 for each increment past the first, out to the
          sixth, on anything ranged or thrown. No distance is known, so the shot's increment is the
          attacker's answer, the same way the grip and the jousting movement are.
        - Speed is a real stat on the sheet, so encumbered takes its 10 feet off it and the Rascal's
          Dirty Trick now applies its own -10 circumstance penalty as a `dirty-trick` effect. Both
          land on the number rather than shortening a move, since nothing spends Speed.
        - Forced movement stays narrative. Shove, Reposition, Tumble Through and the club, polearm
          and shield crit specs already say what happened, and that is the whole of what a board
          would add to them.
      Still absent, and deliberately: reach, a weapon's actual range in feet, and anything that has
      to know how far apart two creatures are.)
- [x] **hidden still does not make anyone off-guard.** The one-sided model a Feint uses (`against` on
      the stored condition, read in statResolution) is what backend/modules/effects/hidden.js was
      waiting for, but nothing knows who the observers are, so the off-guard half stays a manual tick.
      (Done. Who can see you is an "Unseen by" list on the condition itself, ticked per creature when
      hidden, undetected or concealed is applied. Naming nobody means nobody can see you, which is
      what ticking the condition on its own has always meant, so the default reading is unchanged.
      The list narrows both halves: only the named creatures roll the DC 11 flat check, and only they
      are off-guard to you. The off-guard belongs to the pair rather than to either creature, so it
      is derived for the roll and stripped again before anything is stored: nothing settles on the
      target's card, and a real off-guard applied by the same action still lands.)
- [x] **Two conditions have to be taken off by hand.** Create a Diversion's `hidden` outlives the
      first obvious action, and Bon Mot's penalty has no Retort to end it and no encounter clock to
      run out on. Neither has a single event to hang on the way a Strike is: `hidden` waits on "the
      next obvious action", which is every action bar a few, and Bon Mot waits on a minute passing.
      The `hidden` one is now worth more than it was: it carries the off-guard it grants, so leaving
      it on overstates the next few rolls rather than only the flat check.
      (Done, both. The diversion's hidden now has PF2e's two ends rather than neither: the outer one
      is `currentTurn`, cleared when the diverter's turn ends, and the inner one is a new
      `endsOnObviousAction` field the action pins to the condition. "Anything other than Step, Hide
      or Sneak" needed no allow-list in the end, because none of those three is an action this app
      resolves: every action it can resolve is the obvious one. resolveTurn reads the flagged
      instance ids off the actor before the action goes to the server and drops exactly those
      afterwards, so the diversion does not end the hidden it just applied. The same pass gave that
      hidden `against: "opponent"`, so it faces the creature that was diverted rather than the whole
      room, and made `endTurn` clear `currentTurn` conditions at all, which nothing on the initiative
      path was doing.
      Bon Mot's minute is ten six-second rounds, which the `rounds` duration already counts, so the
      penalty now runs out on its own. Retort is a new global action beside Escape and Stand, since
      anyone can be quipped at: a single action, Diplomacy against the quipper's Will DC, aimed at
      the quipper because that is whose DC it reads, removing the penalty from the retorter on a
      success. Only the success degrees do anything, PF2e naming no cost for a failed retort.
      Not modelled: the retort's once-per-Bon-Mot limit, and a second diversion in the same turn
      refreshes the first hidden rather than replacing it, so it leaves with the action instead.
      One ordering edge: resolveTurn spends the actions before the action's own effects land, so a
      diversion taken with the last action of a turn auto-advances past the turn end that should
      have cleared its hidden, and it survives to the next boundary. Only reachable with action
      costs switched on, and only for a diversion that PF2e makes pointless anyway.)
      (`devised` is done: it carries `consumedByStrike` now, so the dice, the Intelligence
      substitution and the pre-rolled d20 all leave with the Strike that used them, hit or miss, and
      a Strike the weapon filter rejects spends nothing. Its duration is `currentTurn` rather than
      manual, because PF2e gives the stratagem to a Strike "later this round".)
- [x] **End of round still stands in for end of turn.** Persistent damage, its recovery flat check
      and the frightened decrement all run once for everyone in `endRound`
      (frontend/src/store/battleStore.js). Both conditions now say so in their descriptions, which is
      all the last pass set out to do. `selectTarget` already runs at the start of a creature's turn
      and expires durations there, so the hook exists: what is missing is carrying damage through it,
      and deciding how the recap attributes a tick that no longer belongs to a round.
      (Done. "Next turn" ends the turn of the combatant it is leaving: `endTurn` runs the persistent
      damage, its recovery flat check and the step-down of frightened and clumsy on that one
      creature, and stamps it with the round. `endRound` keeps the same work but skips anyone
      carrying this round's stamp, so it now only sweeps up creatures the order never reached: a
      fight run with no initiative rolled, a turn clicked straight past, or a creature added after
      the roll. Both conditions' descriptions, the guide, the settings copy and the readme say so.
      Stepping back up the order and advancing again does not tick the same turn twice, and a turn
      advance that will cost someone health is now snapshotted for the rewind panel.
      The recap question answered itself: persistent ticks were never written to the recap, only to
      the flat-check notification, so nothing needed reattributing. Not moved: actions still come
      back for everyone at the round end rather than at the start of each creature's turn, and
      switching the active actor by hand does not end a turn, because a card click should not be
      able to deal damage.)

## 5. Values nothing fills in 
- [x] **INT Hit is only ever typed in.** The new attributes field the Devise a Stratagem substitution
      reads is derived by neither importer (frontend/src/utils/pathbuilderImport.js,
      frontend/src/utils/foundryImport.js), both of which work strHit and dexHit out from level and
      proficiency. An imported investigator sits at 0, and 0 never beats the stat it would replace, so
      the substitution silently never fires until someone notices the field.
- [x] **The precision immunity name lives on one side.** frontend/src/data/damageCategories.js adds
      Precision to the immunity picker, while the resolver matches the word in
      `applyDamageModifiers`. Every other damage name reaches the frontend from
      backend/data/damageTypes.js through /actions/damageTypes, so this one can drift.

## 6. Readings worth a second opinion

- [ ] **fatal doubles, deadly does not.** Deadly says outright that its die is rolled after the
      doubling, so it carries multiplier 1. Fatal says nothing of the kind, so its extra die was
      treated as part of the damage that doubles. That is the common reading, but it is a reading, and
      it is the difference between a crit and a much larger crit.
- [ ] **Avg mode spends a once-per-turn rider on the likeliest hit.** The ranger's precision edge is
      spent by the Strike that lands, which luck resolves exactly. Avg has no discrete hit, so it
      spends the rider when the most likely outcome is one, matching how avg already picks which
      conditions to apply. Spreading the die's expected value across the attacks by the chance each is
      the first to land would be truer, and is a change to the avg maths rather than to a gate.
- [ ] **A pre-rolled d20 only exists in luck mode.** Devise a Stratagem rolls its die and the next
      Strike reads it. Avg reports the whole distribution and choose picks an outcome, so neither has
      a die to hold, and in both the stratagem shows only as its dice and its substitution.
