# TTRPG Combat Calculator

Playing Pathfinder, you often have to pick between hurting an enemy now and weakening it so that everyone else hits harder. This app tells you which one deals more damage on average. It can also play the whole fight out turn by turn and keep track of the rules for you.

**[Try it at ttrpgcalc.netlify.app](https://ttrpgcalc.netlify.app/)**. It opens on an example fight, and comparing actions needs no account.

![The front page. Fireball deals 26.1 more damage than Fear, 34.1 against 8.0, with a breakdown of where each total comes from.](docs/is-it-worth-it.png)

## Features

- **Compare.** Pick two actions and see which deals more damage, and why. It can also use the 2024 Dungeons & Dragons rules, with ready-made fighters. The rest of the app is for Pathfinder.
- **Battle.** Play a fight between two sides, with damage, conditions and turn order worked out for you.
- **Characters.** Make a character, or import one from Pathbuilder 2e or Foundry.
- **Weapons and spells.** Pick from a ready-made list, or make your own.
- **[Guide](https://ttrpgcalc.netlify.app/guide).** A short page on what is counted and how conditions work.

## Findings

**A spell that deals no damage still has a damage number.** In the fight pictured above, Fear does no damage of its own. It frightens the enemy, so the party's next attacks land more often and harder, and that adds 8.0 damage over three turns. Fireball still wins, by 26.1 when it catches both enemies and by 11.4 when it catches one. The answer also says how many attacks Fear would have to help to catch up.

**The bigger number is not always the better choice.** In one test, a spell aimed at one enemy averages 18.5 damage and a weaker one that hits two averages 11.1. When each enemy has only 10 hit points left, most of the big hit's advantage is wasted and the weaker spell comes out ahead. The app says when this changes the answer.

**Two causes can give the same condition.** An enemy that is both knocked down and grabbed is easier to hit for two separate reasons. With a simple on or off, ending one reason would wrongly end both. So the app remembers every cause, and the condition goes only when the last one does.

**Undo is better forgotten.** The first idea was to save every undo step, so it would survive closing the page. Each step holds a copy of the whole battle, so 25 steps would have made the largest thing the app stores 25 times bigger. Undo is for fixing a misclick a moment later, so it now lasts only while the page is open.

## Tech stack

- **TypeScript** for all of the app's code
- **React**, **Bootstrap** and **Zustand** for the pages, their look, and keeping track of the battle
- **Node.js** and **Express** for the server, which works out every action in a battle
- **MongoDB** for saved accounts, characters, weapons and spells
- **Cloudinary** for character portraits
- **Vitest** and Node's own test runner for the tests

## What I learnt

This was my first big project. The main challenge was handling so many forms, and making sure the data was in the right shape to send to the backend.

A lot of the calculations were initially tracked through tables instead of formulas. The first version of the backend was also a nightmare to work with. Its functions were far too large, and the code became quite unreadable. It was a tangled mess of logic, which meant longer and longer parameter lists.

If I started again, I would write smaller functions, each built for one purpose. I would use TypeScript from the start, or at least keep better track of the shape of variables and of the data going in and out of API calls. I would also have a better convention for naming files and functions.

## Credits

The rules are those of Pathfinder Second Edition, published by Paizo.

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
