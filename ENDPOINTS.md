# API Endpoints

This document describes the TTRPG Combat Calculator backend API. All routes are prefixed with `/api`.

## Authentication

Endpoints marked with 🔒 require a **Bearer access token** in the `Authorization` header.

The token is obtained from `/api/auth/login` and refreshed via `/api/auth/refresh`. The authentication and session routes additionally rely on an httpOnly **refresh-token cookie**. Authentication and import routes are rate limited.

---

# Authentication & Session

## POST `/api/auth/register`

Create a new account.

### Input

* Name
* Email
* Password (8-128 characters)

### Returns

* The created user (id, name, email)

---

## POST `/api/auth/login`

Authenticate with email and password.

### Returns

* Access token
* User (name, email)
* Sets the httpOnly refresh-token cookie

### Notes

* Accounts created via a social provider (no password) are rejected here and must use their provider's sign-in.

---

## POST `/api/auth/google`

Sign in with Google. The client obtains a Google ID token (via the Google Identity button) and posts it here.

### Input

* `credential`: the Google ID token (JWT)

### Effects

* Verifies the token's signature, audience (`GOOGLE_CLIENT_ID`), and expiry.
* Requires a Google-verified email; links to an existing account with the same email, or creates a new one.

### Returns

* Access token
* User (name, email)
* Sets the httpOnly refresh-token cookie

### Notes

* Rate limited. The client `VITE_GOOGLE_CLIENT_ID` and the server `GOOGLE_CLIENT_ID` must be the same OAuth web client ID.

---

## POST `/api/auth/facebook`

Sign in with Facebook. The client obtains a Facebook user access token (via the Facebook JS SDK) and posts it here.

### Input

* `access_token`: the Facebook user access token

### Effects

* Validates the token against the app (`debug_token`) and reads the profile (Graph `/me`).
* Requires an email from Facebook; links to an existing account with the same email, or creates a new one.

### Returns

* Access token
* User (name, email)
* Sets the httpOnly refresh-token cookie

### Notes

* Rate limited. Requires `FACEBOOK_APP_ID` + `FACEBOOK_APP_SECRET` on the server and `VITE_FACEBOOK_APP_ID` on the client.

---

## POST `/api/auth/refresh`

Exchange the refresh-token cookie for a new access token.

### Effects

* Rotates the refresh token
* Returns a fresh access token

---

## POST `/api/auth/logout`

Invalidate the current session.

### Effects

* Clears the server-side refresh token
* Clears the refresh-token cookie

---

## POST `/api/auth/request-reset-password`

Request a password-reset email.

### Input

* Email

### Notes

* Always returns success, even when the email is unknown, to prevent account enumeration.
* The reset link contains a single-use token that expires in one hour.

---

## POST `/api/auth/confirm-reset-password`

Complete a password reset.

### Input

* Reset token
* New password (8-128 characters)

### Effects

* Updates the password
* Invalidates all active sessions

---

# Characters 🔒

## GET `/api/characters`

Retrieve all characters owned by the current user.

---

## POST `/api/characters`

Create a character.

### Input

* Name, level, stats, resistances, weaknesses, immunities, class option
* Optional builder block: proficiency ranks, the DC's ability, the worn armour's bonus and Dex cap,
  and which stats the builder works out rather than reading as typed
* Optional spellcasting resources (focus points and spell slots per rank)
* Optional portrait image URL (must be a Cloudinary URL)

---

## PUT `/api/characters/:id`

Update a character owned by the current user.

---

## DELETE `/api/characters/:id`

Delete a character owned by the current user.

---

## POST `/api/characters/upload`

Upload a character portrait.

### Input

* An image file (`image` field, JPEG or PNG, up to 5 MB)

### Returns

* The hosted Cloudinary image URL

---

# Actions - Weapons & Spells 🔒

## GET `/api/actions`

Retrieve the current user's actions.

### Returns

* Weapons
* Spells

---

## POST `/api/actions`

Create a weapon or spell.

