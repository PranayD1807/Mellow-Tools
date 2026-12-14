import mongoose from "mongoose";
import tagModel from "../models/tag.model.js";
import AppError from "./appError.js";

export const validateUserTags = async (tags, userId) => {
    if (tags === undefined) return null;
    if (!Array.isArray(tags)) {
        return new AppError("Tags must be an array of tag IDs", 400);
    }
    const uniqueTagIds = [...new Set(tags.map(String))];
    if (uniqueTagIds.length === 0) return null;

    if (uniqueTagIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        return new AppError("Invalid tag ID", 400);
    }

    const count = await tagModel.countDocuments({
        _id: { $in: uniqueTagIds },
        user: userId,
    });
    if (count !== uniqueTagIds.length) {
        return new AppError("One or more tags do not exist or do not belong to you", 400);
    }

    return null;
};
