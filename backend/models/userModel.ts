import mongoose, { type HydratedDocument } from "mongoose";

export interface StoredUser {
    email: string;
    name: string;
    password?: string;
    googleId?: string;
    facebookId?: string;
    resetToken?: string | null;
    resetTokenExpiry?: Date | null;
}

export type UserDocument = HydratedDocument<StoredUser>;
export type ProviderField = "googleId" | "facebookId";

const userSchema = new mongoose.Schema<StoredUser>({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    name: { type: String, required: true, maxlength: 128 },
    //Accounts made through Google or Facebook have no password
    password: { type: String, maxlength: 256, select: false },
    googleId: { type: String },
    facebookId: { type: String },
    resetToken: { type: String, select: false },
    resetTokenExpiry: { type: Date, select: false }
}, { timestamps: true });

userSchema.index({ resetToken: 1 }, { sparse: true });
//Sparse, so accounts without a provider id do not collide on the unique index
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
userSchema.index({ facebookId: 1 }, { unique: true, sparse: true });

const User = mongoose.model("User", userSchema);
export default User;
