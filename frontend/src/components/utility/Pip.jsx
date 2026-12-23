import PlainButton from "./PlainButton";

const squareStyle = (lit, compact) => ({
    display: "block", width: compact ? "13px" : "20px", height: compact ? "13px" : "20px",
    margin: "auto", backgroundColor: lit ? "limegreen" : "gray",
});

const Pip = ({ lit, compact, label, onClick }) => (
    <PlainButton aria-label={label} style={compact ? undefined : { padding: "5px" }} onClick={onClick}>
        <span style={squareStyle(lit, compact)} />
    </PlainButton>
);

export default Pip;
