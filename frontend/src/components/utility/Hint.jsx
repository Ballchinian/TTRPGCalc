import Tip from "./Tip";

const Hint = ({ overlay, children, ...props }) => (
    <Tip overlay={overlay}>
        <button type="button" className="hint-button" {...props}>{children}</button>
    </Tip>
);

export default Hint;
