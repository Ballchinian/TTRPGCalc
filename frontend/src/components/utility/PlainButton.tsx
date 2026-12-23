import type { ComponentProps } from "react";

const PlainButton = ({ className = "", ...props }: ComponentProps<"button">) => (
    <button type="button" className={`plain-button ${className}`} {...props} />
);

export default PlainButton;
