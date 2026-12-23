import { Modal } from "react-bootstrap";

function DarkModal({ title, footer, children, ...modalProps }) {
    return (
        <Modal centered contentClassName="bg-dark text-white" {...modalProps}>
            {title && (
                <Modal.Header closeButton closeVariant="white" className="border-secondary">
                    <Modal.Title>{title}</Modal.Title>
                </Modal.Header>
            )}
            <Modal.Body>{children}</Modal.Body>
            {footer && <Modal.Footer className="border-secondary">{footer}</Modal.Footer>}
        </Modal>
    );
}

export default DarkModal;
