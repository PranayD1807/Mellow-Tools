import mongoose from "mongoose";
import { createOne, updateOne, getAll, getOne, deleteOne, bulkUpdate } from "./handlerFactory.js";
import bookmarkModel from "../models/bookmark.model.js";
import tagModel from "../models/tag.model.js";
import catchAsync from "../utils/catchAsync.js";
import AppError from "../utils/appError.js";

const validateUserTags = async (tags, userId) => {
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

export const createBookmark = catchAsync(async (req, res, next) => {
    const tagError = await validateUserTags(req.body.tags, req.user.id);
    if (tagError) return next(tagError);

    req.body.user = req.user.id;
    return createOne(bookmarkModel)(req, res, next);
});

export const updateBookmark = catchAsync(async (req, res, next) => {
    const tagError = await validateUserTags(req.body.tags, req.user.id);
    if (tagError) return next(tagError);

    const userFilter = { user: req.user.id };
    const allowedFields = ["label", "note", "url", "logoUrl", "tags"];
    return updateOne(bookmarkModel, userFilter, allowedFields)(req, res, next);
});

export const getAllBookmarks = (req, res, next) => {
    const preFilter = { user: req.user.id };
    const searchableFields = ["label", "url", "note"];
    return getAll(bookmarkModel, preFilter, searchableFields)(req, res, next);
};

export const getBookmark = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return getOne(bookmarkModel, null, preFilter)(req, res, next);
};

export const deleteBookmark = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return deleteOne(bookmarkModel, preFilter)(req, res, next);
};

export const bulkUpdateBookmarks = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return bulkUpdate(bookmarkModel, preFilter)(req, res, next);
};
