import type { ComponentProps } from "react";
import Tip, { type TipProps } from "./Tip";

type HintProps = ComponentProps<"button"> & Pick<TipProps, "text" | "overlay">;

const Hint = ({ text, overlay, children, ...props }: HintProps) => (
    <Tip text={text} overlay={overlay}>
        <button type="button" className="hint-button" {...props}>{children}</button>
    </Tip>
);

export default Hint;
