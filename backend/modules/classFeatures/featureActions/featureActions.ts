import rage from "./rage.ts";
import dirtyTrick from "./dirtyTrick.ts";
import tumbleThrough from "./tumbleThrough.ts";
import shove from "./shove.ts";
import reposition from "./reposition.ts";
import feint from "./feint.ts";
import createADiversion from "./createADiversion.ts";
import bonMot from "./bonMot.ts";
import perform from "./perform.ts";
import exploitVulnerability from "./exploitVulnerability.ts";
import huntPrey from "./huntPrey.ts";
import deviseAStratagem from "./deviseAStratagem.ts";
import overdrive from "./overdrive.ts";
import arcaneCascade from "./arcaneCascade.ts";
import courageousAnthem from "./courageousAnthem.ts";
import drinkAMutagen from "./drinkAMutagen.ts";
import layOnHands from "./layOnHands.ts";
import divineFontHeal from "./divineFontHeal.ts";
import tempestSurge from "./tempestSurge.ts";
import elementalBlast from "./elementalBlast.ts";
import innerUpheaval from "./innerUpheaval.ts";
import type { ActionTemplate } from "../../../types/action.ts";

export const featureActions: Record<string, ActionTemplate> = {
    Rage: rage,
    "Dirty Trick": dirtyTrick,
    "Tumble Through": tumbleThrough,
    Shove: shove,
    Reposition: reposition,
    Feint: feint,
    "Create a Diversion": createADiversion,
    "Bon Mot": bonMot,
    Perform: perform,
    "Exploit Vulnerability": exploitVulnerability,
    "Hunt Prey": huntPrey,
    "Devise a Stratagem": deviseAStratagem,
    Overdrive: overdrive,
    "Arcane Cascade": arcaneCascade,
    "Courageous Anthem": courageousAnthem,
    "Drink a Mutagen": drinkAMutagen,
    "Lay on Hands": layOnHands,
    "Divine Font Heal": divineFontHeal,
    "Tempest Surge": tempestSurge,
    "Elemental Blast": elementalBlast,
    "Inner Upheaval": innerUpheaval,
};
