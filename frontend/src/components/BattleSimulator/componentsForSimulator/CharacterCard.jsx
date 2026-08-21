import { useState } from "react";
import { Button, Card, ProgressBar, OverlayTrigger, Tooltip } from "react-bootstrap";
import blankPicture from ".././../../images/characterImages/blank character.png";
import SearchbarToggle from "../../utility/searchbarToggle";
import { DURATION_DEFS, ACTOR_DURATIONS } from "../../../data/durationDefs";
import { useCharacterCardActions } from "./useCharacterCardActions";
import ConditionSourcePicker from "./ConditionSourcePicker";
import CounteractModal from "./CounteractModal";
import { OFF_GUARD } from "../../../data/effectNames";
import { useGameDataStore } from "../../../store/gameDataStore";
import { useBattleStore } from "../../../store/battleStore";
import { poolIsEmpty, slotRanks } from "../../../utils/resources";
import { rankLabel } from "../../../data/spellRanks";

//Static card dimensions; shadow is reactive and added inline
const cardBaseStyle = { width: "230px", padding: "0", margin: "0 20px 30px 20px", height: "fit-content" };
//Compact board: no portrait, and narrow enough to fit six a row where the full card fits three
const compactCardStyle = { width: "148px", padding: "0", margin: "0 6px 10px 6px", height: "fit-content" };
//Expand/collapse chevron, opposite the delete button
const expandBtnStyle = { position: "absolute", top: "4px", left: "4px", padding: "0px 6px", lineHeight: 1.2 };
//Tiny duration badge next to effect name
const durationLabelStyle = { fontSize: "11px", opacity: 0.6 };
//Delete button position
const deleteBtnStyle = { position: "absolute", top: "4px", right: "4px", padding: "0px 6px" };
//Effect list container
const effectListStyle = {
    maxHeight: "100px", overflowY: "auto", padding: "5px",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: "6px",
    display: "flex", flexWrap: "wrap", justifyContent: "center",
    gap: "6px", backgroundColor: "rgba(0,0,0,0.2)",
};
//Individual effect badge (static portion; hover colour applied via onMouseEnter/Leave)
const effectBadgeStyle = { padding: "5px 8px", background: "rgba(255,255,255,0.1)", borderRadius: "6px", cursor: "pointer", fontSize: "14px", whiteSpace: "nowrap" };
const compactEffectBadgeStyle = { ...effectBadgeStyle, padding: "2px 5px", fontSize: "11px" };
//Class effect/stance badge (panache, rage, arcane cascade...) - visually distinct from formal PF2e conditions
const classEffectBadgeStyle = { ...effectBadgeStyle, background: "rgba(150,120,255,0.22)", border: "1px solid rgba(170,140,255,0.55)", fontStyle: "italic" };
const compactClassEffectBadgeStyle = { ...compactEffectBadgeStyle, background: "rgba(150,120,255,0.22)", border: "1px solid rgba(170,140,255,0.55)", fontStyle: "italic" };
//Spell slot and focus pills, and the row they sit in
const resourceRowStyle = { display: "flex", flexWrap: "wrap", gap: "4px", justifyContent: "center", marginTop: "8px" };
const resourcePillStyle = { fontSize: "11px", padding: "1px 6px", borderRadius: "999px", background: "rgba(120,170,255,0.18)", border: "1px solid rgba(120,170,255,0.45)", whiteSpace: "nowrap" };
const spentPillStyle = { ...resourcePillStyle, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)", opacity: 0.5 };
//Health edit input
const healthInputStyle = { width: "70px", background: "#222", color: "white", border: "1px solid #555", borderRadius: "4px", padding: "2px 4px" };
//Stack-edit input
const stackInputStyle = { width: "55px", background: "#222", color: "white", border: "1px solid #555", borderRadius: "4px", padding: "2px 4px" };
//Rounds-remaining input
const roundsInputStyle = { width: "100%", marginBottom: "4px", background: "#222", color: "white", border: "1px solid #555", borderRadius: "4px", padding: "2px" };
//Duration pill row (used in both stackEdit and pendingEffect)
const durPillRowStyle = { display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "4px" };
//Confirm/cancel button row
const confirmRowStyle = { display: "flex", gap: "4px" };
//Progress bar clickable cursor
const progressBarStyle = { cursor: "pointer" };
//Character name heading
const charNameStyle = { fontSize: "20px", color: "white", textAlign: "center", marginBottom: "8px" };
const compactNameStyle = { ...charNameStyle, fontSize: "14px", marginTop: "14px", marginBottom: "6px" };
//Compact body: the card is 148px wide, so the default Card.Body padding costs a third of it
const compactBodyStyle = { padding: "8px" };
//Skull icon margin
const skullStyle = { marginRight: "4px" };
//Stack-edit section labels
const stackLevelLabelStyle = { marginBottom: "4px", color: "white", fontSize: "13px" };
const stackDurLabelStyle = { fontSize: "12px", color: "#ccc", marginBottom: "4px" };
//Pending-effect section labels
const pendingDurLabelStyle = { marginBottom: "4px", color: "white" };
const pendingDurSectionStyle = { fontSize: "13px" };
//Hint under the "unseen by" pills, where naming nobody is the meaningful default
const unseenHintStyle = { fontSize: "11px", color: "#aaa", marginBottom: "4px" };

