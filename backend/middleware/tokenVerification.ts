import jwt from "jsonwebtoken";
import type { RequestHandler } from "express";

export const tokenVerification: RequestHandler = (req, res, next) => {
    const header = req.headers.authorization;
    if (!header) return res.status(401).json({ message: "No token" });

    const [scheme, token, ...rest] = header.split(" ");
    if (scheme !== "Bearer" || token === undefined || rest.length > 0) {
        return res.status(401).json({ message: "Malformed authorization header" });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET ?? "");
        if (typeof decoded === "string" || typeof decoded.userID !== "string") throw new Error("Token names no user");
        req.userID = decoded.userID;
    } catch (err) {
        if (err instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ code: "TOKEN_EXPIRED", message: "Token expired" });
        }
        return res.status(401).json({ code: "INVALID_TOKEN", message: "Invalid token" });
    }
    next();
};
