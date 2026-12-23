interface Point {
    x: number;
    y: number;
}

export interface CropView {
    image: HTMLImageElement;
    scale: number;
    minScale: number;
    offset: Point;
}

export const FRAME = { width: 200, height: 250 };
const OUTPUT = { width: 320, height: 400 };
export const MAX_ZOOM = 4;

const between = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const overhang = ({ image, scale }: Pick<CropView, "image" | "scale">) => ({
    x: image.naturalWidth * scale - FRAME.width,
    y: image.naturalHeight * scale - FRAME.height,
});

export function moveTo(view: CropView, { x, y }: Point): CropView {
    const past = overhang(view);
    return { ...view, offset: { x: between(x, -past.x, 0), y: between(y, -past.y, 0) } };
}

export function fitToFrame(image: HTMLImageElement): CropView {
    const scale = Math.max(FRAME.width / image.naturalWidth, FRAME.height / image.naturalHeight);
    const past = overhang({ image, scale });
    return { image, scale, minScale: scale, offset: { x: -past.x / 2, y: -past.y / 2 } };
}

export function zoomTo(view: CropView, scale: number) {
    const ratio = scale / view.scale;
    const around = (centre: number, offset: number) => centre - (centre - offset) * ratio;
    return moveTo({ ...view, scale }, { x: around(FRAME.width / 2, view.offset.x), y: around(FRAME.height / 2, view.offset.y) });
}

export function cropToBlob({ image, scale, offset }: CropView, onBlob: (blob: Blob) => void) {
    const canvas = Object.assign(document.createElement("canvas"), OUTPUT);
    canvas.getContext("2d")?.drawImage(
        image, -offset.x / scale, -offset.y / scale, FRAME.width / scale, FRAME.height / scale, 0, 0, OUTPUT.width, OUTPUT.height,
    );
    canvas.toBlob(blob => { if (blob) onBlob(blob); }, "image/png");
}
