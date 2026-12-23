import express from "express";
import { rateLimit } from "express-rate-limit";
import { login, register, refresh, logout } from "../controllers/authController.ts";
import { googleLogin, facebookLogin } from "../controllers/oauthController.ts";
import { requestResetPassword, confirmResetPassword } from "../controllers/passwordController.ts";

const router = express.Router();

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests, please try again later." },
});

//The frontend refreshes silently on expiry, so the strict limit would lock out users with several tabs open
const sessionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests, please try again later." },
});

router.post("/login", authLimiter, login);
router.post("/google", authLimiter, googleLogin);
router.post("/facebook", authLimiter, facebookLogin);
router.post("/register", authLimiter, register);
router.post("/request-reset-password", authLimiter, requestResetPassword);
router.post("/confirm-reset-password", authLimiter, confirmResetPassword);
router.post("/refresh", sessionLimiter, refresh);
router.post("/logout", sessionLimiter, logout);

export default router;
