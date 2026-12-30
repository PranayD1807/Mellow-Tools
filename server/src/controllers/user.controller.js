
import userModel from "../models/user.model.js";
import authModel from "../models/auth.model.js";
import jsonwebtoken from "jsonwebtoken";
import AppError from "../utils/appError.js";
import catchAsync from "../utils/catchAsync.js";
import otplib from 'otplib';
const { authenticator } = otplib;
import QRCode from 'qrcode';
import { linkVisitorToUser } from "./analytics.controller.js";

const generateTokens = (userId) => {
    const token = jsonwebtoken.sign(
        { data: userId },
        process.env.TOKEN_SECRET,
        { expiresIn: "24h" }
    );

    const refreshToken = jsonwebtoken.sign(
        { data: userId },
        process.env.TOKEN_SECRET,
        { expiresIn: "7d" }
    );
    return { token, refreshToken };
};

export const signup = catchAsync(async (req, res) => {
    const { email, password, displayName, encryptedAESKey, passwordKeySalt } = req.body;

    if (!encryptedAESKey || !passwordKeySalt) {
        throw new AppError("Encryption keys are required.", 400);
    }

    if (req.body.isAdmin !== undefined) {
        throw new AppError("You cannot assign admin privileges via this API.", 403);
    }

    const user = new userModel({ displayName, email });
    await user.save();

    const auth = new authModel({ user: user.id });
    auth.setPassword(password);
    auth.encryptedAESKey = encryptedAESKey;
    auth.passwordKeySalt = passwordKeySalt;
    auth.encryptionStatus = "ENCRYPTED";
    await auth.save();

    const { token, refreshToken } = generateTokens(user.id);
    await linkVisitorToUser(req.body.visitorId || req.get("x-visitor-id"), user.id, { isSignup: true });

    // Convert Mongoose document to plain object so we can attach extra fields
    const userData = user.toObject();
    userData.passwordKeySalt = passwordKeySalt;
    userData.encryptedAESKey = encryptedAESKey;
    userData.encryptionStatus = auth.encryptionStatus;

    res.status(201).json({
        status: "success",
        data: userData,
        token: token,
        refreshToken: refreshToken,
        message: "Signed-up successfully.",
    });
});

export const signin = catchAsync(async (req, res) => {
    const { email, password } = req.body;

    const user = await userModel.findOne({ email });
    if (!user) throw new AppError("User not exist", 400);

    const auth = await authModel.findOne({ user: user.id }).select("+password +salt +twoFactorSecret +isTwoFactorEnabled +encryptedAESKey +passwordKeySalt");

    if (!auth) throw new AppError("Authentication record missing. Contact support.", 500);

    if (!auth.validPassword(password)) throw new AppError("Wrong password", 400);

    if (auth.isTwoFactorEnabled) {
        return res.status(200).json({
            status: "2fa_required",
            userId: user.id,
            message: "Two-factor authentication required"
        });
    }

    const { token, refreshToken } = generateTokens(user.id);
    await linkVisitorToUser(req.body.visitorId || req.get("x-visitor-id"), user.id, { isSignup: false });

    // Convert Mongoose document to plain object so we can attach extra fields
    const userData = user.toObject();
    userData.passwordKeySalt = auth.passwordKeySalt;
    userData.encryptedAESKey = auth.encryptedAESKey;
    userData.encryptionStatus = auth.encryptionStatus; // Add encryption status

    res.status(200).json({
        status: "success",
        data: userData,
        message: "Signed-in successfully.",
        token: token,
        refreshToken: refreshToken,
    });
});

export const updatePassword = catchAsync(async (req, res) => {
    const { password, newPassword, encryptedAESKey, passwordKeySalt } = req.body;

    const auth = await authModel.findOne({ user: req.user.id }).select("+password +salt");
    if (!auth) throw new AppError("Unauthorized", 401);

    if (!auth.validPassword(password)) throw new AppError("Wrong password", 400);

    auth.setPassword(newPassword);

    // For ENCRYPTED or MIGRATED accounts, enforce strict key rotation requirement
    if (auth.encryptionStatus === "ENCRYPTED" || auth.encryptionStatus === "MIGRATED") {
        if (!encryptedAESKey || !passwordKeySalt) {
            throw new AppError("Encrypted accounts require key rotation", 400);
        }
        // Update both keys
        auth.encryptedAESKey = encryptedAESKey;
        auth.passwordKeySalt = passwordKeySalt;
    } else {
        // Legacy behavior: update keys only if provided
        if (encryptedAESKey && passwordKeySalt) {
            auth.encryptedAESKey = encryptedAESKey;
            auth.passwordKeySalt = passwordKeySalt;
        }
    }

    await auth.save();

    res.status(200).json({
        status: "success",
        message: "Password updated successfully.",
    });
});

export const migrateEncryption = catchAsync(async (req, res) => {
    const { password, encryptedAESKey, passwordKeySalt } = req.body;

    const auth = await authModel.findOne({ user: req.user.id }).select("+password +salt +encryptedAESKey +passwordKeySalt");
    if (!auth) throw new AppError("User not found", 404);

    if (!auth.validPassword(password)) {
        throw new AppError("Wrong password. Verification failed.", 400);
    }

    // Failsafe: If already migrated or encrypted, do NOT overwrite keys if they exist.
    // Instead, return the existing keys so the client can sync.
    if (auth.encryptionStatus === "MIGRATED" || auth.encryptionStatus === "ENCRYPTED") {
        if (auth.encryptedAESKey && auth.passwordKeySalt) {
            return res.status(200).json({
                status: "success",
                message: "User already migrated. Syncing existing keys.",
                data: {
                    encryptedAESKey: auth.encryptedAESKey,
                    passwordKeySalt: auth.passwordKeySalt,
                    encryptionStatus: auth.encryptionStatus
                }
            });
        }

        console.warn(`[EncryptionMigration] User ${auth.user} has status ${auth.encryptionStatus} but missing keys. Proceeding with migration/recovery. Keys present: encryptedAESKey=${!!auth.encryptedAESKey}, passwordKeySalt=${!!auth.passwordKeySalt}`);
    }

    if (!encryptedAESKey || !passwordKeySalt) {
        throw new AppError("Encryption keys are required for migration.", 400);
    }

    auth.encryptedAESKey = encryptedAESKey;
    auth.passwordKeySalt = passwordKeySalt;
    auth.encryptionStatus = "MIGRATED";

    await auth.save();

    res.status(200).json({
        status: "success",
        message: "Encryption migrated successfully.",
    });
});

