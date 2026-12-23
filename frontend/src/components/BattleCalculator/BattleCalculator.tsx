import { Button, Dropdown } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useBattleStore } from "../../store/battleStore";
import ArsenalCard from "./ArsenalCard";
import BonusCard from "./BonusCard";
import BonusInputs from "./BonusInputs";
import { useArsenal, type DefensiveBonuses, type OffensiveBonuses } from "./useArsenal";
import { useCalculatorData, type PickerCharacter } from "./useCalculatorData";
import "./BattleCalculator.css";

interface PlayerPickerProps {
    characters: PickerCharacter[];
    player: PickerCharacter | null;
    onChoose: (id: string | null) => void;
}

interface BonusesProps<Bonuses> {
    bonuses: Bonuses;
    onChange: (bonuses: Bonuses) => void;
    onReset: () => void;
}

const ROLLS = ["attack", "damage"] as const;
const ATTACK_TYPES = { weapon: "Weapon", dc: "DC" };
const DEFENCE_TYPES = { ac: "AC", fortitude: "Fortitude", reflex: "Reflex", will: "Will" };

const PlayerPicker = ({ characters, player, onChoose }: PlayerPickerProps) => (
    <Dropdown onSelect={onChoose} style={{ marginTop: "100px" }}>
        <Dropdown.Toggle variant="primary" style={{ fontSize: "40px" }}>{player?.name ?? "Choose Player"}</Dropdown.Toggle>
        <Dropdown.Menu>
            {characters.map(({ id, name }) => <Dropdown.Item eventKey={id} key={id}>{name}</Dropdown.Item>)}
        </Dropdown.Menu>
    </Dropdown>
);

const OffenceCard = ({ bonuses, onChange, onReset }: BonusesProps<OffensiveBonuses>) => (
    <BonusCard title="Offensive Stats" placeholder="Select attack type" choices={ATTACK_TYPES} onReset={onReset}>
        {type => ROLLS.map(category => (
            <div key={category}>
                <h3>{category === "attack" ? "Attack" : "Damage"}</h3>
                {category === "attack" && type === "weapon" && (
                    <small className="text-muted d-block mb-1">Applies to both STR and DEX attack rolls.</small>
                )}
                <BonusInputs
                    bonuses={bonuses[type]?.[category]}
                    onChange={next => onChange({ ...bonuses, [type]: { ...bonuses[type], [category]: next } })}
                />
            </div>
        ))}
    </BonusCard>
);

const DefenceCard = ({ bonuses, onChange, onReset }: BonusesProps<DefensiveBonuses>) => (
    <BonusCard title="Defensive Stats" placeholder="Select defence type" choices={DEFENCE_TYPES} onReset={onReset}>
        {type => <BonusInputs bonuses={bonuses[type]} onChange={next => onChange({ ...bonuses, [type]: next })} />}
    </BonusCard>
);

function BattleCalculator() {
    const navigate = useNavigate();
    const { characters, weapons, spells, failed } = useCalculatorData();
    const { player, arsenal, choosePlayer, change, toggle, reset } = useArsenal(characters);

    const goToSimulator = () => {
        useBattleStore.getState().setLog({});
        navigate("/battle-calculator/battle-simulator");
    };

    return (
        <div className="d-flex flex-column align-items-center">
            {failed && <p role="alert" className="text-danger">Failed to load characters or actions. Please refresh the page.</p>}
            <PlayerPicker characters={characters} player={player} onChoose={choosePlayer} />
            <Button variant="secondary" className="m-4" onClick={goToSimulator}>↪ Go to fight!</Button>
            {player && (
                <div className="d-flex justify-content-center w-100">
                    <OffenceCard
                        bonuses={arsenal.offensiveBonuses}
                        onChange={next => change("offensiveBonuses", next)} onReset={() => reset("offensiveBonuses")}
                    />
                    <ArsenalCard weapons={weapons} spells={spells} arsenal={arsenal} toggle={toggle} reset={reset} />
                    <DefenceCard
                        bonuses={arsenal.defensiveBonuses}
                        onChange={next => change("defensiveBonuses", next)} onReset={() => reset("defensiveBonuses")}
                    />
                </div>
            )}
        </div>
    );
}

export default BattleCalculator;
