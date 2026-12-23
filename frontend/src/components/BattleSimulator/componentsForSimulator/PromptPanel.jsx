const panelStyle = {
    position: "fixed",
    top: "20px",
    left: "50%",
    transform: "translateX(-50%)",
    backgroundColor: "var(--app-panel)",
    borderRadius: "8px",
    padding: "12px 16px",
    minWidth: "320px",
    maxWidth: "480px",
    boxShadow: "0 4px 20px rgba(0,0,0,0.6)",
};
const titleStyle = { fontWeight: "600", fontSize: "14px", marginBottom: "2px" };
const subtitleStyle = { color: "var(--app-muted)", fontSize: "12px", marginBottom: "10px" };

function PromptPanel({ layer, borderColor, titleColor, title, subtitle, children, ...rest }) {
    return (
        <div role="alert" style={{ ...panelStyle, zIndex: layer, border: `1px solid ${borderColor}` }} {...rest}>
            <div style={{ ...titleStyle, color: titleColor }}>{title}</div>
            <div style={subtitleStyle}>{subtitle}</div>
            {children}
        </div>
    );
}

export default PromptPanel;
