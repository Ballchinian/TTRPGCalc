const PlainButton = ({ className = "", ...props }) => (
    <button type="button" className={`plain-button ${className}`} {...props} />
);

export default PlainButton;
