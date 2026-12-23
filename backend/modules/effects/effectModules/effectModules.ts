import frightened from "../frightened.ts";
import grabbed from "../grabbed.ts";
import immobilized from "../immobilized.ts";
import offGuard from "../offGuard.ts";
import prone from "../prone.ts";
import restrained from "../restrained.ts";
import clumsy from "../clumsy.ts";
import fleeing from "../fleeing.ts";
import persistent from "../persistent.ts";
import stunned from "../stunned.ts";
import slowed from "../slowed.ts";
import enfeebled from "../enfeebled.ts";
import stupefied from "../stupefied.ts";
import drained from "../drained.ts";
import sickened from "../sickened.ts";
import dazzled from "../dazzled.ts";
import blinded from "../blinded.ts";
import deafened from "../deafened.ts";
import confused from "../confused.ts";
import paralyzed from "../paralyzed.ts";
import unconscious from "../unconscious.ts";
import dying from "../dying.ts";
import wounded from "../wounded.ts";
import doomed from "../doomed.ts";
import quickened from "../quickened.ts";
import encumbered from "../encumbered.ts";
import controlled from "../controlled.ts";
import fascinated from "../fascinated.ts";
import concealed from "../concealed.ts";
import hidden from "../hidden.ts";
import undetected from "../undetected.ts";
import cover from "../cover.ts";
import panache from "../panache.ts";
import rage from "../rage.ts";
import inspiredCourage from "../inspiredCourage.ts";
import arcaneCascade from "../arcaneCascade.ts";
import overdrive from "../overdrive.ts";
import devised from "../devised.ts";
import huntedPrey from "../huntedPrey.ts";
import exploitedVulnerability from "../exploitedVulnerability.ts";
import mutagen from "../mutagen.ts";
import blessedShield from "../blessedShield.ts";
import innerUpheaval from "../innerUpheaval.ts";
import bonMot from "../bonMot.ts";
import dirtyTrick from "../dirtyTrick.ts";
import type { EffectModule } from "../../../types/effect.ts";

//All registered effect definitions keyed by condition name
export const effectModules: Record<string, EffectModule> = {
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
