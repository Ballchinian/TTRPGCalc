import { useState, useMemo, useCallback } from "react";
import { Card, Button, Dropdown, OverlayTrigger, Tooltip } from "react-bootstrap";
import { useBattleStore } from "../../../store/battleStore";
import { useGameDataStore } from "../../../store/gameDataStore";
import { resolveTurn } from "../../../hooks/useResolveTurn";
import SearchbarToggle from "../../utility/searchbarToggle";
import { CRIT_SPEC_DEFS } from "../../../data/critSpecDefs";
import { getEligibleStrikeRider, getFeatureActions } from "../../../data/classFeatures";
import { getGatingFlatChecks, getTargetFlatChecks } from "../../../utils/traitFlatChecks";
import { RANGED_GROUPS } from "../../../data/weaponGroups";
import { useHotkey } from "../../../hooks/useHotkey";
import { castableRanks, cantripRankFor, isCantrip, rankLabel } from "../../../data/spellRanks";
import { castCost, remainingFor, costLabel } from "../../../utils/resources";
import AttackOptionsModal from "./AttackOptionsModal";
import ManipulateCheckModal from "./ManipulateCheckModal";
import TargetVisibilityModal from "./TargetVisibilityModal";

const cardStyle = { width: "100%", padding: "10px", height: "auto" };
const disabledMapStyle = {
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    width: "100%", padding: "6px 12px", borderRadius: "999px",
    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)",
    color: "#888", fontSize: "13px", userSelect: "none", cursor: "default",
};
const getActionLabel = (item) => item;
//What trait.data.wielded held back when a weapon was built for one grip; only read to seed the prompt
const LEGACY_TWO_HANDS = "Two hands";

