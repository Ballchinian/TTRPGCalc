import { CardBody, Card, Button, Row, Col, OverlayTrigger, Tooltip } from "react-bootstrap";
import Form from "react-bootstrap/Form";
import { useState, useEffect, useRef } from "react";
import "./CharacterDesign.css";
import CharacterSkills from "./CharacterSkills/CharacterSkills";
import { DamageModifiers } from "./DamageModifiers";
import { SpellResources } from "./SpellResources";
import ImportWeaponsModal from "./ImportWeaponsModal";
import ImageCropModal from "./ImageCropModal";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import newCharacterPicture from "../../images/characterImages/blank character.png";
import { apiFetch } from '../../auth';
import { BACKEND_BASE_URL } from "../../config";
import { useGameDataStore } from '../../store/gameDataStore';
import { useBattleStore } from '../../store/battleStore';
import { CLASS_FEATURES, getFeatureConfigFields, featureFocusPoints } from '../../data/classFeatures';
import parseDmgDie from '../ActionBuilder/utill/parseDmgDie';
import DerivedStatRow from './DerivedStatRow';
import {
    ABILITIES, ABILITY_LABELS, DERIVED_STATS, PROFICIENCY_RANKS, deriveStats,
    emptyProficiencies, defaultArmour, NO_DEX_CAP,
} from '../../utils/proficiency';

//The Speed most PF2e ancestries walk at; the sheet starts here rather than at an immobile 0
const DEFAULT_SPEED = 25;

//A dmgDie config field stores {numRolled,diceRolled} but the form edits an "XdY" string
const dmgDieToString = (d) => (d && d.numRolled ? `${d.numRolled}d${d.diceRolled}` : "");

/*
    What a select config field offers. optionsFrom names one of the lists the app fetches on mount,
    so the choices are the backend's own and cannot drift; the field's default is kept in the list
    even before that fetch lands, or the form would show an empty box over a stored value.
*/
const configFieldOptions = (field, lists) => {
    const from = lists[field.optionsFrom] ?? [];
    const options = from.length > 0 ? from : (field.default ? [field.default] : []);
    return options.some(o => o === field.default) || !field.default ? options : [field.default, ...options];
};

/*
    The builder's own values off a saved sheet. A sheet saved before the builder existed carries
    none, which reads as "the builder owns nothing": every stat it could work out stays exactly as
    typed until the user hands one over, so no saved character's numbers move on a visit.
*/
const loadBuilder = (stored) => ({
    proficiencies: { ...emptyProficiencies(), ...(stored?.proficiencies ?? {}) },
    dcAbility: stored?.dcAbility ?? "cha",
    armour: { ...defaultArmour(), ...(stored?.armour ?? {}) },
    derivedStats: (stored?.derivedStats ?? []).filter(name => name in DERIVED_STATS),
});

//Build the form's class-config from a feature id + stored config (defaults when missing)
const buildClassConfig = (featureId, stored = {}) => {
    const cfg = {};
    getFeatureConfigFields(featureId).forEach(f => {
        const v = stored[f.key];
        cfg[f.key] = f.type === "dmgDie"
            ? (v ? dmgDieToString(v) : (f.default ?? ""))
            : (f.type === "text" || f.type === "select")
                ? (v ?? f.default ?? "")
                : (v ?? f.default ?? 0);
    });
    return cfg;
};

//Human-readable overrides for stats whose names don't read well from camelCase
const STAT_LABELS = {
    ac: "AC", dc: "Spell / Class DC", health: "Health",
    str: "STR Mod", strHit: "Melee attack", dexHit: "Ranged attack", intHit: "INT attack",
    speed: "Speed (ft)",
};

const STAT_TOOLTIPS = {
    str: "Your Strength modifier (enter 3 for +3, not the 16 it came from). Melee Strikes add it to their damage, and it builds your melee attack bonus.",
    strHit: "Your total melee attack bonus, compared against the target's AC. Built from level + attack proficiency + STR; pin it to type a value the build cannot reach.",
    dexHit: "Your total ranged attack bonus, compared against the target's AC. Also used for finesse weapons when it beats the melee one.",
    intHit: "Investigators only: the same attack bonus with Intelligence substituted in, used on a Strike after Devise a Stratagem.",
    speed: "Your land Speed in feet. Nothing here spends it, since there is no board, but conditions that shorten it (encumbered, a rascal's Dirty Trick) take their feet off this number.",
    health: "Your maximum HP. No proficiency builds it, so it is typed in: ancestry HP + (class HP + CON) per level.",
    ac: "Built from level + armour proficiency + DEX (capped by the armour) + the armour's item bonus.",
    dc: "Your Spell DC, or your Class DC if you cast nothing. Built from 10 + level + proficiency + the ability beside it.",
};

const ABILITY_TOOLTIP = "Ability modifiers, not scores: enter 4, not the 18 it came from. The builder works every proficiency-based stat out from these.";