/*
    Visibility conditions are about a pair of creatures, not one: they force a flat check on whoever
    targets this creature, and make that creature off-guard to it. Ticking the observers narrows both
    halves to those creatures; ticking none leaves it hidden from the room, which is the plain reading.
*/
const UNSEEN_SLUGS = new Set(["hidden", "undetected", "concealed"]);

function CharacterCard({ character }) {
    const [healthInput, setHealthInput] = useState("");
    const [editingHealth, setEditingHealth] = useState(false);
    const [expanded, setExpanded] = useState(false);

    const card = useCharacterCardActions(character);
    const compact = useBattleStore(state => state.settings.compactCards);
    const diceMode = useBattleStore(state => state.settings.diceMode);
    /*
        Compact keeps what is read at a glance and what is edited mid-turn: name, health, actions and
        conditions. Everything else is one click away rather than gone, because a compact board still
        needs the off-guard box and Add Effect on the odd creature.
    */
    const detailed = !compact || expanded;
    const globalEffects = useGameDataStore(state => state.globalEffects);
    const damageTypes = useGameDataStore(state => state.damageTypes);

    const getEffectDescription = (effect) => {
        if (effect.slug.startsWith("persistent ")) {
            const type = effect.damageType ?? effect.slug.replace("persistent ", "");
            /*
                Use the effect's own recovery DC when set (e.g. a crit-spec effect may use DC 10),
                falling back to the standard DC 15 - the end-of-round roll reads the same field.
            */
            const dc = effect.duration?.dc ?? 15;
            return `At the end of each round, you take ${effect.value} ${type} damage. Attempt a DC ${dc} flat check to end this condition.`;
        }
        const info = globalEffects?.find(e => e.name.toLowerCase() === effect.slug.toLowerCase());
        return info?.description || effect.description || effect.slug;
    };

    //"condition" (formal PF2e) vs "effect"/"stance" (class state) - drives the badge style so class
    //states (panache, rage, ...) read as not-a-formal-condition
    const getEffectCategory = (effect) => {
        const info = globalEffects?.find(e => e.name.toLowerCase() === effect.slug.toLowerCase());
        return info?.category ?? "condition";
    };

    //Nothing recorded on the sheet means nothing to show, and nothing blocking a cast either
    const pool = character?.resources;
    const showResources = !poolIsEmpty(pool);

    const maxHealth = character?.stats?.maxHealth ?? 0;
    const currentHealth = character?.stats?.currentHealth ?? 0;
    const tempHP = character?.stats?.tempHP ?? 0;
    const hpPercent = maxHealth ? (currentHealth / maxHealth) * 100 : 100;

    const handleHealthBarClick = (e) => {
        e.stopPropagation();
        if (!character.name) return;
        setHealthInput(String(currentHealth));
        setEditingHealth(true);
    };

    const commitHealthEdit = () => {
        card.handleHealthChange(healthInput);
        setEditingHealth(false);
    };

    return (
        <Card
            style={{
                ...(compact ? compactCardStyle : cardBaseStyle),
                boxShadow: card.isActiveActor ? "0 0 10px 3px" : "none",
                cursor: card.clickSelects ? "pointer" : "default",
                /* Dashed edge is the only sign that a bare click targets: no mode is on to say so */
                outline: card.canTargetDirectly && !card.isTargetCharacters ? "1px dashed rgba(255,193,7,0.45)" : "none",
            }}
            onClick={() => card.selectTarget(character.side, character.id, character.sourceID)}
        >
            {card.isTargetCharacters && <div>🛡️ TARGET</div>}

            {compact && (
                <Button
                    variant="outline-secondary" size="sm"
                    style={expandBtnStyle}
                    title={expanded ? "Collapse this card" : "Show the portrait, off-guard box and Add Effect"}
                    onClick={e => { e.stopPropagation(); setExpanded(v => !v); }}
                >
                    {expanded ? "▴" : "▾"}
                </Button>
            )}

            <Button
                variant="outline-danger" size="sm"
                style={deleteBtnStyle}
                onClick={e => { e.stopPropagation(); card.deleteCharacterFromList(character.side, character.id); }}
            >
                X
            </Button>

            <Card.Body style={compact ? compactBodyStyle : undefined}>
                {character?.name && (
                    <h5 style={compact ? compactNameStyle : charNameStyle}>
                        {currentHealth <= 0 && <span title="Dead / 0 HP" style={skullStyle}>💀</span>}
                        {character.name}
                    </h5>
                )}

                {detailed && <img src={character?.image || blankPicture} alt="Character" className="w-100 mb-2" />}

                {editingHealth ? (
                    <div className="d-flex gap-1 mb-2" onClick={e => e.stopPropagation()}>
                        <input
                            type="number" value={healthInput} min={0} max={maxHealth} autoFocus
                            onChange={e => setHealthInput(e.target.value)}
                            onKeyDown={e => { if (e.key === "Enter") commitHealthEdit(); if (e.key === "Escape") setEditingHealth(false); }}
                            style={healthInputStyle}
                        />
                        <Button size="sm" variant="success" onClick={commitHealthEdit}>✓</Button>
                        <Button size="sm" variant="secondary" onClick={() => setEditingHealth(false)}>✕</Button>
                    </div>
                ) : (
                    <ProgressBar
                        variant="success" now={hpPercent}
                        label={`${currentHealth}/${maxHealth}${tempHP > 0 ? ` 🛡️+${tempHP}` : ""}`}
                        className="mb-2" onClick={handleHealthBarClick} style={progressBarStyle}
                    />
                )}

                <div className={compact ? "d-flex justify-content-center mb-2" : "d-flex justify-content-center mb-3"}>
                    {(character.actionsRemaining || [true, true, true]).map((active, i) => (
                        <div
                            key={i}
                            onClick={e => { e.stopPropagation(); card.handleActionClick(i); }}
                            style={{
                                width: compact ? "13px" : "20px", height: compact ? "13px" : "20px",
                                margin: compact ? "3px" : "5px",
                                backgroundColor: active ? "limegreen" : "gray", cursor: "pointer",
                            }}
                        />
                    ))}
                </div>

                {showResources && (
                    <div style={resourceRowStyle} onClick={e => e.stopPropagation()}>
                        {pool.focus?.max > 0 && (
                            <OverlayTrigger placement="top" overlay={<Tooltip>Focus points left. Click to restore everything to full.</Tooltip>}>
                                <span style={pool.focus.current > 0 ? resourcePillStyle : spentPillStyle} role="button" onClick={card.handleRefillResources}>
                                    ✦ {pool.focus.current}/{pool.focus.max}
                                </span>
                            </OverlayTrigger>
                        )}
                        {slotRanks(pool).map(rank => (
                            <OverlayTrigger key={rank} placement="top" overlay={<Tooltip>{rankLabel(rank)}-rank slots left. Click to restore everything to full.</Tooltip>}>
                                <span style={pool.slots[rank].current > 0 ? resourcePillStyle : spentPillStyle} role="button" onClick={card.handleRefillResources}>
                                    {rankLabel(rank)} {pool.slots[rank].current}/{pool.slots[rank].max}
                                </span>
                            </OverlayTrigger>
                        ))}
                    </div>
                )}

                {character.effects && character.effects.length > 0 && (
                    <div className="mt-2">
                        <div style={effectListStyle}>
                            {character.effects.map((effect) => (
                                <OverlayTrigger key={effect.slug} placement="top" overlay={<Tooltip>{getEffectDescription(effect)}</Tooltip>}>
                                    <div
                                        onClick={e => { e.stopPropagation(); card.handleChangedEffect(effect); }}
                                        style={getEffectCategory(effect) !== "condition"
                                            ? (compact ? compactClassEffectBadgeStyle : classEffectBadgeStyle)
                                            : (compact ? compactEffectBadgeStyle : effectBadgeStyle)}
                                        onMouseEnter={e => { e.currentTarget.style.color = "var(--app-success)"; e.currentTarget.style.transform = "scale(1.05)"; }}
                                        onMouseLeave={e => { e.currentTarget.style.color = ""; e.currentTarget.style.transform = "scale(1)"; }}
                                    >
                                        {effect.slug}{(effect.value > 1 || effect.slug.startsWith("persistent ")) && effect.slug !== OFF_GUARD ? ` (${effect.value})` : ""}
                                        {effect.duration?.type === "rounds"       && <span style={durationLabelStyle}> [{effect.duration.remaining}r]</span>}
                                        {effect.duration?.type === "endOfRound"   && <span style={durationLabelStyle}> [eor]</span>}
                                        {effect.duration?.type === "currentTurn"  && <span style={durationLabelStyle}> [this turn]</span>}
                                        {effect.duration?.type === "endOfNextTurn" && <span style={durationLabelStyle}> [eont]</span>}
                                        {effect.duration?.type === "startOfNextTurn" && <span style={durationLabelStyle}> [sont]</span>}
                                        {effect.duration?.type === "sustained"     && <span style={durationLabelStyle}> [sust]</span>}
                                    </div>
                                </OverlayTrigger>
                            ))}
                        </div>
                    </div>
                )}

                {card.stackEdit && (
                    <div className="mt-2" onClick={e => e.stopPropagation()}>
                        {card.stackEdit.isPersistent ? (
                            <>
                                <div style={stackLevelLabelStyle}>{card.stackEdit.effect.slug}: Amount (0 = delete)</div>
                                <div className="d-flex gap-1 align-items-center mb-2">
                                    <input
                                        type="number" value={card.stackEdit.inputValue} min={0} max={card.MAX_STACK} autoFocus
                                        onChange={e => card.setStackEdit(s => ({ ...s, inputValue: e.target.value }))}
                                        onKeyDown={e => { if (e.key === "Enter") card.handleConfirmStackEdit(); if (e.key === "Escape") card.setStackEdit(null); }}
                                        style={stackInputStyle}
                                    />
                                    <Button size="sm" variant="success" onClick={card.handleConfirmStackEdit}>✓</Button>
                                    <Button size="sm" variant="secondary" onClick={() => card.setStackEdit(null)}>✕</Button>
                                </div>
                                <div style={stackDurLabelStyle}>Damage Type:</div>
                                <select
                                    value={card.stackEdit.damageType ?? ""}
                                    onChange={e => card.setStackEdit(s => ({ ...s, damageType: e.target.value }))}
                                    style={{ width: "100%", marginBottom: "4px", background: "#222", color: "white", border: "1px solid #555", borderRadius: "4px", padding: "2px" }}
                                >
                                    {(damageTypes ?? []).map(t => <option key={t} value={t.toLowerCase()}>{t}</option>)}
                                </select>
                            </>
                        ) : (
                            <>
                                <div style={stackLevelLabelStyle}>{card.stackEdit.effect.slug}: Level (0 = delete)</div>
                                <div className="d-flex gap-1 align-items-center mb-2">
                                    <input
                                        type="number" value={card.stackEdit.inputValue} min={0} max={card.MAX_STACK} autoFocus
                                        onChange={e => card.setStackEdit(s => ({ ...s, inputValue: e.target.value }))}
                                        onKeyDown={e => { if (e.key === "Enter") card.handleConfirmStackEdit(); if (e.key === "Escape") card.setStackEdit(null); }}
                                        style={stackInputStyle}
                                    />
                                    <Button size="sm" variant="success" onClick={card.handleConfirmStackEdit}>✓</Button>
                                    <Button size="sm" variant="secondary" onClick={() => card.setStackEdit(null)}>✕</Button>
                                </div>
                            </>
                        )}
                        {/* Reached from the badge of the condition being removed, which is where a player looks for it */}
                        {card.counteractActor && !card.stackEdit.isPersistent && (
                            <Button
                                size="sm" variant="outline-primary" className="w-100 mb-2"
                                title={`${card.counteractActor.name} rolls a counteract check against this effect`}
                                onClick={() => { card.setCounteracting(card.stackEdit.effect); card.setStackEdit(null); }}
                            >
                                Counteract
                            </Button>
                        )}
                        <div style={stackDurLabelStyle}>Duration:</div>
                        <div style={durPillRowStyle}>
                            {DURATION_DEFS.map(def => {
                                const needsActor = ACTOR_DURATIONS.has(def.type) && !card.hasActiveActor;
                                const isSelected = card.stackEdit.durationType === def.type;
                                return (
                                    <OverlayTrigger key={def.type} placement="top" popperConfig={{ strategy: "fixed" }} overlay={<Tooltip id={`tt-dur-se-${def.type}`}>{needsActor ? "Requires an active actor to be selected" : def.desc}</Tooltip>}>
                                        <span
                                            role="button"
                                            tabIndex={needsActor ? -1 : 0}
                                            onClick={() => { if (!needsActor) card.setStackEdit(s => ({ ...s, durationType: def.type })); }}
                                            onKeyDown={e => { if (!needsActor && (e.key === "Enter" || e.key === " ")) card.setStackEdit(s => ({ ...s, durationType: def.type })); }}
                                            style={{
                                                cursor: needsActor ? "not-allowed" : "pointer",
                                                userSelect: "none", fontSize: "11px",
                                                padding: "2px 7px", borderRadius: "999px",
                                                opacity: needsActor ? 0.35 : 1,
                                                background: isSelected ? "#6c757d" : "#333",
                                                color:      isSelected ? "white"   : "#aaa",
                                                border: `1px solid ${isSelected ? "#6c757d" : "#555"}`,
                                            }}
                                        >
                                            {def.label}
                                        </span>
                                    </OverlayTrigger>
                                );
                            })}
                        </div>
                        {card.stackEdit.durationType === "rounds" && (
                            <input
                                type="number" min={1} value={card.stackEdit.remaining}
                                onChange={e => card.setStackEdit(s => ({ ...s, remaining: Math.max(1, parseInt(e.target.value) || 1) }))}
                                onWheel={e => e.preventDefault()}
                                style={roundsInputStyle}
                            />
                        )}
                    </div>
                )}

                {detailed && (
                <div
                    style={{
                        marginTop: "10px", padding: "4px 6px", borderRadius: "6px",
                        background: card.isOffGuard ? "rgba(255,100,100,0.15)" : "rgba(255,255,255,0.05)",
                        border: `1px solid ${card.isOffGuard ? "rgba(255,100,100,0.4)" : "rgba(255,255,255,0.1)"}`,
                    }}
                >
                    <div
                        onClick={card.handleOffGuardToggle}
                        title="Toggle off-guard on this creature - e.g. when it's flanked, or for any manual off-guard (-2 circumstance AC)."
                        style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", userSelect: "none" }}
                    >
                        <div style={{
                            width: "14px", height: "14px", borderRadius: "3px", flexShrink: 0,
                            background: card.isOffGuard ? "var(--app-alert)" : "transparent",
                            border: `2px solid ${card.isOffGuard ? "var(--app-alert)" : "#888"}`,
                        }} />
                        <span style={{ fontSize: "12px", color: card.isOffGuard ? "var(--app-alert)" : "#aaa" }}>Off-Guard (flank / manual)</span>
                    </div>
                    {/* What it is credited to: flanking costs nobody a turn, an ally's Feint does not */}
                    <div className="mt-1">
                        <ConditionSourcePicker
                            value={card.offGuardOrigin}
                            onChange={card.handleOffGuardOriginChange}
                            disabled={card.offGuardFedBy.length > 0}
                            title={card.offGuardFedBy.length > 0
                                ? `Coming from ${card.offGuardFedBy.join(", ")}, so it is credited to whoever applied that.`
                                : "What made this creature off-guard, so the recap knows who to credit."}
                        />
                    </div>
                </div>
                )}

                {detailed && (!card.addingEffect ? (
                    <Button
                        variant="outline-info" className="w-100 mt-3"
                        onClick={e => { e.stopPropagation(); if (character.name) card.setAddingEffect(true); }}
                    >
                        Add Effect
                    </Button>
                ) : (
                    <div className="mt-3" onClick={e => e.stopPropagation()}>
                        {!card.pendingEffect ? (
                            <SearchbarToggle
                                placeholder="Search effects..."
                                list={card.filteredEffects}
                                getLabel={item => item}
                                onSelect={card.handleSelectEffect}
                                onBlur={() => card.setAddingEffect(false)}
                            />
                        ) : (
                            <div style={pendingDurSectionStyle}>
                                <div style={pendingDurLabelStyle}>
                                    {card.pendingEffect.name === "persistent" ? "Persistent Damage" : `${card.pendingEffect.name}: Duration`}
                                </div>
                                {card.pendingEffect.name === "persistent" && (
                                    <>
                                        <select
                                            value={card.pendingEffect.damageType ?? ""}
                                            onChange={e => card.setPendingEffect(p => ({ ...p, damageType: e.target.value }))}
                                            style={{ width: "100%", marginBottom: "4px", background: "#222", color: "white", border: "1px solid #555", borderRadius: "4px", padding: "2px" }}
                                        >
                                            <option value="">-- Damage type --</option>
                                            {(damageTypes ?? []).map(t => <option key={t} value={t.toLowerCase()}>{t}</option>)}
                                        </select>
                                        <input
                                            type="number" min={1} placeholder="Amount"
                                            value={card.pendingEffect.damageAmount ?? 1}
                                            onChange={e => card.setPendingEffect(p => ({ ...p, damageAmount: Math.max(1, parseInt(e.target.value) || 1) }))}
                                            onWheel={e => e.preventDefault()}
                                            style={{ ...roundsInputStyle, marginBottom: "4px" }}
                                        />
                                    </>
                                )}
                                <div style={durPillRowStyle}>
                                    {DURATION_DEFS.map(def => {
                                        const needsActor = ACTOR_DURATIONS.has(def.type) && !card.hasActiveActor;
                                        const isSelected = card.pendingEffect.durationType === def.type;
                                        return (
                                            <OverlayTrigger key={def.type} placement="top" popperConfig={{ strategy: "fixed" }} overlay={<Tooltip id={`tt-dur-cc-${def.type}`}>{needsActor ? "Requires an active actor to be selected" : def.desc}</Tooltip>}>
                                                <span
                                                    role="button"
                                                    tabIndex={needsActor ? -1 : 0}
                                                    onClick={() => { if (!needsActor) card.setPendingEffect(p => ({ ...p, durationType: def.type })); }}
                                                    onKeyDown={e => { if (!needsActor && (e.key === "Enter" || e.key === " ")) card.setPendingEffect(p => ({ ...p, durationType: def.type })); }}
                                                    style={{
                                                        cursor: needsActor ? "not-allowed" : "pointer",
                                                        userSelect: "none", fontSize: "11px",
                                                        padding: "2px 7px", borderRadius: "999px",
                                                        opacity: needsActor ? 0.35 : 1,
                                                        background: isSelected ? "#6c757d" : "#333",
                                                        color:      isSelected ? "white"   : "#aaa",
                                                        border: `1px solid ${isSelected ? "#6c757d" : "#555"}`,
                                                    }}
                                                >
                                                    {def.label}
                                                </span>
                                            </OverlayTrigger>
                                        );
                                    })}
                                </div>
                                {card.pendingEffect.durationType === "rounds" && (
                                    <input
                                        type="number" min={1} value={card.pendingEffect.remaining}
                                        onChange={e => card.setPendingEffect(p => ({ ...p, remaining: Math.max(1, parseInt(e.target.value) || 1) }))}
                                        onWheel={e => e.preventDefault()}
                                        style={roundsInputStyle}
                                    />
                                )}
                                {UNSEEN_SLUGS.has(card.pendingEffect.name?.toLowerCase()) && (
                                    <>
                                        <div style={pendingDurLabelStyle}>Unseen by</div>
                                        <div style={unseenHintStyle}>
                                            {card.pendingEffect.against?.length > 0
                                                ? "Only these creatures roll the flat check, and only they are off-guard to this one."
                                                : "Nobody named: hidden from everyone, and everyone it attacks is off-guard to it."}
                                        </div>
                                        <div style={durPillRowStyle}>
                                            {card.otherCombatants.map(other => {
                                                const picked = card.pendingEffect.against?.includes(other.id);
                                                const toggle = () => card.setPendingEffect(p => {
                                                    const current = p.against ?? [];
                                                    return { ...p, against: picked ? current.filter(id => id !== other.id) : [...current, other.id] };
                                                });
                                                return (
                                                    <span
                                                        key={other.id}
                                                        role="button"
                                                        tabIndex={0}
                                                        onClick={toggle}
                                                        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") toggle(); }}
                                                        style={{
                                                            cursor: "pointer", userSelect: "none", fontSize: "11px",
                                                            padding: "2px 7px", borderRadius: "999px",
                                                            background: picked ? "#6c757d" : "#333",
                                                            color: picked ? "white" : "#aaa",
                                                            border: `1px solid ${picked ? "#6c757d" : "#555"}`,
                                                        }}
                                                    >
                                                        {other.name}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    </>
                                )}
                                {/* Left unnamed the condition credits nobody, which is what an unexplained one is worth */}
                                <div style={pendingDurLabelStyle}>Source</div>
                                <ConditionSourcePicker
                                    value={card.pendingEffect.source}
                                    onChange={choice => card.setPendingEffect(p => ({ ...p, source: choice }))}
                                    title="Who or what applied this, so the recap can credit the damage it enables."
                                />
                                <div style={confirmRowStyle}>
                                    <Button size="sm" variant="success" className="w-100" onClick={card.handleConfirmEffect}>Add</Button>
                                    <Button size="sm" variant="secondary" className="w-100" onClick={() => { card.setPendingEffect(null); card.setAddingEffect(false); }}>Cancel</Button>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </Card.Body>

            {card.counteracting && (
                <CounteractModal
                    actor={card.counteractActor}
                    target={character}
                    effect={card.counteracting}
                    diceMode={diceMode}
                    onConfirm={card.resolveCounteract}
                    onCancel={() => card.setCounteracting(null)}
                />
            )}
        </Card>
    );
}

export default CharacterCard;
