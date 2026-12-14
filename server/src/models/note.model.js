import mongoose, { Schema } from "mongoose";
import modelOptions from "./model.options.js";

const noteSchema = new mongoose.Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    title: {
        type: String,
        required: true,
    },
    text: {
        type: String,
        required: true,
    },
    tags: [{
        type: Schema.Types.ObjectId,
        ref: "Tag",
    }],
}, {
    ...modelOptions,
});

const noteModel = mongoose.model("Note", noteSchema);
export default noteModel;
