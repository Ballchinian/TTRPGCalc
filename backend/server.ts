import "./config/env.ts";
import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { tokenVerification } from "./middleware/tokenVerification.ts";
import cookieParser from "cookie-parser";
import { jsonBody } from "./middleware/jsonBody.ts";
import { FRONTEND_BASE_URL } from "./config/mainConfig.ts";
import characterRoutes from "./routes/characterRoutes.ts";
import battleRoutes from "./routes/battleRoutes.ts";
import actionRoutes from "./routes/actionRoutes.ts";
import authRoutes from "./routes/authRoutes.ts";
import importRoutes from "./routes/importRoutes.ts";

const app = express();
const PORT = process.env.PORT || 5000;

//Railway puts one proxy in front of the app. Without this every visitor shares one rate limit, and `true` could be spoofed.
app.set("trust proxy", 1);

//The API only serves JSON, to a frontend on another origin, so these three would protect nothing or block it
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
}));

const allowedOrigins = [
    FRONTEND_BASE_URL,
    "http://localhost:3000",
    "http://localhost:5173",
];

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true
}));

app.use(jsonBody("50kb"));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/actions", tokenVerification, actionRoutes);
app.use("/api/characters", tokenVerification, characterRoutes);
app.use("/api/battles", tokenVerification, battleRoutes);
app.use("/api/import", tokenVerification, importRoutes);

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

//Express only treats a handler as the error one when it takes four arguments
const answerError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(err.status ?? 500).json({ error: err.message ?? "Internal server error" });
};
app.use(answerError);

//Exits on failure so that Railway restarts it
mongoose.connect(process.env.MONGO_URI ?? "")
    .then(() => {
        console.log("MongoDB connected");
        app.listen(PORT, (err) => {
            if (err) throw err;
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch((err) => { console.error(err); process.exit(1); });