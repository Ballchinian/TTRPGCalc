import Tip from "./Tip";

const Hint = ({ text, overlay, children, ...props }) => (
    <Tip text={text} overlay={overlay}>
        <button type="button" className="hint-button" {...props}>{children}</button>
    </Tip>
);

export default Hint;
