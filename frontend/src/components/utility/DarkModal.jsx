import { Modal } from "react-bootstrap";

function DarkModal({ title, footer, children, ...modalProps }) {
    return (
        <Modal centered {...modalProps}>
            <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                <Modal.Title>{title}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">{children}</Modal.Body>
            {footer && <Modal.Footer className="bg-dark border-secondary">{footer}</Modal.Footer>}
        </Modal>
    );
}

export default DarkModal;