---

## PUT `/api/actions/:id`

Update an action owned by the current user.

---

## DELETE `/api/actions/:id`

Delete an action owned by the current user.

---

# Game Data 🔒

Static reference data used to build characters and actions. Served under the actions router.

## GET `/api/actions/globalActions`

Global actions available to every character (Grapple, Trip, Demoralize, Stand, Escape, Retort).

---

## GET `/api/actions/featureActions`

Actions granted by class features and styles (Rage, Dirty Trick, Hunt Prey, and so on).

---

## GET `/api/actions/classFeatures`

The class registry the resolver reads: labels, granted actions, styles, config fields and strike riders.

### Notes

* The frontend keeps a hand-copy for the character sheet and the rider modal, and the two are held
  together by `frontend/src/data/classFeatures.test.js`. The plan editor reads this one only, so it
  cannot grow a third opinion about which options a step may carry.

## GET `/api/actions/effects`

All built-in conditions and effects, with their levels, default durations, and descriptions, plus
the flat checks a condition forces on the creature's own actions or on whoever targets it.

---

## GET `/api/actions/globalOffGuardEffects`

The set of conditions that impose off-guard.

---

## GET `/api/actions/traitModules`

Weapon and spell trait definitions (label, render data, and effects).

---

## GET `/api/actions/damageTypes`

The list of supported damage types.

---

## GET `/api/actions/damageCategories`

Damage categories a creature can be immune to (precision). Not damage types: nothing deals them as a
type, and only immunity applies, never resistance.

---

# Battle Resolution 🔒

## POST `/api/battles`

Resolve a single action against one or more targets.

### Input

* Active actor
* Target characters (up to 20)
* Action (a global action key, or a weapon/spell referenced by id)
* Dice mode (`avg`, `luck`, or `choose`)
* Offensive and defensive bonuses
* Optional critical-specialization group, strike rider, and versatile damage type
* Optional `movedBeforeStrike`, the attacker's answer to whether the Strike followed 10 feet of movement (jousting)
* Optional `grip` (`one` or `two`), the hands the Strike is made with (two-hand and fatal-aim)
* Optional `rangeIncrement` (1 to 6), which increment a ranged or thrown Strike is taken at
* Optional cast rank for a spell, which is clamped to the spell's own rank and to 10th

### Returns

* The updated active actor
* The updated target characters
* A formatted combat log
* Per-target action statistics
* Pending outcomes (in `choose` mode)

### Notes

* The action is refetched from the database by id and owner, so client-supplied action payloads cannot reach the resolver.
* Bonus values are clamped, and feature/style actions are gated by the actor's class.

---

# Saved Battles 🔒

A user may keep up to 30 saved battles.

## POST `/api/plans/options`

What a plan line may legally carry, for one character in one state.

### Input

* `characterId`, a character belonging to the requester
* `state`, optional: the conditions up, the actions left, MAP so far, the riders already spent this
  turn, the resource pool, and whether critical specialization is on

### Returns

* Every weapon and spell the requester owns, plus the global actions and the ones this character's
  class grants
* For each: whether it is legal now, what it costs, and if refused, a code and the reason
* For each: the confirm-time questions that apply, with their options and defaults

### Notes

* A refused action is returned marked rather than hidden, so the editor can grey the row and say why.
* The verdict comes from the same `modules/encounter/legality.js` the loop fires against, so a line
  the editor allows is a line the simulator will take.

## POST `/api/plans/run`

Run a scenario as many times as it asks for, and report what came back.

### Input

* `scenarioId`, a stored scenario belonging to the requester, or `scenario`, an unsaved draft in the
  same shape
* `keepRun`, optional: the index of one run to hand back whole, for looking at a single fight

### Returns

* `premises`: the seed, run count, round cap, out rule, initiative mode, declared assumptions, the
  pinned lines, how many runs actually finished, and the rules that are not modelled
