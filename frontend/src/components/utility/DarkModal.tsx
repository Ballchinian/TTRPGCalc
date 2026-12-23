import type { ReactNode } from "react";
import { Modal, type ModalProps } from "react-bootstrap";

interface DarkModalProps extends Omit<ModalProps, "title" | "children"> {
    title?: ReactNode;
    footer?: ReactNode;
    children?: ReactNode;
}

function DarkModal({ title, footer, children, ...modalProps }: DarkModalProps) {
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
