import { useEffect, useState, type ChangeEvent } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";

type Upload = { url: string; error?: undefined } | { error: string; url?: undefined };

interface PortraitUploadSetup {
    onUploaded: (url: string) => void;
    onError: (problem: string) => void;
}

export type PortraitUpload = ReturnType<typeof usePortraitUpload>;

const FAILED = "Image upload failed. Please try again.";

async function uploadPortrait(blob: Blob): Promise<Upload> {
    const body = new FormData();
    body.append("image", blob, "portrait.png");
    const res = await apiFetch(`${BACKEND_BASE_URL}/characters/upload`, { method: "POST", body });
    if (!res) return { error: "Session expired. Please refresh." };
    return res.ok ? { url: (await res.json()).url } : { error: FAILED };
}

export function usePortraitUpload({ onUploaded, onError }: PortraitUploadSetup) {
    const [uploading, setUploading] = useState(false);
    const [previewUrl, setPreviewUrl] = useState("");
    const [cropSrc, setCropSrc] = useState<string | null>(null);
    useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
    useEffect(() => () => { if (cropSrc) URL.revokeObjectURL(cropSrc); }, [cropSrc]);

    const selectImage = ({ target }: ChangeEvent<HTMLInputElement>) => {
        const file = target.files?.[0];
        //Cleared so picking the same file again still fires a change
        target.value = "";
        if (file) setCropSrc(URL.createObjectURL(file));
    };
    const cancelCrop = () => setCropSrc(null);

    const uploadCropped = async (blob: Blob) => {
        cancelCrop();
        setPreviewUrl(URL.createObjectURL(blob));
        setUploading(true);
        try {
            const { url, error } = await uploadPortrait(blob);
            if (error !== undefined) { onError(error); return; }
            onUploaded(url);
            setPreviewUrl("");
        } catch (err) {
            console.error("Error uploading image:", err);
            onError(FAILED);
            setPreviewUrl("");
        } finally {
            setUploading(false);
        }
    };

    return { uploading, previewUrl, cropSrc, selectImage, cancelCrop, uploadCropped };
}
