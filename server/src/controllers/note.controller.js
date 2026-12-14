import { createOne, updateOne, getAll, getOne, deleteOne, bulkUpdate } from "./handlerFactory.js";
import noteModel from "../models/note.model.js";
import catchAsync from "../utils/catchAsync.js";
import { validateUserTags } from "../utils/tagValidator.js";

export const createNote = catchAsync(async (req, res, next) => {
    const tagError = await validateUserTags(req.body.tags, req.user.id);
    if (tagError) return next(tagError);

    req.body.user = req.user.id;
    return createOne(noteModel)(req, res, next);
});

export const updateNote = catchAsync(async (req, res, next) => {
    const tagError = await validateUserTags(req.body.tags, req.user.id);
    if (tagError) return next(tagError);

    const userFilter = { user: req.user.id };
    const allowedFields = ['title', 'text', 'tags'];
    return updateOne(noteModel, userFilter, allowedFields)(req, res, next);
});

export const getAllNotes = (req, res, next) => {
    const preFilter = { user: req.user.id };
    const searchableFields = ['title', 'text'];
    return getAll(noteModel, preFilter, searchableFields)(req, res, next);
};

export const getNote = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return getOne(noteModel, null, preFilter)(req, res, next);
};

export const deleteNote = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return deleteOne(noteModel, preFilter)(req, res, next);
};

export const bulkUpdateNotes = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return bulkUpdate(noteModel, preFilter)(req, res, next);
};
