import type { Dice } from "../../../backend/utility/diceUtils.ts";

type ParsedDice = (Dice & { errors?: undefined }) | { errors: { dmgDieNumbers: string } };

const VALID_DICE = new Set([4, 6, 8, 10, 12, 20]);
const DICE = /^(\d+)d(\d+)(?:\+(\d+)d(\d+))?(?:([+-])(\d+))?$/i;

const problem = (dmgDieNumbers: string) => ({ errors: { dmgDieNumbers } });

function parseDmgDie(text: string | null | undefined): ParsedDice {
    const match = (text || "").trim().match(DICE);
    if (!match) return problem("Invalid format. Use XdY, XdY+Z, XdY+AdB, or XdY+AdB+Z (e.g. 2d6+1d4+3)");

    const [numRolled = 0, diceRolled = 0, bonusRolled = 0, bonusDie = 0] = match.slice(1, 5).map(Number);
    const isValid = (count: number, die: number) => count > 0 && VALID_DICE.has(die);
    const hasBonus = match[3] !== undefined;
    if (!isValid(numRolled, diceRolled) || (hasBonus && !isValid(bonusRolled, bonusDie))) {
        return problem("Use valid dice: d4, d6, d8, d10, d12, or d20");
    }

    const modifier = match[6] ? Number(`${match[5]}${match[6]}`) : 0;
    return { numRolled, diceRolled, modifier, ...(hasBonus && { bonusDice: { numRolled: bonusRolled, diceRolled: bonusDie } }) };
}

export default parseDmgDie;
