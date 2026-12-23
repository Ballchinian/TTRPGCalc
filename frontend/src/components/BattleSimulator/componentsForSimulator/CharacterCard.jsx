import { useState } from "react";
import { Button, Card } from "react-bootstrap";
import blankPicture from "../../../images/characterImages/blank character.png";
import { useBattleStore } from "../../../store/battleStore";
import { useGameDataStore } from "../../../store/gameDataStore";
import AddEffectPanel from "./card/AddEffectPanel";
import ConditionBadges from "./card/ConditionBadges";
import HealthBar from "./card/HealthBar";
import OffGuardBox from "./card/OffGuardBox";
import ResourcePills from "./card/ResourcePills";
import StackEditor from "./card/StackEditor";
import CounteractModal from "./CounteractModal";
import { useCharacterCardActions } from "./useCharacterCardActions";

const cardBaseStyle = { width: "230px", padding: "0", margin: "0 20px 30px 20px", height: "fit-content" };
//Narrow enough to fit six a row where the full card fits three
const compactCardStyle = { width: "148px", padding: "0", margin: "0 6px 10px 6px", height: "fit-content" };
const expandBtnStyle = { position: "absolute", top: "4px", left: "4px", padding: "0px 6px", lineHeight: 1.2 };
const deleteBtnStyle = { position: "absolute", top: "4px", right: "4px", padding: "0px 6px" };
const charNameStyle = { fontSize: "20px", color: "white", textAlign: "center", marginBottom: "8px" };
const compactNameStyle = { ...charNameStyle, fontSize: "14px", marginTop: "14px", marginBottom: "6px" };
//The default Card.Body padding would cost a third of the compact card's width
const compactBodyStyle = { padding: "8px" };

function ActionPips({ actions, compact, onToggle }) {
    return (
        <div className={compact ? "d-flex justify-content-center mb-2" : "d-flex justify-content-center mb-3"}>
            {actions.map((active, i) => (
                <div
                    key={i}
                    onClick={e => { e.stopPropagation(); onToggle(i); }}
                    style={{
                        width: compact ? "13px" : "20px", height: compact ? "13px" : "20px",
                        margin: compact ? "3px" : "5px",
                        backgroundColor: active ? "limegreen" : "gray", cursor: "pointer",
                    }}
                />
            ))}
        </div>
    );
}

function CharacterCard({ character }) {
    const [expanded, setExpanded] = useState(false);
    const card = useCharacterCardActions(character);
    const compact = useBattleStore(state => state.settings.compactCards);
    const diceMode = useBattleStore(state => state.settings.diceMode);
    const damageTypes = useGameDataStore(state => state.damageTypes);
    //A compact card keeps what is read at a glance or edited mid-turn; the rest is one click away
    const detailed = !compact || expanded;

    return (
        <Card
            style={{
                ...(compact ? compactCardStyle : cardBaseStyle),
                boxShadow: card.isActiveActor ? "0 0 10px 3px" : "none",
                cursor: card.clickSelects ? "pointer" : "default",
                //The only sign that a bare click targets, since no mode is on to say so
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
                {character.name && (
                    <h5 style={compact ? compactNameStyle : charNameStyle}>
                        {(character.stats?.currentHealth ?? 0) <= 0 && <span title="Dead / 0 HP" style={{ marginRight: "4px" }}>💀</span>}
                        {character.name}
                    </h5>
                )}
                {detailed && <img src={character.image || blankPicture} alt="Character" className="w-100 mb-2" />}
                <HealthBar character={character} onChange={card.handleHealthChange} />
                <ActionPips actions={character.actionsRemaining || [true, true, true]} compact={compact} onToggle={card.handleActionClick} />
                <ResourcePills pool={character.resources} onRefill={card.handleRefillResources} />
                <ConditionBadges effects={character.effects} compact={compact} onSelect={card.handleChangedEffect} />
                {card.stackEdit && <StackEditor card={card} damageTypes={damageTypes} />}
                {detailed && <OffGuardBox card={card} />}
                {detailed && <AddEffectPanel character={character} card={card} damageTypes={damageTypes} />}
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
