import bcrypt from "bcryptjs";

const HASH_ROUNDS = 12;

export const PASSWORD_RULE = "Password must be 8-128 characters";

export const isAcceptablePassword = (value: unknown): value is string =>
    typeof value === "string" && value.length >= 8 && value.length <= 128;

export const normaliseEmail = (value: unknown): string => (typeof value === "string" ? value.toLowerCase().trim() : "");

export const hashPassword = (password: string) => bcrypt.hash(password, HASH_ROUNDS);

export const isPasswordOf = async (user: { password?: string }, given: unknown) =>
    !!user.password && isAcceptablePassword(given) && bcrypt.compare(given, user.password);
