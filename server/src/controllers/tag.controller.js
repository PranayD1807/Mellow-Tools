import { createOne, updateOne, getAll, getOne, bulkUpdate } from "./handlerFactory.js";
import tagModel from "../models/tag.model.js";
import bookmarkModel from "../models/bookmark.model.js";
import noteModel from "../models/note.model.js";
import textTemplateModel from "../models/textTemplate.model.js";
import diaryModel from "../models/diary.model.js";
import catchAsync from "../utils/catchAsync.js";
import AppError from "../utils/appError.js";

export const createTag = (req, res, next) => {
    req.body.user = req.user.id;
    return createOne(tagModel)(req, res, next);
};

export const updateTag = (req, res, next) => {
    const userFilter = { user: req.user.id, isDeleting: { $ne: true } };
    const allowedFields = ["name", "color"];
    return updateOne(tagModel, userFilter, allowedFields)(req, res, next);
};

export const getAllTags = (req, res, next) => {
    const preFilter = { user: req.user.id, isDeleting: { $ne: true } };
    const searchableFields = ["name"];
    return getAll(tagModel, preFilter, searchableFields)(req, res, next);
};

export const getTag = (req, res, next) => {
    const preFilter = { user: req.user.id, isDeleting: { $ne: true } };
    return getOne(tagModel, null, preFilter)(req, res, next);
};

export const deleteTag = catchAsync(async (req, res, next) => {
    // Mark as deleting first so failed cleanups remain retryable and concurrent writes see it.
    const doc = await tagModel.findOneAndUpdate(
        {
            _id: req.params.id,
            user: req.user.id,
        },
        { $set: { isDeleting: true } },
        { new: true }
    );

    if (!doc) {
        return next(new AppError("No document found with that ID", 404));
    }

    await Promise.all([
        bookmarkModel.updateMany({ user: req.user.id, tags: doc._id }, { $pull: { tags: doc._id } }),
        noteModel.updateMany({ user: req.user.id, tags: doc._id }, { $pull: { tags: doc._id } }),
        textTemplateModel.updateMany({ user: req.user.id, tags: doc._id }, { $pull: { tags: doc._id } }),
        diaryModel.updateMany({ user: req.user.id, tags: doc._id }, { $pull: { tags: doc._id } }),
    ]);

    await tagModel.deleteOne({ _id: doc._id, user: req.user.id });

    res.status(204).json({
        status: "success",
        data: null,
    });
});

const validateTagBulkUpdates = (updates) => {
    for (const update of updates) {
        const { data } = update;
        if (Object.prototype.hasOwnProperty.call(data, "name")) {
            if (typeof data.name !== "string" || data.name.trim().length === 0) {
                return new AppError("Tag name must be a non-empty string", 400);
            }
        }
        if (Object.prototype.hasOwnProperty.call(data, "color")) {
            if (typeof data.color !== "string" || data.color.trim().length === 0) {
                return new AppError("Tag color must be a non-empty string", 400);
            }
        }
    }
    return null;
};

export const bulkUpdateTags = (req, res, next) => {
    const preFilter = { user: req.user.id, isDeleting: { $ne: true } };
    return bulkUpdate(tagModel, preFilter, {
        allowedFields: ["name", "color"],
        validateUpdates: validateTagBulkUpdates,
    })(req, res, next);
};
