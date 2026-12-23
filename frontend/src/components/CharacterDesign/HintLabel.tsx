import type { ReactNode, CSSProperties } from "react";
import Hint from "../utility/Hint";

const labelStyle: CSSProperties = { borderBottom: "1px dotted currentColor" };

const HintLabel = ({ tooltip, children }: { tooltip?: string; children: ReactNode }) => <Hint text={tooltip} style={labelStyle}>{children}</Hint>;

export default HintLabel;
