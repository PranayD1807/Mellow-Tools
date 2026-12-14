import mongoose from "mongoose";
import tagModel from "../models/tag.model.js";
import AppError from "./appError.js";
import catchAsync from "./catchAsync.js";
import { createOne, updateOne, bulkUpdate } from "../controllers/handlerFactory.js";

/**
 * Extract unique string tag IDs and validate array/ObjectId shape.
 * Returns { uniqueTagIds, error }.
 */
const parseTagIds = (tags) => {
    if (tags === undefined) return { uniqueTagIds: [], error: null };
    if (!Array.isArray(tags)) {
        return { uniqueTagIds: [], error: new AppError("Tags must be an array of tag IDs", 400) };
    }
    const uniqueTagIds = [...new Set(tags.map(String))];
    if (uniqueTagIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        return { uniqueTagIds: [], error: new AppError("Invalid tag ID", 400) };
    }
    return { uniqueTagIds, error: null };
};

/**
 * Verify that all provided tag IDs exist, belong to userId, and are not being deleted.
 */
export const validateUserTags = async (tags, userId) => {
    const { uniqueTagIds, error } = parseTagIds(tags);
    if (error) return error;
    if (uniqueTagIds.length === 0) return null;

    const count = await tagModel.countDocuments({
        _id: { $in: uniqueTagIds },
        user: userId,
        isDeleting: { $ne: true },
    });
    if (count !== uniqueTagIds.length) {
        return new AppError("One or more tags do not exist or do not belong to you", 400);
    }

    return null;
};

/**
 * Validate tags across all bulk update items before running bulkWrite.
 */
export const validateBulkUserTags = async (updates, userId) => {
    const allTagIds = new Set();

    for (const update of updates) {
        if (!update?.data || typeof update.data !== "object" || Array.isArray(update.data)) continue;
        if (!Object.prototype.hasOwnProperty.call(update.data, "tags")) continue;

        const { uniqueTagIds, error } = parseTagIds(update.data.tags);
        if (error) return error;
        uniqueTagIds.forEach((id) => allTagIds.add(id));
    }

    if (allTagIds.size === 0) return null;

    const count = await tagModel.countDocuments({
        _id: { $in: [...allTagIds] },
        user: userId,
        isDeleting: { $ne: true },
    });
    if (count !== allTagIds.size) {
        return new AppError("One or more tags do not exist or do not belong to you", 400);
    }

    return null;
};

/**
 * Find any tag IDs from `tagIds` that were deleted or marked isDeleting concurrently.
 */
export const findUnavailableTagIds = async (tagIds, userId) => {
    if (!tagIds || tagIds.length === 0) return [];
    const uniqueTagIds = [...new Set(tagIds.map(String))];
    const activeTags = await tagModel
        .find({
            _id: { $in: uniqueTagIds },
            user: userId,
            isDeleting: { $ne: true },
        })
        .select("_id")
        .lean();

    const activeSet = new Set(activeTags.map((t) => String(t._id)));
    return uniqueTagIds.filter((id) => !activeSet.has(id));
};

/**
 * Re-verify assigned tags after a single create/update write so concurrent tag deletions
 * cannot leave deleted tag references persisted on content documents.
 */
export const ensureAssignedTagsStillActive = async ({
    Model,
    docId,
    userId,
    assignedTags,
    isCreate = false,
}) => {
    if (!Array.isArray(assignedTags) || assignedTags.length === 0) return null;
    const staleTagIds = await findUnavailableTagIds(assignedTags, userId);
    if (staleTagIds.length === 0) return null;

    if (isCreate) {
        await Model.deleteOne({ _id: docId, user: userId });
    } else {
        await Model.updateOne(
            { _id: docId, user: userId },
            { $pull: { tags: { $in: staleTagIds } } }
        );
    }
    return new AppError("One or more tags do not exist or do not belong to you", 400);
};

/**
 * Re-verify assigned tags after bulkWrite and pull any concurrently deleted tag IDs.
 */
export const reconcileBulkDeletedTags = async (Model, updates, userId) => {
    const allTagIds = [];
    const docIds = [];

    for (const update of updates) {
        if (update?.data && Object.prototype.hasOwnProperty.call(update.data, "tags") && Array.isArray(update.data.tags)) {
            allTagIds.push(...update.data.tags.map(String));
            docIds.push(update.id);
        }
    }

    if (allTagIds.length === 0) return null;
    const staleTagIds = await findUnavailableTagIds(allTagIds, userId);
    if (staleTagIds.length === 0) return null;

    await Model.updateMany(
        { _id: { $in: docIds }, user: userId },
        { $pull: { tags: { $in: staleTagIds } } }
    );
    return new AppError("One or more tags do not exist or do not belong to you", 400);
};

/**
 * Shared create handler for taggable content models.
 */
export const createTaggedResource = (Model) =>
    catchAsync(async (req, res, next) => {
        const tagError = await validateUserTags(req.body.tags, req.user.id);
        if (tagError) return next(tagError);

        req.body.user = req.user.id;
        return createOne(Model, {
            afterWrite: (doc, request) =>
                ensureAssignedTagsStillActive({
                    Model,
                    docId: doc._id,
                    userId: request.user.id,
                    assignedTags: request.body.tags,
                    isCreate: true,
                }),
        })(req, res, next);
    });

/**
 * Shared update handler for taggable content models.
 */
export const updateTaggedResource = (Model, allowedFields) =>
    catchAsync(async (req, res, next) => {
        const tagError = await validateUserTags(req.body.tags, req.user.id);
        if (tagError) return next(tagError);

        const userFilter = { user: req.user.id };
        return updateOne(Model, userFilter, allowedFields, {
            afterWrite: (doc, request) =>
                ensureAssignedTagsStillActive({
                    Model,
                    docId: doc._id,
                    userId: request.user.id,
                    assignedTags: request.body.tags,
                    isCreate: false,
                }),
        })(req, res, next);
    });

/**
 * Shared bulk-update handler for taggable content models.
 */
export const bulkUpdateTaggedResource = (Model, allowedFields = []) =>
    (req, res, next) => {
        const preFilter = { user: req.user.id };
        return bulkUpdate(Model, preFilter, {
            allowedFields,
            validateUpdates: (updates, request) => validateBulkUserTags(updates, request.user.id),
            afterBulkWrite: (updates, request) => reconcileBulkDeletedTags(Model, updates, request.user.id),
        })(req, res, next);
    };