* `outcomes`: counts of `heroesWin`, `foesWin`, `mutualDefeat` and `unfinished`, against a stated total
* `rounds`: median, mean with an interval on it, percentiles and a histogram, over the fights that
  finished
* `byActor`: per slot, damage dealt capped and raw, damage taken, and the number of runs that creature
  went down in
* `lines`: one row per line in every plan, with how often it fired, in how many runs, how often it was
  passed over and why, and what its rolls came to
* `conditions`: what landed, counted in runs as well as in applications
* `assumptionsHeld`: what the board actually did, against what was declared
* `run`: the whole record of the run named by `keepRun`, or null

### Notes

* Ids, never payloads: the characters and actions are fetched here under the requester's own scope,
  the same scope the live resolver refetches under, and one read serves the whole batch.
* The caps are reported rather than clamped. A scenario asking for 5000 runs is refused with the
  reason, because a run silently cut to 2000 is a different answer with nothing on it to say so.
* Runs are independent, so a batch that hits its wall-clock budget returns the runs that finished and
  says how many were asked for. That is a smaller sample, not a wrong one.
* Rate limited separately from the rest: a thousand fights is the most expensive thing the app will do
  on one request.
* Damage taken is censored at a creature's own hit points, so it is always read beside `downedIn`.

## POST `/api/plans/draft`

Turn a played fight into a draft priority list for one character.

This is where the app's plans come from and it is the editor's front door. Authoring twelve lines from
a blank pane is the forty five minutes that makes the whole mode a cul-de-sac; being handed a list off
a fight already played is the ninety seconds that does not.

### Input

* `characterId`, one of the requester's own
* `takes`: the recorder's log of the fight, whole. The ones this character did not take are ignored,
  because they are somebody else's plan.

### Returns

* `plan`: the drafted lines, each carrying the state gate that explains why it fired, in the order the
  actions were first taken
* `notes`: what the drafter declined to decide, attached to the line it is about
* `of`: how many of the recorded actions were this character's, so a draft off two of them says so
* `problems`: what the validator makes of the result, reported rather than refused
* `draft: true`, because a draft presented as a recording invites the misreading that a run will
  reproduce the fight

### Notes

