import Hint from "../utility/Hint";

const labelStyle = { borderBottom: "1px dotted currentColor" };

const HintLabel = ({ tooltip, children }) => <Hint text={tooltip} style={labelStyle}>{children}</Hint>;

export default HintLabel;