export const getInfo = catchAsync(async (req, res) => {
    const user = await userModel.findById(req.user.id);
    if (!user) throw new AppError("User not found", 404);

    const auth = await authModel.findOne({ user: req.user.id });
    const userData = user.getCleanData();
    userData.isTwoFactorEnabled = auth ? auth.isTwoFactorEnabled : false;

    res.status(200).json({
        status: "success",
        data: userData
    });
});

export const refreshToken = catchAsync(async (req, res) => {
    const { refreshToken } = req.body;
    if (!refreshToken) throw new AppError("Refresh token required", 400);

    const decoded = jsonwebtoken.verify(refreshToken, process.env.TOKEN_SECRET);
    if (!decoded.data) throw new AppError("Invalid token payload", 401);

    const user = await userModel.findById(decoded.data);
    if (!user) throw new AppError("User not found", 404);

    const { token: newToken, refreshToken: newRefreshToken } = generateTokens(user.id);

    res.status(200).json({
        status: "success",
        token: newToken,
        refreshToken: newRefreshToken,
        message: "Token refreshed successfully.",
    });
});

// 2FA Endpoints

export const generate2FA = catchAsync(async (req, res) => {
    const secret = authenticator.generateSecret();
    const auth = await authModel.findOne({ user: req.user.id });
    if (!auth) throw new AppError("User not found", 404);

    auth.twoFactorSecret = secret;
    await auth.save();

    const otpauth = authenticator.keyuri(req.user.email, "MellowTools", secret);
    const imageUrl = await QRCode.toDataURL(otpauth);

    res.status(200).json({
        status: "success",
        data: {
            secret,
            qrCode: imageUrl
        }
    });
});

export const verify2FA = catchAsync(async (req, res) => {
    const { token } = req.body;
    const auth = await authModel.findOne({ user: req.user.id }).select("+twoFactorSecret");
    if (!auth) throw new AppError("User not found", 404);

    const isValid = authenticator.check(token, auth.twoFactorSecret);
    if (!isValid) throw new AppError("Invalid verification code", 400);

    auth.isTwoFactorEnabled = true;
    await auth.save();

    res.status(200).json({
        status: "success",
        message: "Two-factor authentication enabled successfully."
    });
});

export const validate2FA = catchAsync(async (req, res) => {
    const { userId, token } = req.body;

    const user = await userModel.findById(userId);
    if (!user) throw new AppError("User not found", 404);

    const auth = await authModel.findOne({ user: userId }).select("+twoFactorSecret +isTwoFactorEnabled +encryptedAESKey +passwordKeySalt");
    if (!auth || !auth.isTwoFactorEnabled) throw new AppError("2FA not enabled", 400);

    const isValid = authenticator.check(token, auth.twoFactorSecret);
    if (!isValid) throw new AppError("Invalid code", 400);

    const tokens = generateTokens(userId);
    await linkVisitorToUser(req.body.visitorId || req.get("x-visitor-id"), userId, { isSignup: false });

    // Convert Mongoose document to plain object so we can attach extra fields
    const userData = user.toObject();
    userData.passwordKeySalt = auth.passwordKeySalt;
    userData.encryptedAESKey = auth.encryptedAESKey;
    userData.encryptionStatus = auth.encryptionStatus; // Add encryption status

    res.status(200).json({
        status: "success",
        data: userData,
        message: "Signed-in successfully.",
        token: tokens.token,
        refreshToken: tokens.refreshToken
    });
});


export const disable2FA = catchAsync(async (req, res) => {
    const auth = await authModel.findOne({ user: req.user.id });
    if (!auth) throw new AppError("User not found", 404);

    auth.isTwoFactorEnabled = false;
    auth.twoFactorSecret = undefined;
    await auth.save();

    res.status(200).json({
        status: "success",
        message: "Two-factor authentication disabled."
    });
});

export const updateEncryptionStatus = catchAsync(async (req, res) => {
    const { encryptionStatus } = req.body;

    // Explicit validation for encryptionStatus
    const allowedStatuses = ["UNENCRYPTED", "MIGRATED", "ENCRYPTED"];
    if (typeof encryptionStatus !== "string" || !allowedStatuses.includes(encryptionStatus)) {
        throw new AppError(`Invalid encryption status. Must be one of: ${allowedStatuses.join(", ")}`, 400);
    }

    const auth = await authModel.findOne({ user: req.user.id }).select("+encryptedAESKey +passwordKeySalt");
    if (!auth) throw new AppError("User not found", 404);

    if (encryptionStatus === "ENCRYPTED" && (!auth.encryptedAESKey || !auth.passwordKeySalt)) {
        throw new AppError("Cannot set status to ENCRYPTED without encryption keys.", 400);
    }

    auth.encryptionStatus = encryptionStatus;
    await auth.save();

    res.status(200).json({
        status: "success",
        message: "Encryption status updated successfully."
    });
});