* It drafts, it does not record. Each distinct action becomes one line with the gate derived from what
  that action does (Rage becomes "if not already raging", Demoralize becomes "if the target is not
  already frightened"), and a `roundIs` clause only where nothing about the state explains the timing.
  A sequence cannot survive a thousand divergent runs, so what is kept is the set of things done and
  the reasons behind them, never their positions.
* `once` and targeting are offered in `notes` rather than applied. A `once` flag guessed wrong silently
  changes what the plan means, and one fight against one creature says nothing about who you would have
  picked with two.

## POST `/api/plans/replay`

Run a plan once against the fight it was recorded from, with the dice pinned to what that fight rolled,
and report every step where the two disagree.

This is a validation tool rather than an authoring model. A recording is a sequence and a plan is a
priority list, so a plan that replays perfectly describes one fight faithfully; whether it describes any
others is what `/run` is for.

### Input

* `scenarioId`, a stored scenario belonging to the requester, or `scenario`, an unsaved draft
* `takes`: what the recorder wrote down as the fight was played, in order. Each carries the round, the
  acting character's id, the action's name and type, the answers given at confirm time, the bonuses in
  force, who was targeted, and the degree each target's roll came to.

### Returns

* `complete`: the plan did what the fight did, every step of it, and stopped where the fight stopped
* `decisionsMatched`: every step the two fights share is the same decision, which is the claim worth
  acting on, with `decisionDivergedAt` naming the first step that is not
* `of` and `took`: how many actions were recorded, and how many the replay took
* `steps`: one row per step, with what the recording holds, what the replay did, and on a divergence a
  `kind` (`actor`, `action`, `answers`, `targets`, `missing`, `extra`) and a sentence saying which
* `drafted`: the slots whose plan was drafted from this recording rather than authored
* `notes`: the drafter's own, which are things it declined to decide
* `caveats`: what would make a divergence untrustworthy rather than informative
* `run`: what the replayed fight came to, which is reported and not compared

### Notes

* Only the degrees are pinned, never the damage. A recording keeps what a roll came to and nobody
  writes down the die behind it, so a pinned step is applied at its degree with average damage: the
  replayed fight drifts in hit points and can end a step early or late. That is why the tail of a diff
  is separated from its decisions.
* Initiative is held to the order the recording acted in, and the round cap is raised to fit it. An
  order rolled fresh would report a whole fight as divergent for a reason that is not the plan.
* A slot whose plan is empty has one drafted from what that creature did, which is the case this exists
  for. A slot that already carries a plan is the thing under test and is left alone.
* Refused, with the whole list, when the recording cannot be lined up with the scenario: a creature in
  it that is not in the scenario, or two slots holding the same character sheet, where nothing can say
  which of them acted.
* One fight rather than a thousand, so it is not held to the run limiter.

## GET `/api/plans/scenarios`

Every scenario the requester owns, as metadata: name, notes, seed, schema version and when it changed.
The plans themselves are not loaded, so a scenario can be identified from the list without them.

## POST `/api/plans/scenarios`

Create a scenario: the matchup a run is of, addressed by slot rather than by character.

### Input

* `name`, and optional `notes`
* `seed`, `runs`, `roundCap`, `outRule` (`zeroHP` or `dying`)
* `heroes` and `foes`, each a slot of `{ id, label, characterId, plan }`
* `assumptions`: per slot, the chance of flanking, of spending an action moving, of being in reach,
  the range increment shot at, and how many an area spell catches

### Returns

* The stored scenario, normalised

### Notes

* Refused with the whole list of what is wrong rather than the first thing found, under `problems`.
* Action names are not checked here, because an editor mid-edit may reference a weapon that has not
  been built yet. A run checks them.
* At most 50 scenarios per user; the run count and round cap are capped server-side.

## GET `/api/plans/scenarios/:id`

One scenario, with its plans.

## PUT `/api/plans/scenarios/:id`

Replace a scenario. Same input, same validation.

## DELETE `/api/plans/scenarios/:id`

## GET `/api/saved-battles`

List the user's saved battles (metadata only: name, notes, tags and timestamps).

---

## POST `/api/saved-battles`

Save the current battle.

### Input

* Name
* Battle data (parties and recap history)
* Notes: optional, what the run was testing
* Tags: optional, lowercased, deduplicated and capped at 10

### Notes

* Rejected once the saved-battle limit is reached (`MAX_SAVED_BATTLES`, currently 30).

---

## GET `/api/saved-battles/:id`

Load a saved battle, including its full data.

---

## PUT `/api/saved-battles/:id`

Overwrite an existing saved battle without consuming another slot.

### Input

Every field is optional and only what is sent is written, so notes and tags can be edited without
resending (and so without rewriting) the recorded fight.

* Name
* Battle data
* Notes
* Tags

---

## POST `/api/saved-battles/:id/share`

Turn on the read-only public view and return its token. Sharing an already shared battle returns the
same token, so a link already handed out keeps working.

---

## DELETE `/api/saved-battles/:id/share`

Revoke the share link. Any link already handed out stops resolving.

---

## DELETE `/api/saved-battles/:id`

Delete a saved battle.

---

# Shared Battles

The one unauthenticated area: a share link has to open for someone with no account, so the token in
the path is the whole credential.

## GET `/api/shared-battles/:token`

Read a battle that has been shared. Returns its name, notes, tags and snapshot only, never the owner.

### Notes

* 404 once the owner revokes the link.

---

# Import 🔒

## GET `/api/import/pathbuilder/:code`

Fetch a Pathbuilder 2e character export by its numeric code.

### Notes

* A server side proxy is needed because Pathbuilder sends no CORS headers.
* The code is validated as a 4-8 digit number; the upstream host is fixed.
* If the proxy fails, the frontend falls back to pasting the exported JSON.
* Rate limited.
