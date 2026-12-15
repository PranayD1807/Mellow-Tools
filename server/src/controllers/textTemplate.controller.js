import { getAll, getOne, deleteOne } from "./handlerFactory.js";
import textTemplateModel from "../models/textTemplate.model.js";
import {
    createTaggedResource,
    updateTaggedResource,
    bulkUpdateTaggedResource,
} from "../utils/tagValidator.js";

const TEXT_TEMPLATE_ALLOWED_FIELDS = ['title', 'content', 'placeholders', 'tags'];

export const createTextTemplate = createTaggedResource(textTemplateModel);

export const updateTextTemplate = updateTaggedResource(textTemplateModel, TEXT_TEMPLATE_ALLOWED_FIELDS);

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

export const bulkUpdateTextTemplates = bulkUpdateTaggedResource(textTemplateModel, TEXT_TEMPLATE_ALLOWED_FIELDS);
