import { getAll, getOne, deleteOne } from "./handlerFactory.js";
import noteModel from "../models/note.model.js";
import {
    createTaggedResource,
    updateTaggedResource,
    bulkUpdateTaggedResource,
} from "../utils/tagValidator.js";

const NOTE_ALLOWED_FIELDS = ['title', 'text', 'tags'];

export const createNote = createTaggedResource(noteModel);

export const updateNote = updateTaggedResource(noteModel, NOTE_ALLOWED_FIELDS);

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

export const bulkUpdateNotes = bulkUpdateTaggedResource(noteModel, NOTE_ALLOWED_FIELDS);
