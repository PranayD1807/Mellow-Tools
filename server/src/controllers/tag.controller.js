import { createOne, updateOne, getAll, getOne, bulkUpdate } from "./handlerFactory.js";
import tagModel from "../models/tag.model.js";
import bookmarkModel from "../models/bookmark.model.js";
import noteModel from "../models/note.model.js";
import textTemplateModel from "../models/textTemplate.model.js";
import catchAsync from "../utils/catchAsync.js";
import AppError from "../utils/appError.js";

export const createTag = (req, res, next) => {
    req.body.user = req.user.id;
    return createOne(tagModel)(req, res, next);
};

export const updateTag = (req, res, next) => {
    const userFilter = { user: req.user.id };
    const allowedFields = ["name", "color"];
    return updateOne(tagModel, userFilter, allowedFields)(req, res, next);
};

export const getAllTags = (req, res, next) => {
    const preFilter = { user: req.user.id };
    const searchableFields = ["name"];
    return getAll(tagModel, preFilter, searchableFields)(req, res, next);
};

export const getTag = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return getOne(tagModel, null, preFilter)(req, res, next);
};

export const deleteTag = catchAsync(async (req, res, next) => {
    const doc = await tagModel.findOneAndDelete({
        _id: req.params.id,
        user: req.user.id,
    });

    if (!doc) {
        return next(new AppError("No document found with that ID", 404));
    }

    await Promise.all([
        bookmarkModel.updateMany({ user: req.user.id, tags: doc._id }, { $pull: { tags: doc._id } }),
        noteModel.updateMany({ user: req.user.id, tags: doc._id }, { $pull: { tags: doc._id } }),
        textTemplateModel.updateMany({ user: req.user.id, tags: doc._id }, { $pull: { tags: doc._id } }),
    ]);

    res.status(204).json({
        status: "success",
        data: null,
    });
});

export const bulkUpdateTags = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return bulkUpdate(tagModel, preFilter)(req, res, next);
};
