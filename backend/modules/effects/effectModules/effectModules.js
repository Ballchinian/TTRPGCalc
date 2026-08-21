import frightened from "../frightened.js";
import grabbed from "../grabbed.js";
import immobilized from "../immobilized.js";
import offGuard from "../offGuard.js";
import prone from "../prone.js";
import restrained from "../restrained.js";
import clumsy from "../clumsy.js";
import fleeing from "../fleeing.js";
import persistent from "../persistent.js";
import stunned from "../stunned.js";
import slowed from "../slowed.js";
import enfeebled from "../enfeebled.js";
import stupefied from "../stupefied.js";
import drained from "../drained.js";
import sickened from "../sickened.js";
import dazzled from "../dazzled.js";
import blinded from "../blinded.js";
import deafened from "../deafened.js";
import confused from "../confused.js";
import paralyzed from "../paralyzed.js";
import unconscious from "../unconscious.js";
import dying from "../dying.js";
import wounded from "../wounded.js";
import doomed from "../doomed.js";
import quickened from "../quickened.js";
import encumbered from "../encumbered.js";
import controlled from "../controlled.js";
import fascinated from "../fascinated.js";
import concealed from "../concealed.js";
import hidden from "../hidden.js";
import undetected from "../undetected.js";
import cover from "../cover.js";
import panache from "../panache.js";
import rage from "../rage.js";
import inspiredCourage from "../inspiredCourage.js";
import arcaneCascade from "../arcaneCascade.js";
import overdrive from "../overdrive.js";
import devised from "../devised.js";
import huntedPrey from "../huntedPrey.js";
import exploitedVulnerability from "../exploitedVulnerability.js";
import mutagen from "../mutagen.js";
import blessedShield from "../blessedShield.js";
import innerUpheaval from "../innerUpheaval.js";
import bonMot from "../bonMot.js";
import dirtyTrick from "../dirtyTrick.js";

//All registered effect definitions keyed by condition name
export const effectModules = {
    frightened,
    grabbed,
    immobilized,
    "off-guard": offGuard,
    prone,
    restrained,
    clumsy,
    fleeing,
    persistent,
    stunned,
    slowed,
    enfeebled,
    stupefied,
    drained,
    sickened,
    dazzled,
    blinded,
    deafened,
    confused,
    paralyzed,
    unconscious,
    dying,
    wounded,
    doomed,
    quickened,
    encumbered,
    controlled,
    fascinated,
    //Visibility and cover: these gate whoever targets the creature rather than what it can do
    concealed,
    hidden,
    undetected,
    cover,
    panache,
    //Class effects/stances (category: "effect"/"stance") - drive Strike augments via injectStrikeAugments
    rage,
    "inspired-courage": inspiredCourage,
    "arcane-cascade": arcaneCascade,
    overdrive,
    devised,
    "hunted-prey": huntedPrey,
    "exploited-vulnerability": exploitedVulnerability,
    mutagen,
    "blessed-shield": blessedShield,
    "inner-upheaval": innerUpheaval,
    "bon-mot": bonMot,
    "dirty-trick": dirtyTrick,
};

export const offGuardEffects = Object.values(effectModules)
    .filter(e => e.offGuard === true)
    .map(e => e.name.toLowerCase());
