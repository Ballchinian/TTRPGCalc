import { useState, type MouseEvent, type CSSProperties } from "react";
import { Button, Card } from "react-bootstrap";
import { OFF_GUARD } from "../../../data/effectNames";
import blankPicture from "../../../images/characterImages/blank character.png";
import { useBattleStore } from "../../../store/battleStore";
import LoadoutButton from "../../Loadout/LoadoutButton";
import PlainButton from "../../utility/PlainButton";
import ActionPips from "./card/ActionPips";
import AddEffectPanel from "./card/AddEffectPanel";
import ConditionBadges from "./card/ConditionBadges";
import HealthBar from "./card/HealthBar";
import OffGuardBox from "./card/OffGuardBox";
import ResourcePills from "./card/ResourcePills";
import StackEditor from "./card/StackEditor";
import { useCardEdits } from "./card/useCardEdits";
import { useCardTargeting } from "./card/useCardTargeting";
import { useCounteract } from "./card/useCounteract";
import { useStackEdit } from "./card/useStackEdit";
import CounteractModal from "./CounteractModal";
import type { Combatant } from "../../../../../backend/types/combatant.ts";
import type { AppliedCondition } from "../../../../../backend/types/condition.ts";

type Targeting = ReturnType<typeof useCardTargeting>;

interface CharacterNameProps {
    character: Combatant;
    compact: boolean;
    targeting: Targeting;
}

interface CardContentsProps extends CharacterNameProps {
    edits: ReturnType<typeof useCardEdits>;
    detailed: boolean;
}

const fullCardStyle: CSSProperties = { width: "230px", padding: "0", margin: "0 20px 30px 20px", height: "fit-content" };
const compactCardStyle: CSSProperties = { width: "148px", padding: "0", margin: "0 6px 10px 6px", height: "fit-content" };
const cornerButtonStyle: CSSProperties = { position: "absolute", top: "4px", padding: "0px 6px" };
const nameStyle: CSSProperties = { fontSize: "20px", color: "white", textAlign: "center", marginBottom: "8px" };
const compactNameStyle: CSSProperties = { ...nameStyle, fontSize: "14px", marginTop: "14px", marginBottom: "6px" };

const OWN_CONTROLS = "button, input, select, label, [data-card-form]";
//Dialogs opened from a card send it their clicks too, though they are not inside it on the page
const isOnCardItself = ({ target, currentTarget }: MouseEvent) => target instanceof Element && currentTarget.contains(target) && !target.closest(OWN_CONTROLS);

const CharacterName = ({ character, compact, targeting }: CharacterNameProps) => (
    <h5 style={compact ? compactNameStyle : nameStyle}>
        {(character.stats?.currentHealth ?? 0) <= 0 && <span title="Dead / 0 HP" style={{ marginRight: "4px" }}>💀</span>}
        {targeting.clickSelects
            ? <PlainButton aria-pressed={targeting.isTarget} onClick={targeting.select}>{character.name}</PlainButton>
            : character.name}
    </h5>
);

const ExpandButton = ({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) => (
    <Button
        variant="outline-secondary" size="sm" style={{ ...cornerButtonStyle, left: "4px", lineHeight: 1.2 }}
        title={expanded ? "Collapse this card" : "Show the portrait, off-guard box and Add Effect"}
        aria-expanded={expanded} onClick={onToggle}
    >
        {expanded ? "▴" : "▾"}
    </Button>
);

function CardContents({ character, edits, targeting, compact, detailed }: CardContentsProps) {
    const stackEdit = useStackEdit(character);
    const counteract = useCounteract(character);
    const diceMode = useBattleStore(state => state.settings.diceMode);
    const hasPortrait = !!character.image && character.image !== blankPicture;
    const editEffect = (effect: AppliedCondition) => (effect.slug === OFF_GUARD ? edits.clearOffGuard() : stackEdit.open(effect));

    return (
        <Card.Body style={compact ? { padding: "8px" } : undefined}>
            <CharacterName character={character} compact={compact} targeting={targeting} />
            {detailed && hasPortrait && <img src={character.image ?? ""} alt="" className="w-100 mb-2" />}
            <HealthBar stats={character.stats} onChange={edits.setHealth} />
            <ActionPips actions={character.actionsRemaining} compact={compact} onToggle={edits.toggleAction} />
            <ResourcePills pool={character.resources} onRefill={edits.refill} />
            <ConditionBadges effects={character.effects} compact={compact} onSelect={editEffect} />
            {stackEdit.form && <StackEditor stackEdit={stackEdit} form={stackEdit.form} counteract={counteract} />}
            {detailed && <OffGuardBox isOffGuard={(character.effects || []).some(e => e.slug === OFF_GUARD)} onToggle={edits.toggleOffGuard} />}
            {detailed && <AddEffectPanel character={character} />}
            {detailed && <LoadoutButton owner={character} className="w-100 mt-2" />}
            {counteract.effect && (
                <CounteractModal
                    actor={counteract.actor} target={character} effect={counteract.effect} diceMode={diceMode}
                    onConfirm={counteract.resolve} onCancel={counteract.close}
                />
            )}
        </Card.Body>
    );
}

function CharacterCard({ character }: { character: Combatant }) {
    const [expanded, setExpanded] = useState(false);
    const compact = useBattleStore(state => state.settings.compactCards);
    const targeting = useCardTargeting(character);
    const edits = useCardEdits(character);

    return (
        <Card
            style={{
                ...(compact ? compactCardStyle : fullCardStyle),
                boxShadow: targeting.isActiveActor ? "0 0 10px 3px" : "none",
                cursor: targeting.clickSelects ? "pointer" : "default",
                outline: targeting.targetable && !targeting.isTarget ? "1px dashed rgba(255,193,7,0.45)" : "none",
            }}
            onClick={e => { if (isOnCardItself(e)) targeting.select(); }}
        >
            {targeting.isTarget && <div>🛡️ TARGET</div>}
            {compact && <ExpandButton expanded={expanded} onToggle={() => setExpanded(open => !open)} />}
            <Button
                variant="outline-danger" size="sm" style={{ ...cornerButtonStyle, right: "4px" }}
                aria-label={`Remove ${character.name}`} onClick={edits.remove}
            >
                X
            </Button>
            <CardContents character={character} edits={edits} targeting={targeting} compact={compact} detailed={!compact || expanded} />
        </Card>
    );
}

export default CharacterCard;
