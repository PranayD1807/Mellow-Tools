import mongoose, { Schema } from "mongoose";
import modelOptions from "./model.options.js";

const tagSchema = new mongoose.Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    name: {
        type: String,
        required: true,
    },
    color: {
        type: String,
        default: "#3182ce",
    },
    isDeleting: {
        type: Boolean,
        default: false,
        select: false,
    },
}, {
    ...modelOptions,
});

tagSchema.index({ user: 1 });

const tagModel = mongoose.model("Tag", tagSchema);
export default tagModel;
