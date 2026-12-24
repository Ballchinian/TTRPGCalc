import type { ComponentProps, ReactNode, CSSProperties } from "react";
import { Popover } from "react-bootstrap";
import { capitalise } from "../../../../utils/capitalise";
import { effectLabel } from "../../../../data/effectNames";
import Hint from "../../../utility/Hint";
import type { LogLine } from "../../../../../../backend/modules/resolveActionHelper/logFormatter.ts";
import type { DamageModifier } from "../../../../../../backend/types/action.ts";

type Part = NonNullable<LogLine["bodyParts"]>[number];

type TypedDamage = Extract<Part, { type: "typedDamage" }>;

type PopoverProps = Omit<ComponentProps<typeof Popover>, "part">;

const popoverBodyStyle: CSSProperties = { backgroundColor: "var(--app-panel)", color: "white", fontSize: "12px", maxWidth: "260px", padding: "8px 10px" };
const rollStyle: CSSProperties = { color: "var(--app-muted)", fontSize: "11px", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "4px" };
const underline = (width: string, color: string): CSSProperties => ({ borderBottom: `${width} dotted ${color}` });
const conditionStyle = underline("1px", "rgba(255,255,255,0.7)");
const damageStyle = underline("1px", "rgba(255,150,100,0.8)");
const persistentStyle = underline("2px", "rgba(255,100,60,0.9)");
const healingStyle = underline("1px", "rgba(100,220,130,0.8)");

const isImmune = (modifiers: DamageModifier[]) => modifiers.some(m => m.kind === "immunity");

function modifierColor(modifiers: DamageModifier[]) {
    if (isImmune(modifiers)) return "rgba(160,160,160,0.9)";
    const net = modifiers.reduce((sum, m) => sum + m.delta, 0);
    if (net > 0) return "rgba(255,120,80,0.9)";
    return net < 0 ? "rgba(100,160,255,0.9)" : "rgba(220,180,100,0.9)";
}

const MODIFIER_TEXT: Record<DamageModifier["kind"], (m: DamageModifier) => string> = {
    immunity: () => "Immune",
    resistance: (m) => `Resistance ${m.value} (${m.delta})`,
    weakness: (m) => `Weakness ${m.value} (+${m.delta})`,
};
const describeModifiers = (modifiers: DamageModifier[]) => modifiers.map(m => MODIFIER_TEXT[m.kind]?.(m)).filter(Boolean).join(" · ");

const ConditionPopover = ({ description, ...props }: PopoverProps & { description: string }) => (
    <Popover {...props}>
        <Popover.Body style={popoverBodyStyle}>{description || "No description available."}</Popover.Body>
    </Popover>
);

function DamagePopover({ part: { damageType = "", persistent, tooltip, modifiers }, ...props }: PopoverProps & { part: TypedDamage }) {
    const hasModifiers = modifiers?.length > 0;
    return (
        <Popover {...props}>
            <Popover.Body style={popoverBodyStyle}>
                <div style={{ fontWeight: 600, marginBottom: (tooltip || hasModifiers) ? "4px" : 0 }}>
                    {capitalise(damageType)} damage{persistent ? " (persistent)" : ""}
                </div>
                {hasModifiers && (
                    <div style={{ color: modifierColor(modifiers), fontSize: "11px", marginBottom: tooltip ? "4px" : 0 }}>
                        {describeModifiers(modifiers)}
                    </div>
                )}
                {tooltip && <div style={rollStyle}>{tooltip}</div>}
            </Popover.Body>
        </Popover>
    );
}

const Explained = ({ suffix, ...hint }: ComponentProps<typeof Hint> & { suffix?: ReactNode }) => (
    <span>
        <Hint {...hint} />
        {suffix}
    </span>
);

function LogPart({ part, id }: { part: Part; id: number }) {
    switch (part.type) {
        case "condition":
            return (
                <Explained overlay={<ConditionPopover id={`cond-${id}`} description={part.description} />} style={conditionStyle} suffix={part.suffix}>
                    {effectLabel(part.name)}
                </Explained>
            );
        case "typedDamage":
            return (
                <Explained overlay={<DamagePopover id={`dmg-pop-${id}`} part={part} />} style={part.persistent ? persistentStyle : damageStyle} suffix={part.suffix}>
                    {part.value}
                </Explained>
            );
        case "damage":
            return <Explained text={part.tooltip} style={damageStyle}>{part.text}</Explained>;
        case "healing":
            return <Explained text={part.tooltip} style={healingStyle}>{part.text}</Explained>;
        default:
            return <span>{part.text}</span>;
    }
}

const LogText = ({ parts }: { parts: Part[] }) => parts.map((part, i) => <LogPart key={i} id={i} part={part} />);

export default LogText;
