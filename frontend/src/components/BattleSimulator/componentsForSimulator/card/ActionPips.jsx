import PlainButton from "../../../utility/PlainButton";

const pipStyle = (size, left) => ({
    display: "block", width: size, height: size, margin: "auto", backgroundColor: left ? "limegreen" : "gray",
});

function ActionPips({ actions = [true, true, true], compact, onToggle }) {
    return (
        <div className={`d-flex justify-content-center ${compact ? "mb-2" : "mb-3"}`}>
            {actions.map((left, i) => (
                <PlainButton
                    key={i} aria-label={`Action ${i + 1}: ${left ? "left" : "spent"}`}
                    style={compact ? undefined : { padding: "5px" }} onClick={() => onToggle(i)}
                >
                    <span style={pipStyle(compact ? "13px" : "20px", left)} />
                </PlainButton>
            ))}
        </div>
    );
}

export default ActionPips;
