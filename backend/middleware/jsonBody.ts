import express, { type RequestHandler } from "express";

//Express leaves req.body undefined when a request has no body, and the controllers destructure it
export const jsonBody = (limit: string): RequestHandler[] => [
    express.json({ limit }),
    (req, _res, next) => {
        req.body ??= {};
        next();
    },
];
