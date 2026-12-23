import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
//dotenv must be called here because this module loads before server.js finishes configuring env
import dotenv from "dotenv";
dotenv.config({ quiet: true });

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

const fileFilter = (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Invalid file type. Only JPEG and PNG are allowed."), false);
};

//Held in memory because uploadToCloudinary streams the buffer, with no storage adapter in between
export const parser = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter });

export const uploadToCloudinary = (buffer) =>
    new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder: "characters", allowed_formats: ["jpg", "png"] },
            (err, result) => (err ? reject(err) : resolve(result.secure_url)),
        );
        stream.end(buffer);
    });
