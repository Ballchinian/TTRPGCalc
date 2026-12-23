import { useState, type ComponentProps, type ComponentType } from "react";
import { Button, Carousel } from "react-bootstrap";
import DarkModal from "../../utility/DarkModal";
import Popout from "../shared/Popout";
import AddDamage from "./AddDamage";
import AddHealing from "./AddHealing";
import AddOrRemoveCondition from "./AddOrRemoveCondition";
import { describeEffect } from "./describeEffect";
import type { ActionEffect } from "../../../../../backend/types/action.ts";

interface EditorProps {
    onConfirm: (effect: ActionEffect) => void;
    onCancel: () => void;
}

interface EffectKind {
    label: string;
    variant: string;
    Editor: ComponentType<EditorProps>;
}

interface KindPickerProps {
    index: number;
    onIndex: (index: number) => void;
    onOpen: () => void;
}

interface EffectTierProps {
    label: string;
    effects: ActionEffect[];
    onChange: (effects: ActionEffect[]) => void;
}

const AddCondition = (props: ComponentProps<typeof AddOrRemoveCondition>) => <AddOrRemoveCondition isAdding {...props} />;
const KINDS: EffectKind[] = [
    { label: "Damage", variant: "danger", Editor: AddDamage },
    { label: "Healing", variant: "success", Editor: AddHealing },
    { label: "+Condition", variant: "primary", Editor: AddCondition },
    { label: "-Condition", variant: "warning", Editor: AddOrRemoveCondition },
];

const KindPicker = ({ index, onIndex, onOpen }: KindPickerProps) => (
    <Carousel
        activeIndex={index} onSelect={onIndex} style={{ marginLeft: "14px" }}
        indicators={false} slide={false} interval={null} prevLabel="Previous kind of effect" nextLabel="Next kind of effect"
    >
        {KINDS.map(({ label, variant }) => (
            <Carousel.Item style={{ width: "140px" }} key={label}>
                <div className="d-flex justify-content-center">
                    <Button style={{ width: "120px", fontSize: "0.8rem" }} variant={variant} onClick={onOpen}>{label}</Button>
                </div>
            </Carousel.Item>
        ))}
    </Carousel>
);

function EffectTier({ label, effects, onChange }: EffectTierProps) {
    const [index, setIndex] = useState(0);
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    const kind = KINDS[index];

    return (
        <li className="effect-tier">
            <Popout label={label} items={effects.map(describeEffect)} onRemove={i => onChange(effects.filter((_, j) => j !== i))} />
            <KindPicker index={index} onIndex={setIndex} onOpen={() => setOpen(true)} />
            {kind && (
                <DarkModal centered={false} show={open} onHide={close} aria-label={`${label}: ${kind.label}`}>
                    <kind.Editor onConfirm={effect => { onChange([...effects, effect]); close(); }} onCancel={close} />
                </DarkModal>
            )}
        </li>
    );
}

export default EffectTier;
