import mongoose, { Schema } from "mongoose";
import modelOptions from "./model.options.js";

function getTodayUtcMidnight() {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

const diarySchema = new mongoose.Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    title: {
        type: String,
        default: "",
    },
    content: {
        type: String,
        required: true,
    },
    tags: [{
        type: Schema.Types.ObjectId,
        ref: "Tag",
    }],
    entryDate: {
        type: Date,
        required: true,
        default: getTodayUtcMidnight,
    },
    isFavorite: {
        type: Boolean,
        default: false,
    },
    mood: {
        type: String,
    },
}, {
    ...modelOptions,
});

diarySchema.index({ user: 1, entryDate: -1 });
diarySchema.index({ user: 1, tags: 1 });

const diaryModel = mongoose.model("Diary", diarySchema);
export default diaryModel;
