import catchAsync from "./../utils/catchAsync.js";
import AppError from "./../utils/appError.js";
import APIFeatures from "./../utils/apiFeatures.js";

export function deleteOne(Model, preFilter = {}) {
    return catchAsync(async (req, res, next) => {
        const doc = await Model.findOneAndDelete({ _id: req.params.id, ...preFilter });

        if (!doc) {
            return next(new AppError("No document found with that ID", 404));
        }

        res.status(204).json({
            status: "success",
            data: null,
        });
    });
}

export function updateOne(Model, preFilter = {}, allowedFields = []) {
    return catchAsync(async (req, res, next) => {
        const updateData = {};
        const protectedFields = new Set(["_id", "id", "user", "createdAt", "updatedAt", "__v"]);
        const body = req.body || {};

        if (Array.isArray(allowedFields) && allowedFields.length > 0) {
            for (const field of allowedFields) {
                if (
                    body[field] !== undefined &&
                    !protectedFields.has(field) &&
                    !field.startsWith("$") &&
                    !field.includes(".")
                ) {
                    updateData[field] = body[field];
                }
            }
        } else {
            for (const [key, value] of Object.entries(body)) {
                if (
                    !protectedFields.has(key) &&
                    !key.startsWith("$") &&
                    !key.includes(".")
                ) {
                    updateData[key] = value;
                }
            }
        }

        const doc = await Model.findOneAndUpdate(
            { _id: req.params.id, ...preFilter },
            { $set: updateData },
            {
                new: true,
                runValidators: true,
            }
        );

        if (!doc) {
            return next(new AppError("No document found with that ID", 404));
        }

        res.status(200).json({
            status: "success",
            data: doc,
        });
    });
}

export function createOne(Model) {
    return catchAsync(async (req, res, _next) => {
        const doc = await Model.create(req.body);

        res.status(201).json({
            status: "success",
            data: doc,
        });
    });
}

export function getOne(Model, popOptions, preFilter = {}) {
    return catchAsync(async (req, res, next) => {
        let query = Model.findOne({ _id: req.params.id, ...preFilter });
        if (popOptions) query = query.populate(popOptions);
        const doc = await query;

        if (!doc) {
            return next(new AppError("No document found with that ID", 404));
        }

        res.status(200).json({
            status: "success",
            data: doc,
        });
    });
}

export function getAll(Model, preFilter = {}, searchableFields = [], queryStringOverride) {
    return catchAsync(async (req, res, _next) => {
        const queryString = queryStringOverride || req.query;
        const features = new APIFeatures(Model.find(preFilter), queryString)
            .search(searchableFields)
            .filter()
            .sort()
            .limitFields();

        // Get total count for pagination
        const totalResults = await Model.countDocuments(features.query.getFilter());

        features.paginate();
        const doc = await features.query;

        const page = queryString.page * 1 || 1;
        const limit = queryString.limit * 1 || 100;
        const totalPages = Math.ceil(totalResults / limit);

        res.status(200).json({
            status: "success",
            totalResults,
            totalPages,
            page,
            results: doc.length,
            data: doc,
        });
    });
}

export function bulkUpdate(Model, preFilter = {}) {
    return catchAsync(async (req, res, next) => {
        const { updates } = req.body; // Array of { id: string, data: object }

        if (!updates || !Array.isArray(updates) || updates.length === 0) {
            return next(new AppError("Updates must be a non-empty array of { id, data } objects", 400));
        }

        // Validate each item shape
        for (const update of updates) {
            if (!update.id || typeof update.id !== "string") {
                return next(new AppError("Each update must have a non-empty string id", 400));
            }
            if (!update.data || typeof update.data !== "object" || Array.isArray(update.data)) {
                return next(new AppError("Each update must have a plain object data", 400));
            }
        }

        const protectedFields = new Set(["_id", "id", "user", "createdAt", "updatedAt", "__v"]);
        const bulkOps = updates.map((update) => {
            const sanitizedData = {};
            for (const [key, value] of Object.entries(update.data)) {
                if (!protectedFields.has(key) && !key.startsWith("$") && !key.includes(".")) {
                    sanitizedData[key] = value;
                }
            }
            return {
                updateOne: {
                    filter: { _id: update.id, ...preFilter },
                    update: { $set: sanitizedData },
                },
            };
        });

        const result = await Model.bulkWrite(bulkOps);

        res.status(200).json({
            status: "success",
            data: {
                matchedCount: result.matchedCount,
                modifiedCount: result.modifiedCount,
            },
        });
    });
}