import { createOne, updateOne, getAll, getOne, deleteOne, bulkUpdate } from "./handlerFactory.js";
import textTemplateModel from "../models/textTemplate.model.js";
import catchAsync from "../utils/catchAsync.js";
import { validateUserTags } from "../utils/tagValidator.js";

export const createTextTemplate = catchAsync(async (req, res, next) => {
    const tagError = await validateUserTags(req.body.tags, req.user.id);
    if (tagError) return next(tagError);

    req.body.user = req.user.id;
    return createOne(textTemplateModel)(req, res, next);
});

export const updateTextTemplate = catchAsync(async (req, res, next) => {
    const tagError = await validateUserTags(req.body.tags, req.user.id);
    if (tagError) return next(tagError);

    const userFilter = { user: req.user.id };
    const allowedFields = ['title', 'content', 'placeholders', 'tags'];
    return updateOne(textTemplateModel, userFilter, allowedFields)(req, res, next);
});

export const getAllTextTemplates = (req, res, next) => {
    const preFilter = { user: req.user.id };
    const searchableFields = ['title', 'tag', 'defaultText'];
    return getAll(textTemplateModel, preFilter, searchableFields)(req, res, next);
};

export const getTextTemplate = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return getOne(textTemplateModel, null, preFilter)(req, res, next);
};

export const deleteTextTemplate = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return deleteOne(textTemplateModel, preFilter)(req, res, next);
};

export const bulkUpdateTextTemplates = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return bulkUpdate(textTemplateModel, preFilter)(req, res, next);
};
