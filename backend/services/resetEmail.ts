import nodemailer from "nodemailer";
import { FRONTEND_BASE_URL } from "../config/mainConfig.ts";

const SMTPS_PORT = 465;
const port = Number(process.env.SMTP_PORT) || 587;

//Any SMTP service when SMTP_HOST is set, otherwise Gmail. Shared so the connections are reused.
const transporter = process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        //Other ports start plain and upgrade once connected
        secure: port === SMTPS_PORT,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
    : nodemailer.createTransport({
        service: "gmail",
        auth: { user: process.env.EMAIL_USERNAME, pass: process.env.EMAIL_PASSWORD },
    });

const sender = process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.EMAIL_USERNAME;

export const sendResetEmail = (to: string, token: string) => transporter.sendMail({
    from: sender,
    to,
    subject: "Password Reset Request",
    html: `<p>Click <a href="${FRONTEND_BASE_URL}/reset-password/${token}">here</a> to reset your password. Link expires in 1 hour.</p>`,
});
