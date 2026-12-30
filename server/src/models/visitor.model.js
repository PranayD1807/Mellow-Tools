import mongoose from "mongoose";
import modelOptions from "./model.options.js";

const visitorSchema = new mongoose.Schema(
    {
        visitorId: {
            type: String,
            required: true,
            unique: true,
            index: true,
            trim: true,
            maxlength: 128,
        },
        firstSeenAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
        lastSeenAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
        sessionCount: {
            type: Number,
            min: 0,
        },
        pageViewCount: {
            type: Number,
            min: 0,
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true,
        },
        converted: {
            type: Boolean,
            default: false,
            index: true,
        },
        convertedAt: {
            type: Date,
            default: null,
        },
    },
    modelOptions
);

const visitorModel = mongoose.model("Visitor", visitorSchema);

export default visitorModel;
