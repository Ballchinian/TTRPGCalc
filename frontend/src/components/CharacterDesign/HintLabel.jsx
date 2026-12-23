import { Tooltip } from "react-bootstrap";
import Hint from "../utility/Hint";

const labelStyle = { borderBottom: "1px dotted currentColor" };

const HintLabel = ({ tooltip, children }) => <Hint overlay={<Tooltip>{tooltip}</Tooltip>} style={labelStyle}>{children}</Hint>;

export default HintLabel;
