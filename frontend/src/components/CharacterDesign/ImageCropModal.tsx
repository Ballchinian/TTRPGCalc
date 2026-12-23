import { useEffect, useId, useRef, useState, type PointerEvent, type CSSProperties } from "react";
import { Form } from "react-bootstrap";
import DarkModal from "../utility/DarkModal";
import DialogButtons from "../utility/DialogButtons";
import { FRAME, MAX_ZOOM, cropToBlob, fitToFrame, moveTo, overhang, zoomTo, type CropView } from "./cropGeometry";

interface CropFrameProps {
    src: string;
    view: CropView | null;
    onMove: (offset: CropView["offset"]) => void;
}

interface SliderProps {
    label: string;
    min?: number;
    max: number;
    value: number;
    disabled: boolean;
    onChange: (value: number) => void;
}

interface CropSlidersProps {
    view: CropView | null;
    onChange: (view: CropView) => void;
}

interface ImageCropModalProps {
    src: string;
    onCancel: () => void;
    onConfirm: (picture: Blob) => void;
}

const frameStyle: CSSProperties = {
    ...FRAME, position: "relative", margin: "0 auto", overflow: "hidden", borderRadius: 8,
    background: "var(--app-field)", cursor: "grab", touchAction: "none",
};
const pictureStyle = ({ image, scale, offset }: CropView): CSSProperties => ({
    position: "absolute", left: 0, top: 0, width: image.naturalWidth * scale, height: image.naturalHeight * scale, maxWidth: "none",
    transform: `translate(${offset.x}px, ${offset.y}px)`, userSelect: "none", willChange: "transform",
});

function CropFrame({ src, view, onMove }: CropFrameProps) {
    const drag = useRef<CropView["offset"] | null>(null);
    if (!view) return <div style={frameStyle} />;
    const onPointerDown = (e: PointerEvent) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: view.offset.x - e.clientX, y: view.offset.y - e.clientY };
    };
    const onPointerMove = ({ clientX, clientY }: PointerEvent) => {
        if (drag.current) onMove({ x: drag.current.x + clientX, y: drag.current.y + clientY });
    };
    const onPointerUp = () => { drag.current = null; };
    return (
        <div style={frameStyle} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp}>
            <img src={src} alt="" draggable={false} style={pictureStyle(view)} />
        </div>
    );
}

const Slider = ({ label, min = 0, max, value, disabled, onChange }: SliderProps) => (
    <Form.Group className="mt-3" controlId={useId()}>
        <Form.Label className="small mb-0">{label}</Form.Label>
        <Form.Range
            min={min} max={max} step={(max - min) / 100 || 0.01} value={value} disabled={disabled}
            onChange={e => onChange(Number(e.target.value))}
        />
    </Form.Group>
);

//WCAG 2.5.7: the position sliders do what dragging does
function CropSliders({ view, onChange }: CropSlidersProps) {
    const { scale, minScale, offset } = view ?? { scale: 1, minScale: 1, offset: { x: 0, y: 0 } };
    const past = view ? overhang(view) : { x: 0, y: 0 };
    const change = (next: (view: CropView) => CropView) => { if (view) onChange(next(view)); };
    return (
        <>
            <Slider label="Zoom" min={minScale} max={minScale * MAX_ZOOM} value={scale} disabled={!view} onChange={z => change(v => zoomTo(v, z))} />
            <Slider label="Left to right" max={past.x} value={-offset.x} disabled={past.x <= 0} onChange={x => change(v => moveTo(v, { ...offset, x: -x }))} />
            <Slider label="Top to bottom" max={past.y} value={-offset.y} disabled={past.y <= 0} onChange={y => change(v => moveTo(v, { ...offset, y: -y }))} />
        </>
    );
}

function ImageCropModal({ src, onCancel, onConfirm }: ImageCropModalProps) {
    const [view, setView] = useState<CropView | null>(null);
    useEffect(() => {
        const image = new Image();
        image.onload = () => setView(fitToFrame(image));
        image.src = src;
    }, [src]);
    const confirm = () => { if (view) cropToBlob(view, onConfirm); };
    const footer = <DialogButtons onCancel={onCancel} confirm="Use image" onConfirm={confirm} disabled={!view} />;

    return (
        <DarkModal show onHide={onCancel} title="Crop image" footer={footer}>
            <p className="text-center text-body-secondary small mb-3">Drag to reposition, or use the sliders.</p>
            <CropFrame src={src} view={view} onMove={offset => setView(v => v && moveTo(v, offset))} />
            <CropSliders view={view} onChange={setView} />
        </DarkModal>
    );
}

export default ImageCropModal;