//The form keeps stats flat for simple inputs; the stored model is namespaced (Foundry-aligned:
//attributes / saves / perception / skills). Map between the two only at the load/save boundary.
const toNamespacedStats = (flat) => {
    const { perception = 0, ...skills } = flat.skills ?? {};
    return {
        attributes: {
            ac: flat.ac, dc: flat.dc, hp: flat.health,
            ...Object.fromEntries(ABILITIES.map(a => [a, flat[a] ?? 0])),
            strHit: flat.strHit, dexHit: flat.dexHit, intHit: flat.intHit ?? 0,
            speed: flat.speed ?? DEFAULT_SPEED, resilient: flat.resilient ?? 0,
        },
        saves: { fortitude: flat.fortitude, reflex: flat.reflex, will: flat.will },
        perception,
        skills,
    };
};
const fromNamespacedStats = (stats) => {
    const a = stats?.attributes ?? {};
    const s = stats?.saves ?? {};
    return {
        ac: a.ac ?? 0, dc: a.dc ?? 0, strHit: a.strHit ?? 0, dexHit: a.dexHit ?? 0, intHit: a.intHit ?? 0,
        ...Object.fromEntries(ABILITIES.map(k => [k, a[k] ?? 0])),
        health: a.hp ?? 0, speed: a.speed ?? DEFAULT_SPEED, resilient: a.resilient ?? 0,
        fortitude: s.fortitude ?? 0, reflex: s.reflex ?? 0, will: s.will ?? 0,
        skills: { perception: stats?.perception ?? 0, ...(stats?.skills ?? {}) },
    };
};

//Form's default flat stats - extracted so the unmount auto-save can rebuild the "loaded" snapshot
//through the exact same merge the form uses, making an unchanged character compare equal.
const DEFAULT_CHARACTER_STATS = {
    ac: 0, dc: 0, strHit: 0, dexHit: 0, intHit: 0, health: 0, speed: DEFAULT_SPEED, resilient: 0, reflex: 0, fortitude: 0, will: 0,
    str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0,
    skills: {
        perception: 0, acrobatics: 0, athletics: 0, arcana: 0, crafting: 0, deception: 0, diplomacy: 0,
        intimidation: 0, medicine: 0, nature: 0, occultism: 0, performance: 0, religion: 0, society: 0,
        stealth: 0, survival: 0, thievery: 0,
    },
};

//Builds the exact PUT/POST body from the editable form values. Shared by the explicit save button and
//the auto-save-on-leave so both produce byte-identical payloads (lets us diff to skip no-op saves).
function buildCharacterPayload(src) {
    let classOption = null;
    if (src.classFeature) {
        const config = {};
        getFeatureConfigFields(src.classFeature).forEach(f => {
            const v = src.classConfig[f.key];
            if (f.type === "dmgDie") {
                const parsed = parseDmgDie(String(v ?? ""));
                if (!parsed.errors) config[f.key] = { numRolled: parsed.numRolled, diceRolled: parsed.diceRolled };
            } else if (f.type === "text") {
                //A word, e.g. a kineticist's element; a number cast would flatten it to 0
                config[f.key] = String(v ?? f.default ?? "").trim().toLowerCase();
            } else if (f.type === "select") {
                //Stored as picked, so the option list the form offers matches the value back exactly
                config[f.key] = String(v ?? f.default ?? "").trim();
            } else {
                config[f.key] = Number(v) || 0;
            }
        });
        classOption = { feature: src.classFeature, style: src.classStyle || undefined, config };
    }
    return {
        characterName: src.characterName,
        //Clamped to the PF2e range; a blank field falls back to 1 rather than 0, which is a real level
        level: Math.max(-1, Math.min(25, Number(src.level) || 1)),
        stats: toNamespacedStats(src.characterStats),
        image: src.imgUrl,
        resistances: src.resistances,
        weaknesses: src.weaknesses,
        immunities: src.immunities,
        classOption,
        //What the builder was told. The totals it worked out are already in stats above; this is
        //kept so the next edit rebuilds them instead of leaving the numbers to be retyped.
        builder: {
            proficiencies: src.proficiencies,
            dcAbility: src.dcAbility,
            //Clamped to what the model accepts: a typed armour bonus outside it would fail validation
            //and take the whole save down with it
            armour: {
                bonus: Math.max(0, Math.min(20, Number(src.armour.bonus) || 0)),
                dexCap: Number.isFinite(Number(src.armour.dexCap))
                    ? Math.max(0, Math.min(NO_DEX_CAP, Number(src.armour.dexCap)))
                    : NO_DEX_CAP,
            },
            derivedStats: src.derivedStats,
        },
        resources: src.resources,
    };
}

//Auto-save guard: a non-empty name, all-numeric stats, and no name collision with another character
function isCharacterSaveable(src, characterID) {
    if (!src.characterName || src.characterName.trim() === "") return false;
    const numericBad = ([, v]) => v === "" || isNaN(v);
    if (Object.entries(src.characterStats).some(([k, v]) => k !== "skills" && numericBad([k, v]))) return false;
    if (Object.entries(src.characterStats.skills).some(numericBad)) return false;
    const dup = (src.characterStorage ?? []).some(c =>
        c && c._id !== characterID && c.characterName?.toLowerCase() === src.characterName.trim().toLowerCase());
    return !dup;
}

