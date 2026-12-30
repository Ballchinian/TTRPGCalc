# How the damage comparison works

This folder answers one question: which of two actions deals more damage on average, counting what the action sets up as well as what it deals. It rolls no dice. Every possible result is worked out and weighted by its chance.

## The fight is played several times

The fight always runs for three turns, starting with the hero who is choosing. After that first choice, everyone, the hero included, repeats their usual attacks. The versions played are:

1. **Without the hero's first turn.** This is the starting line.
2. **With the action paid for but doing nothing.** The hero still attacks with any actions left over.
3. **Once for each result that changes something**, such as a failed save that leaves an enemy frightened.

The differences between them give the three parts of the total:

- **Direct:** the damage the action deals itself
- **Leftover:** how much the second fight beats the first by
- **Set up:** how much each version of the third beats the second by, weighted by its chance

For example, an action hits half the time. A hit deals 10 damage and leaves the enemy open, which adds 4 damage from the party's later attacks. Its direct damage is 5 and its set up is 2, so with no actions left over it is worth 7.

Damage the party avoids is measured the same way, but is shown separately and never added to the total.

## What keeps it manageable

- **Only the compared action splits into separate results.** Usual attacks add their average damage, and any conditions they would cause are ignored.
- **Nobody drops during the fight.** Damage is counted but not taken off anyone's health. A second total stops at the health each enemy has left, which shows when a big hit is mostly wasted.
- **Each target is worked out alone, then added up.** This is safe because nobody drops and an attack depends only on its own target.
- **Effects that a roll can end, such as burning, count for less each turn** by their chance of having ended.

Totals within 0.05 of each other count as a tie.

## What would change the answer

`flips.ts` looks for one change that would make the other action win. It checks the number of enemies caught in an area first, then how many attacks the party makes each turn, and reports the first one that does.

## Two games, one method

`worth.ts` and `timeline.ts` know nothing about either game. `rules.ts` lists what they need to ask, and each game answers in its own folder. `pathfinder/` reuses the rules from the Battle page, so both follow the same ones. `dnd/` has its own, smaller set.
