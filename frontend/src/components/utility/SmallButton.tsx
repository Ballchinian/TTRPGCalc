import type { ComponentProps } from "react";
import PlainButton from "./PlainButton";

const SmallButton = ({ tone = "plain", className = "", ...props }: ComponentProps<"button"> & { tone?: string }) =>
    <PlainButton className={`small-button ${tone} ${className}`} {...props} />;

export default SmallButton;
