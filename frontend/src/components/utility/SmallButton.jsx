import PlainButton from "./PlainButton";

const SmallButton = ({ tone = "plain", ...props }) => <PlainButton className={`small-button ${tone}`} {...props} />;

export default SmallButton;
