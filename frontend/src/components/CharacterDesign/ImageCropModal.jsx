import { useEffect, useId, useRef, useState } from "react";
import { Button, Form, Modal } from "react-bootstrap";
import { FRAME, MAX_ZOOM, cropToBlob, fitToFrame, moveTo, overhang, zoomTo } from "./cropGeometry";

const frameStyle = {
    ...FRAME, position: "relative", margin: "0 auto", overflow: "hidden", borderRadius: 8,
    background: "var(--app-field)", cursor: "grab", touchAction: "none",
};
const pictureStyle = ({ image, scale, offset }) => ({
    position: "absolute", left: 0, top: 0, width: image.naturalWidth * scale, height: image.naturalHeight * scale, maxWidth: "none",
    transform: `translate(${offset.x}px, ${offset.y}px)`, userSelect: "none", willChange: "transform",
});

function CropFrame({ src, view, onMove }) {
    const drag = useRef(null);
    const onPointerDown = (e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: view.offset.x - e.clientX, y: view.offset.y - e.clientY };
    };
    const onPointerMove = ({ clientX, clientY }) => {
        if (drag.current) onMove({ x: drag.current.x + clientX, y: drag.current.y + clientY });
    };
    const onPointerUp = () => { drag.current = null; };
    if (!view) return <div style={frameStyle} />;
    return (
        <div style={frameStyle} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp}>
            <img src={src} alt="" draggable={false} style={pictureStyle(view)} />
        </div>
    );
}

const Slider = ({ label, min = 0, max, value, disabled, onChange }) => (
    <Form.Group className="mt-3" controlId={useId()}>
        <Form.Label className="small mb-0">{label}</Form.Label>
        <Form.Range
            min={min} max={max} step={(max - min) / 100 || 0.01} value={value} disabled={disabled}
            onChange={e => onChange(Number(e.target.value))}
        />
    </Form.Group>
);

//WCAG 2.5.7: the position sliders do what dragging does
function CropSliders({ view, onChange }) {
    const { scale, minScale, offset } = view ?? { scale: 1, minScale: 1, offset: { x: 0, y: 0 } };
    const past = view ? overhang(view) : { x: 0, y: 0 };
    return (
        <>
            <Slider label="Zoom" min={minScale} max={minScale * MAX_ZOOM} value={scale} disabled={!view} onChange={z => onChange(zoomTo(view, z))} />
            <Slider label="Left to right" max={past.x} value={-offset.x} disabled={past.x <= 0} onChange={x => onChange(moveTo(view, { ...offset, x: -x }))} />
            <Slider label="Top to bottom" max={past.y} value={-offset.y} disabled={past.y <= 0} onChange={y => onChange(moveTo(view, { ...offset, y: -y }))} />
        </>
    );
}

function ImageCropModal({ src, onCancel, onConfirm }) {
    const [view, setView] = useState(null);
    useEffect(() => {
        const image = new Image();
        image.onload = () => setView(fitToFrame(image));
        image.src = src;
    }, [src]);

    return (
        <Modal show onHide={onCancel} centered>
            <Modal.Header closeButton closeVariant="white"><Modal.Title>Crop image</Modal.Title></Modal.Header>
            <Modal.Body>
                <p className="text-center text-body-secondary small mb-3">Drag to reposition, or use the sliders.</p>
                <CropFrame src={src} view={view} onMove={offset => setView(v => moveTo(v, offset))} />
                <CropSliders view={view} onChange={setView} />
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-secondary" onClick={onCancel}>Cancel</Button>
                <Button variant="success" onClick={() => cropToBlob(view, onConfirm)} disabled={!view}>Use image</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ImageCropModal;
