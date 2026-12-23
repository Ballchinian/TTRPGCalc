import { useEffect, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";

export function usePortraitUpload({ setImgUrl, setErrors }) {
    const [uploading, setUploading] = useState(false);
    const [previewUrl, setPreviewUrl] = useState("");
    const [cropSrc, setCropSrc] = useState(null);
    useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

    const selectImage = (e) => {
        const file = e.target.files[0];
        //Cleared so picking the same file again still fires a change
        e.target.value = "";
        if (file) setCropSrc(URL.createObjectURL(file));
    };

    const cancelCrop = () => {
        if (cropSrc) URL.revokeObjectURL(cropSrc);
        setCropSrc(null);
    };

    const uploadCropped = async (blob) => {
        cancelCrop();
        setPreviewUrl(URL.createObjectURL(blob));
        setUploading(true);
        const formData = new FormData();
        formData.append("image", blob, "portrait.png");
        try {
            const res = await apiFetch(`${BACKEND_BASE_URL}/characters/upload`, { method: "POST", body: formData });
            if (!res) { setErrors({ server: "Session expired. Please refresh." }); return; }
            if (!res.ok) { setErrors({ server: "Image upload failed. Please try again." }); return; }
            const data = await res.json();
            setImgUrl(data.url);
            setPreviewUrl("");
        } catch (err) {
            console.error("Error uploading image:", err);
            setErrors(prev => ({ ...prev, server: "Image upload failed. Please try again." }));
            setPreviewUrl("");
        } finally {
            setUploading(false);
        }
    };

    return { uploading, previewUrl, cropSrc, selectImage, cancelCrop, uploadCropped };
}
