import { Dropdown } from "react-bootstrap";
import { useBattleStore } from "../../../../store/battleStore";
import FixedValue from "./FixedValue";
import type { SelectedAction } from "./useSelectedAction";

const formatPenalty = (p: number) => (p === 0 ? "+0" : `-${p}`);

function MapPicker({ selected: { actor, mapPenalty, countsAsAttack } }: { selected: SelectedAction }) {
    const autoMAP = useBattleStore(state => state.settings.autoMAP);
    const updateCharacterInList = useBattleStore(state => state.updateCharacterInList);
    const penalties = [0, mapPenalty, mapPenalty * 2].map(formatPenalty);
    const current = penalties[actor?.mapAttacks ?? 0];

    if (!countsAsAttack) return <FixedValue hint="MAP doesn't apply to this action">MAP: {current}</FixedValue>;
    if (autoMAP) {
        return (
            <FixedValue hint="Auto-MAP is on - the penalty steps up automatically each attack. Turn it off in Settings to set MAP manually.">
                MAP: {current} (auto)
            </FixedValue>
        );
    }

    const setAttacks = (attacks: string | null) => {
        if (actor) updateCharacterInList(actor.side, actor.id, c => ({ ...c, mapAttacks: Number(attacks) }));
    };
    return (
        <Dropdown className="flex-grow-1" onSelect={setAttacks}>
            <Dropdown.Toggle variant="outline-warning" className="w-100" bsPrefix="btn">MAP: {current}</Dropdown.Toggle>
            <Dropdown.Menu>
                {penalties.map((penalty, attacks) => (
                    <Dropdown.Item key={penalty} eventKey={String(attacks)}>{penalty}</Dropdown.Item>
                ))}
            </Dropdown.Menu>
        </Dropdown>
    );
}

export default MapPicker;
