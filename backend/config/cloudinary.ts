import "./env.ts";
import { v2 as cloudinary } from "cloudinary";
import multer, { type Options } from "multer";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

const fileFilter: Options["fileFilter"] = (_req, file, cb) => {
    if (["image/jpeg", "image/png"].includes(file.mimetype)) cb(null, true);
    else cb(new Error("Invalid file type. Only JPEG and PNG are allowed."));
};

//Held in memory because uploadToCloudinary streams the buffer, with no storage adapter in between
export const parser = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter });

export const uploadToCloudinary = (buffer: Buffer) =>
    new Promise<string>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder: "characters", allowed_formats: ["jpg", "png"] },
            (err, result) => (result ? resolve(result.secure_url) : reject(err ?? new Error("Cloudinary returned no image"))),
        );
        stream.end(buffer);
    });