function CharacterDesign() {
    const navigate = useNavigate();
    const location = useLocation();
    //Pathbuilder import payload passed from the import modal via router state (new characters only)
    const imported = location.state?.imported;

    //From url
    const { characterID } = useParams();
    const isNew = characterID === "newCharacterIdentifier";

    //Weapons parsed from a Pathbuilder import, offered after the new character is saved
    const [pendingWeapons, setPendingWeapons] = useState(isNew && imported ? (imported.weapons ?? []) : []);
    const [importStrMod, setImportStrMod] = useState(isNew && imported ? (imported.flatStats?.str ?? 0) : 0);
    const [showWeaponsModal, setShowWeaponsModal] = useState(false);

    //Confirmation States
    const [editNameVis, setEditNameVis] = useState(!isNew); //If new character, show form immediately
    const [uploading, setUploading] = useState(false);
    const [errors, setErrors] = useState({});
    const [editingSkills, setEditingSkills] = useState(false);

    //Show preview of image before upload
    const [previewUrl, setPreviewUrl] = useState("");
    //Revoke the previous blob URL when previewUrl changes or on unmount
    useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
    //Object URL of the file currently being cropped (drives the crop modal); null when closed
    const [cropSrc, setCropSrc] = useState(null);
    const [characterStorage, setCharacterStorage] = useState([]);

    //Damage modifiers
    const [resistances, setResistances] = useState([]);
    const [weaknesses, setWeaknesses] = useState([]);
    const [immunities, setImmunities] = useState([]);
    const damageTypes = useGameDataStore(state => state.damageTypes);
    const damageCategories = useGameDataStore(state => state.damageCategories);

    //Optional class ability (e.g. Swashbuckler), driven by the classFeatures registry
    const [classFeature, setClassFeature] = useState("");
    const [classStyle, setClassStyle] = useState("");
    const [classConfig, setClassConfig] = useState({}); //raw form values (numbers + dmgDie strings)
    //Spell slots and focus points; empty for anyone who does not cast, which switches the tracking off
    const [resources, setResources] = useState({ focusPoints: 0, spellSlots: [] });
    const handleFeatureChange = (feature) => {
        setClassFeature(feature);
        setClassStyle("");
        setClassConfig(feature ? buildClassConfig(feature) : {});
        //Seeded only when nothing was recorded, so a pool the player already set is never overwritten
        const focus = featureFocusPoints(feature);
        if (focus > 0) setResources(prev => (prev.focusPoints ? prev : { ...prev, focusPoints: focus }));
    };

    //Info that will be essential for character
    const [characterName, setCharacterName] = useState("");
    const [level, setLevel] = useState(1);
    const [imgUrl, setImgUrl] = useState("");
    const [characterStats, setCharacterStats] = useState(DEFAULT_CHARACTER_STATS);

    /*
        The builder. proficiencies and the two armour numbers are what it is told; derivedStats is
        which stats it owns, so a sheet that predates it (an empty list) keeps every number exactly
        as it was typed. A new sheet starts with the builder owning everything, since there is
        nothing to preserve and typing six modifiers beats typing twenty-five totals.
    */
    const [proficiencies, setProficiencies] = useState(emptyProficiencies);
    const [dcAbility, setDcAbility] = useState("cha");
    const [armour, setArmour] = useState(defaultArmour);
    const [derivedStats, setDerivedStats] = useState(() => (isNew ? Object.keys(DERIVED_STATS) : []));

    const isDerived = (stat) => derivedStats.includes(stat);
    const setRank = (key, rank) => setProficiencies(prev => ({ ...prev, [key]: rank }));

    /*
        Moving a stat between built and typed. Handing one to the builder puts its typed value aside
        first and takes it back out when the stat is pinned again, so a sheet that was filled in by
        hand survives a curious click on the toggle: the alternative is that the build overwrites
        the number and pinning it again only pins whatever the build just said.
    */
    const pinnedValuesRef = useRef({});
    const setManual = (stat, manual) => {
        const inSkills = stat in characterStats.skills;
        if (manual) {
            const kept = pinnedValuesRef.current[stat];
            if (kept !== undefined) {
                setCharacterStats(prev => (inSkills
                    ? { ...prev, skills: { ...prev.skills, [stat]: kept } }
                    : { ...prev, [stat]: kept }));
            }
        } else {
            pinnedValuesRef.current[stat] = inSkills ? characterStats.skills[stat] : characterStats[stat];
        }
        setDerivedStats(prev => (
            manual ? prev.filter(s => s !== stat) : (prev.includes(stat) ? prev : [...prev, stat])
        ));
    };

    const abilities = Object.fromEntries(ABILITIES.map(a => [a, Number(characterStats[a]) || 0]));
    const built = deriveStats({ level: Number(level) || 0, abilities, proficiencies, dcAbility, armour });

    /*
        The build's numbers, laid over the stats it owns. They go into the same fields a typed stat
        uses, so the payload, the validation and the engine never have to know which is which.
        Keyed on a serialised copy of what the build is made of rather than on the stats themselves:
        the effect writes stats, and returning `prev` untouched when nothing moved is what keeps
        that from looping and what keeps an unedited sheet out of the auto-save.
    */
    const buildInputs = JSON.stringify({ level, abilities, proficiencies, dcAbility, armour, derivedStats });
    useEffect(() => {
        //A half-typed level would rebuild everything as though the character were level 0
        if (level === "" || derivedStats.length === 0) return;
        setCharacterStats(prev => {
            let changed = false;
            const next = { ...prev, skills: { ...prev.skills } };
            derivedStats.forEach(name => {
                const value = built[name];
                if (!Number.isFinite(value)) return;
                const target = name in next.skills ? next.skills : next;
                if (target[name] !== value) { target[name] = value; changed = true; }
            });
            return changed ? next : prev;
        });
    }, [buildInputs]); // eslint-disable-line react-hooks/exhaustive-deps

    //Auto-save-on-leave plumbing (existing characters only). latestRef mirrors the current editable
    //values each render; loadedSnapshotRef holds the payload of what was loaded so we can skip no-op
    //saves; skipAutoSaveRef suppresses the unmount save after an explicit save or for new characters.
    const latestRef = useRef(null);
    const loadedSnapshotRef = useRef(null);
    const skipAutoSaveRef = useRef(isNew);

    //Initialises characterStorage to find existing characters for duplication reasons
    useEffect(() => {
        const fetchCharacters = async () => {
            try {
                const res = await apiFetch(`${BACKEND_BASE_URL}/characters`, { method: "GET" });
                if (!res) return;
                const data = await res.json();
                setCharacterStorage(data);
                //If its an existing character
                if (!isNew) {
                    //Finds the character from the backend and sets the stats and image
                    const char = data.find(c => c._id === characterID);
                    if (char) {
                        setCharacterName(char.characterName);
                        setLevel(char.level ?? 1);
                        const flat = fromNamespacedStats(char.stats);
                        setCharacterStats(prev => ({ ...prev, ...flat, skills: { ...prev.skills, ...flat.skills } }));
                        const build = loadBuilder(char.builder);
                        setProficiencies(build.proficiencies);
                        setDcAbility(build.dcAbility);
                        setArmour(build.armour);
                        setDerivedStats(build.derivedStats);
                        setImgUrl(char.image);
                        setResistances(char.resistances ?? []);
                        setWeaknesses(char.weaknesses ?? []);
                        setImmunities(char.immunities ?? []);
                        setResources({ focusPoints: char.resources?.focusPoints ?? 0, spellSlots: char.resources?.spellSlots ?? [] });
                        const hasFeature = char.classOption?.feature && CLASS_FEATURES[char.classOption.feature];
                        if (hasFeature) {
                            setClassFeature(char.classOption.feature);
                            setClassStyle(char.classOption.style ?? "");
                            setClassConfig(buildClassConfig(char.classOption.feature, char.classOption.config ?? {}));
                        }
                        //Snapshot the loaded character as a payload (built through the same merge the form
                        //uses) so the auto-save-on-leave can tell whether the user actually changed anything.
                        loadedSnapshotRef.current = JSON.stringify(buildCharacterPayload({
                            characterName: char.characterName,
                            level: char.level ?? 1,
                            characterStats: { ...DEFAULT_CHARACTER_STATS, ...flat, skills: { ...DEFAULT_CHARACTER_STATS.skills, ...flat.skills } },
                            imgUrl: char.image,
                            resistances: char.resistances ?? [],
                            weaknesses: char.weaknesses ?? [],
                            immunities: char.immunities ?? [],
                            classFeature: hasFeature ? char.classOption.feature : "",
                            classStyle: hasFeature ? (char.classOption.style ?? "") : "",
                            classConfig: hasFeature ? buildClassConfig(char.classOption.feature, char.classOption.config ?? {}) : {},
                            ...build,
                            resources: { focusPoints: char.resources?.focusPoints ?? 0, spellSlots: char.resources?.spellSlots ?? [] },
                        }));
                    }
                }
            } catch (err) {
                console.error(err);
            }
        };
        fetchCharacters();
    }, [characterID, isNew]);

    //Seed the form from a Pathbuilder or Foundry import (new characters only). The user reviews every
    //value here before saving - the import never writes to the backend directly. Damage modifiers and
    //the class option arrive only from imports that supply them - Foundry, or Pathbuilder for the modelled classes.
    useEffect(() => {
        if (!isNew || !imported) return;
        setCharacterName(imported.characterName ?? "");
        setLevel(imported.level ?? 1);
        const flat = imported.flatStats ?? {};
        setCharacterStats(prev => ({ ...prev, ...flat, skills: { ...prev.skills, ...(flat.skills ?? {}) } }));
        //An importer that reads ranks hands the builder over with them; one that only has totals
        //(or an older import) leaves it out, and the sheet keeps those totals as typed values.
        const build = loadBuilder(imported.builder);
        setProficiencies(build.proficiencies);
        setDcAbility(build.dcAbility);
        setArmour(build.armour);
        setDerivedStats(build.derivedStats);
        if (imported.resistances) setResistances(imported.resistances);
        if (imported.weaknesses) setWeaknesses(imported.weaknesses);
        if (imported.immunities) setImmunities(imported.immunities);
        if (imported.resources) setResources(imported.resources);
        if (imported.classOption?.feature && CLASS_FEATURES[imported.classOption.feature]) {
            setClassFeature(imported.classOption.feature);
            setClassStyle(imported.classOption.style ?? "");
            setClassConfig(buildClassConfig(imported.classOption.feature, imported.classOption.config ?? {}));
        }
    }, [isNew, imported]);

    //Auto-save on leave: navigating away (e.g. a navbar link) unmounts this route. For existing
    //characters we persist any valid change here so edits aren't silently lost - without it the only
    //way to keep changes was the explicit button. Runs once on unmount; best-effort and fire-and-forget
    //(the component is gone, so it only touches the global stores, never React state).
    useEffect(() => {
        return () => {
            if (skipAutoSaveRef.current) return;
            const src = latestRef.current;
            const snapshot = loadedSnapshotRef.current;
            if (!src || !snapshot || !isCharacterSaveable(src, characterID)) return;
            const payload = buildCharacterPayload(src);
            if (JSON.stringify(payload) === snapshot) return; //nothing changed - skip the write
            (async () => {
                try {
                    const res = await apiFetch(`${BACKEND_BASE_URL}/characters/${characterID}`, {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    if (!res || !res.ok) return;
                    const updated = await res.json();
                    useGameDataStore.getState().upsertCharacter(updated);
                    useBattleStore.getState().syncPartyStats([updated]);
                    //Edited stats invalidate any saved battle bonuses for this character
                    const battleSession = JSON.parse(localStorage.getItem("battleSession") || "{}");
                    delete battleSession[characterID];
                    localStorage.setItem("battleSession", JSON.stringify(battleSession));
                } catch { /* best-effort autosave; nothing to surface once unmounted */ }
            })();
        };
    }, [characterID]);


    //For all the different fields not including characterName or skills
    function handleStatChange(e) {
        const { name, value } = e.target;
        setCharacterStats(prev => ({ ...prev, [name]: Number(value) }));
    }

    async function handleChangeCharacter() {
        if (uploading) {
            alert("Please wait, image is still uploading...");
            return;
        }

        const newErrors = {};

        //For stats not including skills
        Object.entries(characterStats).forEach(([key, value]) => {
            if (value === "" || isNaN(value)) {
                //skills is included in characterStats, must be iterated through separately
                if (key !== "skills") {
                    newErrors[key] = `${key} must be a number!`;
                }
            }
        });

        //For skills under skills
        Object.entries(characterStats.skills).forEach(([key, value]) => {
            if (value === "" || isNaN(value)) {
                newErrors[key] = `${key} must be a number!`;
            }
        });

        if (!characterName || characterName.trim() === "") {
            newErrors.characterName = "Character name is required.";
        }
        /*
            Names are unique across the whole roster, so the clash is usually with something built for
            an old battle and long forgotten. Naming it, and its level, turns "this will not save" into
            something the user can act on: the block holds the rest of the sheet hostage until the name
            changes, and a bare "already exists" does not say which one to go and delete.
        */
        const duplicate = characterStorage.find(
            c =>
                c &&
                c.characterName?.toLowerCase() === characterName.trim().toLowerCase() &&
                c._id !== characterID
        );
        if (duplicate) {
            newErrors.duplicate = `You already have a character called "${duplicate.characterName}" (level ${duplicate.level ?? 1}). `
                + "Names have to be unique, so rename or delete that one before reusing it here.";
        }
        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }
        setErrors({});
        //Build the request body (dmgDie fields -> {numRolled,diceRolled}); shared with the auto-save
        const characterData = buildCharacterPayload({
            characterName, level, characterStats, imgUrl, resistances, weaknesses, immunities, classFeature, classStyle, classConfig,
            proficiencies, dcAbility, armour, derivedStats, resources,
        });
        try {
            //Decides to make a character if new, if not then edit it
            if (isNew) {
                const res = await apiFetch(`${BACKEND_BASE_URL}/characters`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(characterData)
                });
                if (!res.ok) { setErrors({ server: "Failed to save character. Please try again." }); return; }
                const saved = await res.json();
                setCharacterStorage(prev => [...prev, saved]);
                //Add to the shared store so the new character is immediately selectable in the
                //battle's Add Hero/Add Foe lists without a page reload (game data fetches only once)
                useGameDataStore.getState().upsertCharacter(saved);
            } else {
                const res = await apiFetch(`${BACKEND_BASE_URL}/characters/${characterID}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(characterData)
                });
                if (!res.ok) { setErrors({ server: "Failed to update character. Please try again." }); return; }
                const updated = await res.json();

                //Update local storage array by matching the old name
                setCharacterStorage(prev =>
                    prev.map(c => c._id === characterID ? updated : c)
                );

                //Sync the fresh stats into gameDataStore and any existing battle snapshot immediately
                useGameDataStore.getState().upsertCharacter(updated);
                useBattleStore.getState().syncPartyStats([updated]);

                //Edited stats invalidate any saved battle bonuses for this character
                try {
                    const battleSession = JSON.parse(localStorage.getItem("battleSession") || "{}");
                    delete battleSession[characterID];
                    localStorage.setItem("battleSession", JSON.stringify(battleSession));
                } catch { /* corrupt session data, leave as-is */ }
            }
            //Saved successfully - the upcoming navigation must not trigger the unmount auto-save
            skipAutoSaveRef.current = true;
            //Imported weapons: offer to add them as Actions before leaving; otherwise go straight back
            if (isNew && pendingWeapons.length > 0) {
                setShowWeaponsModal(true);
            } else {
                navigate("/character-selection");
            }
        } catch (err) {
            console.error(err);
            setErrors({ server: "An unexpected error occurred." });
        }
    };

    //Picking a file opens the crop modal rather than uploading straight away - the user frames the
    //portrait to the card's 4:5 ratio first. Reset the input value so repicking the same file fires.
    function handleImageSelect(e) {
        const file = e.target.files[0];
        e.target.value = "";
        if (!file) return;
        setCropSrc(URL.createObjectURL(file));
    }

    function cancelCrop() {
        if (cropSrc) URL.revokeObjectURL(cropSrc);
        setCropSrc(null);
    }

    //Receives the already-cropped 4:5 blob from the crop modal and uploads it as the portrait.
    async function uploadCroppedImage(blob) {
        cancelCrop();

        //Show local preview immediately
        const localPreview = URL.createObjectURL(blob);
        setPreviewUrl(localPreview);

        //Start loading
        setUploading(true);

        const formData = new FormData();
        formData.append("image", blob, "portrait.png");

        try {
            const res = await apiFetch(`${BACKEND_BASE_URL}/characters/upload`, {
                method: "POST",
                body: formData,
            });
            if (!res) { setErrors({ server: "Session expired. Please refresh." }); return; }
            if (!res.ok) { setErrors({ server: "Image upload failed. Please try again." }); return; }
            const data = await res.json();

            setImgUrl(data.url);
            //Remove preview once we have a hosted URL
            setPreviewUrl("");
        } catch (err) {
            console.error("Error uploading image:", err);
            setErrors(prev => ({ ...prev, server: "Image upload failed. Please try again." }));
            setPreviewUrl("");
        } finally {
            setUploading(false);
        }
    }
    
    /*
        One built stat. The value shown is the build's while the builder owns it, and the field's own
        while it does not; the toggle moves the stat between the two. Skills and perception live one
        level down in the form's stats, which is the only difference between them and the rest.
    */
    const renderDerivedStat = (stat, { rankKey = DERIVED_STATS[stat]?.prof, label, tooltip } = {}) => {
        const inSkills = stat in characterStats.skills;
        const value = inSkills ? characterStats.skills[stat] : characterStats[stat];
        return (
            <DerivedStatRow
                key={stat}
                name={stat}
                label={label ?? STAT_LABELS[stat]}
                tooltip={tooltip ?? STAT_TOOLTIPS[stat]}
                dcAbility={dcAbility}
                rank={rankKey ? proficiencies[rankKey] : undefined}
                onRank={rankKey ? (r => setRank(rankKey, r)) : undefined}
                value={value}
                derived={built[stat]}
                manual={!isDerived(stat)}
                showBuild={derivedStats.length > 0}
                onManual={(manual) => setManual(stat, manual)}
                onValue={(v) => setCharacterStats(prev => (inSkills
                    ? { ...prev, skills: { ...prev.skills, [stat]: v } }
                    : { ...prev, [stat]: v }))}
                error={errors[stat]}
            />
        );
    };

    //For loading html forms
    const renderStatForms = stat => {
        const label = STAT_LABELS[stat] ?? stat.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase());
        const tooltip = STAT_TOOLTIPS[stat];
        const labelEl = tooltip ? (
            <OverlayTrigger placement="top" overlay={<Tooltip>{tooltip}</Tooltip>}>
                <span style={{ borderBottom: "1px dotted currentColor", cursor: "help" }}>{label}</span>
            </OverlayTrigger>
        ) : label;
        return (
            <div>
                <p style={{ marginBottom: "4px" }}>{labelEl}</p>
                <Form.Control
                    type="number"
                    name={stat}
                    value={characterStats[stat] ?? 0}
                    onChange={handleStatChange}
                />
                {errors[stat] && (<div className="text-danger">{errors[stat]}</div>)}
            </div>
        );
    };

    //Mirror the current editable values for the unmount auto-save (avoids stale-closure reads)
    latestRef.current = { characterName, level, characterStats, imgUrl, resistances, weaknesses, immunities, classFeature, classStyle, classConfig, proficiencies, dcAbility, armour, derivedStats, resources, characterStorage };

    return (
        <div className="character-design d-flex flex-column align-items-center" style={{ marginTop: "6vh", width: "100%", paddingTop: "24px", paddingBottom: "24px" }}>

            {!editingSkills && (
            <div style={{ width: "100%", maxWidth: "880px" }}>
              {/* Compact card grid - identity, class option, stats and defenses wrap side by side */}
              <Row className="g-3 justify-content-center">

                {/* Identity - name, portrait, image upload */}
                <Col xs="auto">
                  <Card style={{ width: "200px" }}>
                    <CardBody className="text-center">
                    {editNameVis ? (
                        <h1 style={{ cursor: "pointer" }} onClick={() => setEditNameVis(false)}>
                            {characterName}
                        </h1>
                    ) : (
                        <Form.Control
                            type="text"
                            value={characterName}
                            onChange={(e) => setCharacterName(e.target.value)}
                            onBlur={() => { if (characterName.trim() !== "") setEditNameVis(true); }}
                            onKeyDown={(e) => { if (e.key === "Enter" && characterName.trim() !== "") setEditNameVis(true); }}
                            autoFocus
                        />
                    )}

                    {errors.characterName && (<div className="text-danger">{errors.characterName}</div>)}
                    {errors.duplicate && (<div className="text-danger">{errors.duplicate}</div>)}
                    {errors.server && (<div className="text-danger mt-2">{errors.server}</div>)}

                    <div className="d-flex align-items-center justify-content-center gap-2 mt-2">
                        <OverlayTrigger
                            placement="top"
                            overlay={<Tooltip>Creature level. PF2e runs -1 to 25; player characters are 1 to 20. Used to compare like with like, and by rules that weigh a spell against the target's level.</Tooltip>}
                        >
                            <span className="small text-muted" style={{ cursor: "help" }}>Level</span>
                        </OverlayTrigger>
                        <Form.Control
                            type="number"
                            size="sm"
                            style={{ width: "70px" }}
                            min={-1}
                            max={25}
                            value={level}
                            onChange={(e) => setLevel(e.target.value === "" ? "" : Number(e.target.value))}
                            onBlur={() => setLevel(l => Math.max(-1, Math.min(25, Number(l) || 1)))}
                        />
                    </div>

                    {/* Uploaded/cropped images are 4:5 (see ImageCropModal), so they fill the 160x200
                        frame with `cover`. The placeholder isn't 4:5, so show it whole with `contain`
                        instead of cropping it. A framed background keeps both looking intentional. */}
                    <img
                        style={{
                            width: "160px", height: "200px", marginTop: "12px",
                            objectFit: (previewUrl || imgUrl) ? "cover" : "contain",
                            borderRadius: "8px", background: "#0d2547",
                            border: "1px solid rgba(255, 255, 255, 0.12)",
                        }}
                        src={previewUrl || imgUrl || newCharacterPicture}
                        alt="Character"
                    />

                    {uploading && (<div className="text-warning mt-2">Uploading image...</div>)}

                    {/* Custom file button: the native control squished its "Choose file"/filename text in
                        this narrow card, so hide it and drive it from a full-width, always-readable label. */}
                    <div className="mt-2">
                        <Form.Label className="btn btn-outline-primary btn-sm w-100 mb-0">
                            Choose Image
                            <Form.Control type="file" accept="image/*" onChange={handleImageSelect} className="d-none" />
                        </Form.Label>
                    </div>
                    </CardBody>
                  </Card>
                </Col>

                {/*Class Option - driven by the classFeatures registry (adding a feature there surfaces it here)*/}
                <Col xs="auto">
                    <Card style={{ width: "220px" }}>
                        <CardBody>
                            <h3 className="text-center">Class Option</h3>
                            <Form.Group className="mb-2">
                                <Form.Label>Ability</Form.Label>
                                <Form.Select value={classFeature} onChange={e => handleFeatureChange(e.target.value)}>
                                    <option value="">-- None --</option>
                                    {Object.entries(CLASS_FEATURES).map(([id, f]) => (
                                        <option key={id} value={id}>{f.label}</option>
                                    ))}
                                </Form.Select>
                            </Form.Group>
                            {classFeature && CLASS_FEATURES[classFeature].styles && (
                                <Form.Group className="mb-2">
                                    <Form.Label>Style</Form.Label>
                                    <Form.Select value={classStyle} onChange={e => setClassStyle(e.target.value)}>
                                        <option value="">-- Select style --</option>
                                        {Object.entries(CLASS_FEATURES[classFeature].styles).map(([id, s]) => (
                                            <option key={id} value={id}>{s.label}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            )}
                            {classFeature && getFeatureConfigFields(classFeature).map(f => (
                                <Form.Group className="mb-2" key={f.key}>
                                    <Form.Label>{f.label}</Form.Label>
                                    {/* A select field names its choices with optionsFrom, so the list stays the backend's */}
                                    {f.type === "select" ? (
                                        <Form.Select
                                            value={classConfig[f.key] ?? ""}
                                            onChange={e => setClassConfig(prev => ({ ...prev, [f.key]: e.target.value }))}
                                        >
                                            {configFieldOptions(f, { damageTypes }).map(o => (
                                                <option key={o} value={o}>{o}</option>
                                            ))}
                                        </Form.Select>
                                    ) : (
                                        <Form.Control
                                            type={f.type === "number" ? "number" : "text"}
                                            value={classConfig[f.key] ?? ""}
                                            placeholder={f.type === "dmgDie" ? "e.g. 2d6" : f.type === "text" ? "e.g. fire" : ""}
                                            onChange={e => setClassConfig(prev => ({ ...prev, [f.key]: e.target.value }))}
                                        />
                                    )}
                                </Form.Group>
                            ))}
                        </CardBody>
                    </Card>
                </Col>

                {/* Spellcasting resources - only a caster fills these in, and an empty pool is never checked */}
                <Col xs="auto">
                    <SpellResources resources={resources} setResources={setResources} />
                </Col>

                {/* Abilities - the six modifiers every built stat is worked out from */}
                <Col xs="auto">
                    <Card style={{ width: "200px" }}>
                        <CardBody>
                            <OverlayTrigger placement="top" overlay={<Tooltip>{ABILITY_TOOLTIP}</Tooltip>}>
                                <h3 className="text-center" style={{ cursor: "help" }}>Abilities</h3>
                            </OverlayTrigger>
                            <div className="ability-grid">
                                {ABILITIES.map(ability => (
                                    <div key={ability}>
                                        <p>{ABILITY_LABELS[ability]}</p>
                                        <Form.Control
                                            type="number"
                                            size="sm"
                                            name={ability}
                                            value={characterStats[ability] ?? 0}
                                            onChange={handleStatChange}
                                        />
                                        {errors[ability] && (<div className="text-danger">{errors[ability]}</div>)}
                                    </div>
                                ))}
                            </div>
                        </CardBody>
                    </Card>
                </Col>

                {/* Stats + Defenses - separate cards in the same wrapping grid */}
                    <Col xs="auto">
                        <Card style={{ width: "250px" }}>
                            <CardBody>
                                <h3 className="text-center">Stats</h3>
                                {/* One rank covers every weapon: the sheet keeps one melee and one
                                    ranged attack bonus, so a simple/martial/advanced split has
                                    nowhere to land. It sits above the three bonuses it builds. */}
                                <div className="derived-stat">
                                    <OverlayTrigger placement="top" overlay={<Tooltip>Your proficiency with the weapons you fight with. One rank covers them all: the sheet keeps a single melee and ranged bonus, so there is nowhere for a simple/martial/advanced split to land.</Tooltip>}>
                                        <p className="derived-stat-label" style={{ cursor: "help" }}>
                                            <span style={{ borderBottom: "1px dotted currentColor" }}>Weapon proficiency</span>
                                        </p>
                                    </OverlayTrigger>
                                    <Form.Select size="sm" value={proficiencies.attack} onChange={e => setRank("attack", e.target.value)}>
                                        {PROFICIENCY_RANKS.map(r => (<option key={r.id} value={r.id}>{r.label}</option>))}
                                    </Form.Select>
                                </div>
                                {renderDerivedStat("strHit", { rankKey: null })}
                                {renderDerivedStat("dexHit", { rankKey: null })}
                                {renderDerivedStat("intHit", { rankKey: null })}
                                <div className="derived-stat">
                                    <p className="derived-stat-label">DC ability</p>
                                    <Form.Select size="sm" value={dcAbility} onChange={e => setDcAbility(e.target.value)}>
                                        {ABILITIES.map(a => (<option key={a} value={a}>{ABILITY_LABELS[a]}</option>))}
                                    </Form.Select>
                                </div>
                                {renderDerivedStat("dc")}
                                {renderStatForms("speed")}
                            </CardBody>
                        </Card>
                    </Col>
                    <Col xs="auto">
                        <Card style={{ width: "250px" }}>
                            <CardBody>
                                <h3 className="text-center">Defenses</h3>
                                {renderDerivedStat("ac")}
                                {/* What the worn armour hands AC. A Dex cap of None is unarmoured:
                                    nothing to cap the modifier at. */}
                                <div className="d-flex gap-2 mb-2">
                                    <div style={{ flex: 1 }}>
                                        <p className="derived-stat-label">Armour bonus</p>
                                        <Form.Control
                                            type="number"
                                            size="sm"
                                            value={armour.bonus}
                                            onChange={e => setArmour(prev => ({ ...prev, bonus: e.target.value === "" ? 0 : Number(e.target.value) }))}
                                        />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <p className="derived-stat-label">Dex cap</p>
                                        <Form.Select
                                            size="sm"
                                            value={armour.dexCap}
                                            onChange={e => setArmour(prev => ({ ...prev, dexCap: Number(e.target.value) }))}
                                        >
                                            <option value={NO_DEX_CAP}>None</option>
                                            {[0, 1, 2, 3, 4, 5].map(cap => (<option key={cap} value={cap}>+{cap}</option>))}
                                        </Form.Select>
                                    </div>
                                </div>
                                {renderStatForms("health")}
                                {renderDerivedStat("fortitude")}
                                {renderDerivedStat("reflex")}
                                {renderDerivedStat("will")}
                                <div>
                                    <p style={{ marginBottom: "4px" }}>Resilient Rune</p>
                                    <Form.Control as="select" name="resilient" value={characterStats.resilient ?? 0} onChange={handleStatChange}>
                                        <option value={0}>None</option>
                                        <option value={1}>+1 saves</option>
                                        <option value={2}>+2 saves</option>
                                        <option value={3}>+3 saves</option>
                                    </Form.Control>
                                </div>
                            </CardBody>
                        </Card>
                    </Col>
              </Row>

                {/* Damage modifiers - full-width row beneath, given room to spread out */}
                <div className="mx-auto mt-3 mb-2" style={{ maxWidth: "720px" }}>
                    <DamageModifiers
                        damageTypes={damageTypes}
                        damageCategories={damageCategories}
                        resistances={resistances}
                        setResistances={setResistances}
                        weaknesses={weaknesses}
                        setWeaknesses={setWeaknesses}
                        immunities={immunities}
                        setImmunities={setImmunities}
                    />
                </div>

            </div>
            )}

            {/*Skills section*/}
            <div style={{width:"100%"}}>
                {/*Shows upon edit skills being pressed*/}
                {editingSkills && (
                    <CharacterSkills
                        skills={characterStats.skills}
                        renderStat={renderDerivedStat}
                        proficiencies={proficiencies}
                        classFeature={classFeature}
                        level={level}
                        intMod={characterStats.int}
                        setEditingSkills={setEditingSkills}
                    />
                )}
            </div>

            {/*Edit skills + save, grouped and centered*/}
            <div className="d-flex justify-content-center gap-3 mt-4 mb-5">
                {!editingSkills && (
                    <Button variant="secondary" onClick={() => setEditingSkills(prev => !prev)}>
                        ↪ Edit Skills
                    </Button>
                )}
                <Button style={{ minWidth: "180px" }} variant="success" onClick={handleChangeCharacter}>
                    {isNew ? '✔️ New Character' : '✔️ Edit Character'}
                </Button>
            </div>

            {/*Crop the chosen portrait to the card's 4:5 ratio before uploading*/}
            {cropSrc && (
                <ImageCropModal src={cropSrc} onCancel={cancelCrop} onConfirm={uploadCroppedImage} />
            )}

            {/*After saving an imported character, offer to add its weapons to the arsenal*/}
            {showWeaponsModal && (
                <ImportWeaponsModal
                    weapons={pendingWeapons}
                    strMod={importStrMod}
                    onDone={() => { setShowWeaponsModal(false); navigate("/character-selection"); }}
                />
            )}

        </div>
    );
}

export default CharacterDesign;
