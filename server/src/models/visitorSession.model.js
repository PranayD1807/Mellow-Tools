import mongoose from "mongoose";
import modelOptions from "./model.options.js";

const visitorSessionSchema = new mongoose.Schema(
    {
        sessionId: {
            type: String,
            required: true,
            unique: true,
            index: true,
            trim: true,
            maxlength: 128,
        },
        visitorId: {
            type: String,
            required: true,
            index: true,
            trim: true,
            maxlength: 128,
        },
        startedAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
        lastSeenAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
        pageViews: {
            type: Number,
            min: 1,
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    modelOptions
);

const visitorSessionModel = mongoose.model("VisitorSession", visitorSessionSchema);

export default visitorSessionModel;
