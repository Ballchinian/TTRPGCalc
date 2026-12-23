function ActionPips({ actions = [true, true, true], compact, onToggle }) {
    const size = compact ? "13px" : "20px";
    return (
        <div className={`d-flex justify-content-center ${compact ? "mb-2" : "mb-3"}`}>
            {actions.map((left, i) => (
                <div
                    key={i}
                    onClick={e => { e.stopPropagation(); onToggle(i); }}
                    style={{
                        width: size, height: size, margin: compact ? "3px" : "5px",
                        backgroundColor: left ? "limegreen" : "gray", cursor: "pointer",
                    }}
                />
            ))}
        </div>
    );
}

export default ActionPips;