//Fully self-contained: reads from stores and resolves turns without any props.
function ActionPanel() {
    const [resolving, setResolving] = useState(false);
    //Rank the caster picked for the selected spell; null means the rank the spell is written at
    const [chosenRank, setChosenRank] = useState(null);
    //When confirm-time attack choices apply (versatile damage type and/or a class strike rider like
    //Precise Strike), hold them here to show the unified Attack Options modal
    const [pendingOptions, setPendingOptions] = useState(null);
    //Pre-action flat checks a condition forces on this action (e.g. grabbed -> manipulate DC 5)
    const [pendingManipulate, setPendingManipulate] = useState(null);
    //Flat checks the targets force back (concealed DC 5, hidden DC 11) before the action reaches them
    const [pendingVisibility, setPendingVisibility] = useState(null);

    const action = useBattleStore(state => state.action);
    const target = useBattleStore(state => state.target);
    const parties = useBattleStore(state => state.parties);
    const autoMAP = useBattleStore(state => state.settings.autoMAP);
    const error = useBattleStore(state => state.error);
    const setSelectedAction = useBattleStore(state => state.setSelectedAction);
    const setChoosingAction = useBattleStore(state => state.setChoosingAction);
    const updateCharacterInList = useBattleStore(state => state.updateCharacterInList);
    const setError = useBattleStore(state => state.setError);
    const setLog = useBattleStore(state => state.setLog);
    const resetTargetMode = useBattleStore(state => state.resetTargetMode);
    const dropTargets = useBattleStore(state => state.dropTargets);
    const pendingNichePrompts = useBattleStore(state => state.pendingNichePrompts);
    const getLocalActionNames = useBattleStore(state => state.getLocalActionNames);

    const globalActionNames = useGameDataStore(state => state.globalActionNames);
    const globalEffects = useGameDataStore(state => state.globalEffects);
    const getActionTraits = useGameDataStore(state => state.getActionTraits);
    const spellData = useGameDataStore(state => state.spellData);
    const globalActions = useGameDataStore(state => state.globalActions);
    const featureActions = useGameDataStore(state => state.featureActions);
    const allItems = useGameDataStore(state => state.allItems);

    const { selected: selectedAction, targetType, choosing: choosingAction } = action;
    //allItems in deps: getActionTraits reads allItems internally; if it refreshes (e.g. after a rename) the result must update
    const traitProfile = useMemo(() => getActionTraits(selectedAction), [selectedAction, getActionTraits, allItems]);
    const { mapPenalty } = traitProfile;
    //Weapons always count as attacks (attack trait is required/unremovable): use selectedType as a direct fallback
    //instead of relying on allItems being fresh enough to resolve the weapon by name
    const countsAsAttack = action.selectedType === "weapon" || traitProfile.countsAsAttack;

    //Reaction grant-as-action hook: feature actions with actionCost "reaction" show a tag and don't
    //consume one of the 3 actions (handled in useResolveTurn). Triggered manually - no auto-detection.
    const isReactionAction = featureActions[selectedAction]?.actionCost === "reaction";

    const selectedWeaponObj = action.selectedType === "weapon"
        ? (allItems.weapons?.find(w => w.name === action.selected) ?? null)
        : null;
    const selectedSpellObj = action.selectedType === "spell"
        ? (allItems.spells?.find(sp => sp.name === action.selected) ?? null)
        : null;
    const selectedWeaponGroup = selectedWeaponObj?.group ?? null;
    const critSpecDef = selectedWeaponGroup ? (CRIT_SPEC_DEFS[selectedWeaponGroup] ?? null) : null;
    const showCritSpec = action.selectedType === "weapon";

    //Memoize localStorage read: getLocalActionNames reparses JSON on every call
    //Use actor id as dep, not the object reference (new object every render)
    //Deletion cleanup is handled by cleanupBattleSession in useActionBuilder, no need to filter here
    const { selectedWeapons, selectedSpells } = useMemo(() => {
        return getLocalActionNames();
    }, [getLocalActionNames, target.activeActor?.id]);
    //Derive the live active actor (used for MAP and class-feature actions)
    const activeActorLive = target.activeActor
        ? (target.activeActor.side === "hero" ? parties.heroes : parties.foes).find(c => c.id === target.activeActor.id)
        : null;

    //Feature/style actions the active actor's class grants (Rage, Dirty Trick, ...); keep only those with
    //a real feature-action module - global bravado actions (Grapple/Trip) are already in globalActionNames
    const featureActionNames = useMemo(
        () => getFeatureActions(activeActorLive?.classOption).filter(n => featureActions[n]),
        [activeActorLive?.classOption, featureActions]
    );
    //Memoize merged list: avoids a new array reference on every render
    const allActionNames = useMemo(
        () => [...new Set([...selectedWeapons, ...selectedSpells, ...globalActionNames, ...featureActionNames])],
        [selectedWeapons, selectedSpells, globalActionNames, featureActionNames]
    );
    /*
        The rank this cast happens at. A cantrip is not chosen: it is always half the caster's level
        rounded up, so the picker shows that rather than offering ranks nobody can pick.
    */
    const spellRank = selectedSpellObj?.rank ?? null;
    const rankOptions = useMemo(
        () => (selectedSpellObj && !isCantrip(spellRank) ? castableRanks(spellRank) : []),
        [selectedSpellObj, spellRank],
    );
    const castRank = selectedSpellObj
        ? (isCantrip(spellRank) ? cantripRankFor(activeActorLive?.level) : (chosenRank ?? Math.max(1, spellRank ?? 1)))
        : null;

    //What this cast spends and what is left of it; null when the actor records no such pool
    const cost = useMemo(() => castCost(selectedSpellObj, castRank), [selectedSpellObj, castRank]);
    const resourceLeft = remainingFor(activeActorLive?.resources, cost);

    const activeActorMap = activeActorLive?.mapAttacks ?? 0;
    const setActiveActorMap = useCallback((value) => {
        if (!target.activeActor) return;
        updateCharacterInList(target.activeActor.side, target.activeActor.id, c => ({ ...c, mapAttacks: value }));
    }, [target.activeActor, updateCharacterInList]);

    //Crit spec is remembered on the actor, not the (per-select) action - so it survives action changes/turns
    const critSpecEnabled = activeActorLive?.critSpec ?? false;
    const setCritSpecForActor = useCallback((value) => {
        if (!target.activeActor) return;
        updateCharacterInList(target.activeActor.side, target.activeActor.id, c => ({ ...c, critSpec: value }));
    }, [target.activeActor, updateCharacterInList]);

    //Compute targetType and selectedType from game data and call the store setter
    const handleSelectAction = useCallback((actionName) => {
        const selectedType = selectedWeapons.includes(actionName) ? "weapon"
            : selectedSpells.includes(actionName) ? "spell"
            : "global_action";
        const resolvedTargetType =
            globalActions[actionName]?.targetType ||
            featureActions[actionName]?.targetType ||
            spellData.find(s => s.name === actionName)?.targetType ||
            "single";
        setSelectedAction(actionName, resolvedTargetType, selectedType);
        setChoosingAction(false);
        //A rank picked for the last spell says nothing about this one
        setChosenRank(null);
    }, [selectedWeapons, selectedSpells, globalActions, featureActions, spellData, setSelectedAction, setChoosingAction]);

    //Confirm-time attack choices, all derived from the selected weapon + actor:
    //  - versatile: pick between the weapon's damage type and its versatile alternate
    //  - rider: a class strike rider (e.g. Swashbuckler Precise Strike) when the actor + weapon qualify
    //  - jousting: say whether this Strike followed 10 feet of movement, which no board can answer here
    //  - grip: which hand(s) this Strike is made with, for two-hand and fatal-aim
    //  - range: which range increment the shot is taken at, for anything ranged or thrown
    const eligibleRider = useMemo(
        () => (selectedWeaponObj ? getEligibleStrikeRider(activeActorLive, selectedWeaponObj) : null),
        [activeActorLive, selectedWeaponObj]
    );
    const versatile = useMemo(() => {
        const alt = selectedWeaponObj?.traits?.find(t => t.name === "versatile")?.data?.damageType;
        const primary = selectedWeaponObj?.outcomes?.success?.effects?.find(e => e.type === "damage")?.damageType;
        if (!alt || !primary || alt === primary) return null;
        return { damageTypes: [primary, alt], default: primary };
    }, [selectedWeaponObj]);
    const jousting = useMemo(() => {
        const die = selectedWeaponObj?.traits?.find(t => t.name === "jousting")?.data?.die;
        return die ? { die } : null;
    }, [selectedWeaponObj]);
    /*
        PF2e picks the grip each Strike, so two-hand and fatal-aim ask rather than read it off the
        weapon. Weapons saved while the grip lived on the weapon still carry data.wielded, which is
        used to preselect their usual grip so their numbers do not change under them.
    */
    const grip = useMemo(() => {
        const twoHand = selectedWeaponObj?.traits?.find(t => t.name === "two-hand");
        const fatalAim = selectedWeaponObj?.traits?.find(t => t.name === "fatal-aim");
        if (!twoHand && !fatalAim) return null;
        const twoHandedNote = [
            twoHand?.data?.die && `${twoHand.data.die} damage die`,
            fatalAim?.data?.die && `fatal ${fatalAim.data.die}`,
        ].filter(Boolean).join(", ");
        return {
            default: twoHand?.data?.wielded === LEGACY_TWO_HANDS ? "two" : "one",
            options: [
                { id: "one", label: "One hand" },
                { id: "two", label: "Two hands", note: twoHandedNote || null },
            ],
        };
    }, [selectedWeaponObj]);

    /*
        Range increments cost -2 each past the first. No distance is known here, so the shot's
        increment is asked for; a melee weapon with no thrown trait is never out of range.
    */
    const range = useMemo(() => {
        if (!selectedWeaponObj) return null;
        const traitNames = (selectedWeaponObj.traits ?? []).map(t => t.name);
        const shoots = traitNames.includes("ranged") || traitNames.includes("thrown") || RANGED_GROUPS.has(selectedWeaponObj.group);
        return shoots ? { increments: [1, 2, 3, 4, 5, 6] } : null;
    }, [selectedWeaponObj]);

    const doResolve = useCallback(async ({ damageType = null, riderOption = null, moved = false, grip: chosenGrip = null, rangeIncrement = null } = {}) => {
        resetTargetMode();
        setResolving(true);
        try {
            await resolveTurn({
                versatileDamageType: damageType,
                strikeRider: riderOption ? { optionId: riderOption.id } : null,
                movedBeforeStrike: moved,
                grip: chosenGrip,
                rangeIncrement,
                //Options like the Finisher spend a resource (e.g. panache). Spending is deferred to commit
                //(handled in applyPendingAction) so it's never wasted if a choose-mode outcome pick is cancelled.
                consume: riderOption?.consumesCondition ? { slug: riderOption.consumesCondition } : null,
                castRank,
            });
        } finally { setResolving(false); }
    }, [resetTargetMode, castRank]);

    //Raw trait names on the selected action (used for condition interactions like grabbed -> manipulate)
    const selectedActionTraits = useMemo(() => {
        const src = action.selectedType === "weapon" ? selectedWeaponObj
            : action.selectedType === "spell" ? allItems.spells?.find(s => s.name === action.selected)
            : (globalActions[action.selected] ?? featureActions[action.selected]);
        return (src?.traits ?? []).map(t => t.name ?? t);
    }, [action.selectedType, action.selected, selectedWeaponObj, allItems.spells, globalActions, featureActions]);

    //Flat checks a condition forces on this action (e.g. grabbed -> DC 5 on manipulate actions/spells)
    const gatingChecks = useMemo(
        () => getGatingFlatChecks(activeActorLive, action.selectedType, selectedActionTraits, globalEffects),
        [activeActorLive, action.selectedType, selectedActionTraits, globalEffects]
    );

    //Live targets, since selectedTargetCharacters holds selection-time snapshots of their conditions
    const liveTargets = useMemo(
        () => (target.selectedTargetCharacters ?? []).map(t => {
            const list = t.side === "hero" ? parties.heroes : parties.foes;
            return list.find(c => c.id === t.id) ?? t;
        }),
        [target.selectedTargetCharacters, parties],
    );

    //Flat checks the targets force back: concealed DC 5, hidden or undetected DC 11
    const visibilityChecks = useMemo(
        () => getTargetFlatChecks(liveTargets, globalEffects, activeActorLive?.id),
        [liveTargets, globalEffects, activeActorLive],
    );

    //After any pre-action flat check passes, fall through to the attack-options choices or resolve
    const proceedToResolve = useCallback(() => {
        if (versatile || eligibleRider || jousting || grip || range) { setPendingOptions({ versatile, rider: eligibleRider, jousting, grip, range }); return; }
        doResolve();
    }, [versatile, eligibleRider, jousting, grip, range, doResolve]);

    //A target the attack never reached is dropped; with none left there is nothing to resolve
    const proceedPastVisibility = useCallback((missedIds) => {
        setPendingVisibility(null);
        if (missedIds.length === visibilityChecks.length && missedIds.length === liveTargets.length) {
            const actorName = activeActorLive?.name ?? "Actor";
            const msg = "Action lost - every target was missed by the concealment flat check.";
            setLog({ lines: [{ name: `${actorName} -> ${selectedAction}`, body: msg }], mainLine: `${actorName} -> ${selectedAction}: ${msg}` });
            setError(msg);
            return;
        }
        if (missedIds.length > 0) dropTargets(missedIds);
        proceedToResolve();
    }, [visibilityChecks, liveTargets, activeActorLive, selectedAction, setLog, setError, dropTargets, proceedToResolve]);

    //Nothing to roll against the targets, so go straight on
    const proceedPastGating = useCallback(() => {
        if (visibilityChecks.length > 0) { setPendingVisibility(visibilityChecks); return; }
        proceedToResolve();
    }, [visibilityChecks, proceedToResolve]);

    const handleTurnCommence = useCallback(() => {
        const requiresTargets = targetType === "single" || targetType === "aoe";
        if (requiresTargets && target.selectedTargetCharacters.length === 0) {
            setError("Please select targets for this action.");
            return;
        }
        //A condition may force a flat check that can lose the action before anything else happens
        if (gatingChecks.length > 0) { setPendingManipulate(gatingChecks); return; }
        proceedPastGating();
    }, [targetType, target.selectedTargetCharacters, setError, gatingChecks, proceedPastGating]);

    const canResolve = !resolving && !!target.activeActor && !!selectedAction && pendingNichePrompts.length === 0;
    useHotkey("Enter", handleTurnCommence, canResolve && !pendingOptions && !pendingManipulate && !pendingVisibility);
    useHotkey("a", () => setChoosingAction(true), !choosingAction);

    const mapPenalties = [0, mapPenalty, mapPenalty * 2];
    const fmtPenalty = (p) => p === 0 ? "+0" : `-${p}`;
    const handleDropdownSelect = useCallback((val) => setActiveActorMap(Number(val)), [setActiveActorMap]);

    return (
        <Card style={cardStyle}>
            <Card.Body className="text-center">
                <h4>Actions</h4>

                {selectedAction && (
                    <p style={{ fontSize: "22px", color: "white" }}>
                        {selectedAction}
                        {isReactionAction && (
                            <span style={{ fontSize: "13px", marginLeft: "8px", color: "#9ad", verticalAlign: "middle" }}
                                title="Reaction - doesn't cost an action; trigger it manually when its trigger occurs">
                                ⟳ reaction
                            </span>
                        )}
                    </p>
                )}

                {!choosingAction ? (
                    <Button variant="outline-info" className="w-100 mb-3" onClick={() => setChoosingAction(true)} title="Shortcut: A">
                        Select Action
                    </Button>
                ) : (
                    <SearchbarToggle
                        placeholder="Search actions..."
                        list={allActionNames}
                        getLabel={getActionLabel}
                        onSelect={handleSelectAction}
                        onBlur={() => setChoosingAction(false)}
                    />
                )}

                {selectedSpellObj && (
                    <div className="d-flex align-items-center gap-2 mb-3">
                        {rankOptions.length > 1 ? (
                            <Dropdown className="flex-grow-1" onSelect={val => setChosenRank(Number(val))}>
                                <Dropdown.Toggle variant="outline-primary" className="w-100" bsPrefix="btn">
                                    Cast at: {rankLabel(castRank)}
                                </Dropdown.Toggle>
                                <Dropdown.Menu>
                                    {rankOptions.map(r => (
                                        <Dropdown.Item key={r} eventKey={String(r)}>
                                            {rankLabel(r)}{r === spellRank ? " (as written)" : ""}
                                        </Dropdown.Item>
                                    ))}
                                </Dropdown.Menu>
                            </Dropdown>
                        ) : (
                            <OverlayTrigger overlay={
                                <Tooltip>
                                    {isCantrip(spellRank)
                                        ? "A cantrip is always cast at half the caster's level rounded up, so there is nothing to pick."
                                        : "This spell is written at the highest rank there is."}
                                </Tooltip>
                            }>
                                <span style={disabledMapStyle}>Cast at: {rankLabel(castRank)}</span>
                            </OverlayTrigger>
                        )}
                        {resourceLeft !== null && (
                            <OverlayTrigger overlay={<Tooltip>{resourceLeft > 0 ? `Spent when the cast resolves.` : `Nothing left to spend, so this cast is blocked.`}</Tooltip>}>
                                <span style={{ ...disabledMapStyle, width: "auto", padding: "6px 10px", color: resourceLeft > 0 ? "#9ad" : "var(--app-danger)" }}>
                                    {resourceLeft} {costLabel(cost)}{resourceLeft === 1 ? "" : "s"} left
                                </span>
                            </OverlayTrigger>
                        )}
                    </div>
                )}

                <div className="d-flex align-items-center gap-2 mb-3">
                    {!countsAsAttack ? (
                        <OverlayTrigger overlay={<Tooltip>MAP doesn't apply to this action</Tooltip>}>
                            <span style={disabledMapStyle}>
                                MAP: {fmtPenalty(mapPenalties[activeActorMap])}
                            </span>
                        </OverlayTrigger>
                    ) : autoMAP ? (
                        /* Auto-MAP owns the value (it steps up each attack), so show it read-only to avoid the dropdown silently disagreeing */
                        <OverlayTrigger overlay={<Tooltip>Auto-MAP is on - the penalty steps up automatically each attack. Turn it off in Settings to set MAP manually.</Tooltip>}>
                            <span style={disabledMapStyle}>
                                MAP: {fmtPenalty(mapPenalties[activeActorMap])} (auto)
                            </span>
                        </OverlayTrigger>
                    ) : (
                        <Dropdown className="flex-grow-1" onSelect={handleDropdownSelect}>
                            <Dropdown.Toggle variant="outline-warning" className="w-100" bsPrefix="btn">
                                MAP: {fmtPenalty(mapPenalties[activeActorMap])}
                            </Dropdown.Toggle>
                            <Dropdown.Menu>
                                {mapPenalties.map((penalty, idx) => (
                                    <Dropdown.Item key={idx} eventKey={String(idx)}>{fmtPenalty(penalty)}</Dropdown.Item>
                                ))}
                            </Dropdown.Menu>
                        </Dropdown>
                    )}
                </div>

                {showCritSpec && (
                    <div className="d-flex align-items-center justify-content-between mb-3 px-1">
                        <OverlayTrigger
                            trigger={["hover", "focus"]}
                            placement="top"
                            overlay={
                                <Tooltip id="crit-spec-tooltip">
                                    {critSpecDef
                                        ? <><strong>{selectedWeaponGroup} crit spec:</strong><br />{critSpecDef.description}</>
                                        : "No weapon group set - crit spec effect must be applied manually."
                                    }
                                </Tooltip>
                            }
                        >
                            <span style={{ cursor: "help" }}>Crit Spec</span>
                        </OverlayTrigger>
                        <input
                            type="checkbox"
                            id="crit-spec-toggle"
                            checked={critSpecEnabled}
                            onChange={e => setCritSpecForActor(e.target.checked)}
                            style={{ width: "16px", height: "16px", cursor: "pointer", flexShrink: 0, display: "block" }}
                        />
                    </div>
                )}

                <Button
                    variant="success"
                    className="w-100"
                    onClick={handleTurnCommence}
                    disabled={!canResolve}
                    title="Shortcut: Enter"
                >
                    {resolving ? "Resolving..." : "Resolve Action"}
                </Button>

                {error && <p className="text-danger mt-2">{error}</p>}

                {pendingManipulate && (
                    <ManipulateCheckModal
                        checks={pendingManipulate}
                        onPass={() => { setPendingManipulate(null); proceedPastGating(); }}
                        onFail={() => {
                            const dc = Math.max(...pendingManipulate.map(c => c.dc));
                            const src = pendingManipulate.map(c => c.source).join(", ");
                            const actorName = activeActorLive?.name ?? "Actor";
                            const msg = `Action lost - failed the DC ${dc} flat check from ${src}.`;
                            setPendingManipulate(null);
                            //Surface the lost action in the combat log, not just as an error notice
                            setLog({ lines: [{ name: `${actorName} -> ${selectedAction}`, body: msg }], mainLine: `${actorName} -> ${selectedAction}: ${msg}` });
                            setError(msg);
                        }}
                    />
                )}

                {pendingVisibility && (
                    <TargetVisibilityModal
                        checks={pendingVisibility}
                        onConfirm={proceedPastVisibility}
                        onCancel={() => setPendingVisibility(null)}
                    />
                )}

                {pendingOptions && (
                    <AttackOptionsModal
                        versatile={pendingOptions.versatile}
                        rider={pendingOptions.rider}
                        jousting={pendingOptions.jousting}
                        grip={pendingOptions.grip}
                        range={pendingOptions.range}
                        onConfirm={(choices) => { setPendingOptions(null); doResolve(choices); }}
                        onCancel={() => setPendingOptions(null)}
                    />
                )}
            </Card.Body>
        </Card>
    );
}

export default ActionPanel;
