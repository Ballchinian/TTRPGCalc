import type { ComponentProps } from "react";
import PlainButton from "./PlainButton";

const SmallButton = ({ tone = "plain", ...props }: ComponentProps<"button"> & { tone?: string }) => <PlainButton className={`small-button ${tone}`} {...props} />;

export default SmallButton;
