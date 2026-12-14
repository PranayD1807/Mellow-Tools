import { getAll, getOne, deleteOne } from "./handlerFactory.js";
import bookmarkModel from "../models/bookmark.model.js";
import {
    createTaggedResource,
    updateTaggedResource,
    bulkUpdateTaggedResource,
} from "../utils/tagValidator.js";

const BOOKMARK_ALLOWED_FIELDS = ["label", "note", "url", "logoUrl", "tags"];

export const createBookmark = createTaggedResource(bookmarkModel);

export const updateBookmark = updateTaggedResource(bookmarkModel, BOOKMARK_ALLOWED_FIELDS);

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

export const bulkUpdateBookmarks = bulkUpdateTaggedResource(bookmarkModel, BOOKMARK_ALLOWED_FIELDS);
