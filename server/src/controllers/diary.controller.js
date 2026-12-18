import mongoose from "mongoose";
import { getAll, getOne, deleteOne } from "./handlerFactory.js";
import diaryModel from "../models/diary.model.js";
import {
    createTaggedResource,
    updateTaggedResource,
    bulkUpdateTaggedResource,
} from "../utils/tagValidator.js";
import catchAsync from "../utils/catchAsync.js";
import AppError from "../utils/appError.js";

const DIARY_ALLOWED_FIELDS = ["title", "content", "tags", "entryDate", "isFavorite", "mood"];

export const normalizeEntryDate = (value) => {
    if (value === undefined || value === null || value === "") return null;

    if (typeof value === "string") {
        const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
        if (ymdMatch) {
            const year = Number(ymdMatch[1]);
            const month = Number(ymdMatch[2]);
            const day = Number(ymdMatch[3]);
            const utcDate = new Date(Date.UTC(year, month - 1, day));
            if (
                utcDate.getUTCFullYear() === year &&
                utcDate.getUTCMonth() === month - 1 &&
                utcDate.getUTCDate() === day
            ) {
                return utcDate;
            }
            return null;
        }
    }

    const parsed = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(parsed.getTime())) return null;
    return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
};

export const createDiaryEntry = (req, res, next) => {
    if (req.body.entryDate !== undefined) {
        const normalized = normalizeEntryDate(req.body.entryDate);
        if (!normalized) {
            return next(new AppError("Invalid entryDate", 400));
        }
        req.body.entryDate = normalized;
    }
    return createTaggedResource(diaryModel)(req, res, next);
};

export const updateDiaryEntry = (req, res, next) => {
    if (req.body.entryDate !== undefined) {
        const normalized = normalizeEntryDate(req.body.entryDate);
        if (!normalized) {
            return next(new AppError("Invalid entryDate", 400));
        }
        req.body.entryDate = normalized;
    }
    return updateTaggedResource(diaryModel, DIARY_ALLOWED_FIELDS)(req, res, next);
};

export const getAllDiaryEntries = (req, res, next) => {
    const preFilter = { user: req.user.id };
    const searchableFields = ["title", "content"];
    return getAll(diaryModel, preFilter, searchableFields, {
        defaultSort: "-entryDate -createdAt",
    })(req, res, next);
};

export const getDiaryEntry = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return getOne(diaryModel, null, preFilter)(req, res, next);
};

export const deleteDiaryEntry = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return deleteOne(diaryModel, preFilter)(req, res, next);
};

export const bulkUpdateDiaryEntries = (req, res, next) => {
    if (Array.isArray(req.body?.updates)) {
        for (const update of req.body.updates) {
            if (update?.data && Object.prototype.hasOwnProperty.call(update.data, "entryDate")) {
                const normalized = normalizeEntryDate(update.data.entryDate);
                if (!normalized) {
                    return next(new AppError("Invalid entryDate in bulk update", 400));
                }
                update.data.entryDate = normalized;
            }
        }
    }
    return bulkUpdateTaggedResource(diaryModel, DIARY_ALLOWED_FIELDS)(req, res, next);
};

export const getDiaryCalendar = catchAsync(async (req, res, next) => {
    const year = Number(req.query.year);
    const month = Number(req.query.month);

    if (!Number.isInteger(year) || year < 1970 || year > 9999) {
        return next(new AppError("Valid year query parameter (YYYY) is required", 400));
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
        return next(new AppError("Valid month query parameter (1-12) is required", 400));
    }

    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 1));

    const matchStage = {
        user: new mongoose.Types.ObjectId(req.user.id),
        entryDate: { $gte: startDate, $lt: endDate },
    };

    if (req.query.tags) {
        const rawTags = Array.isArray(req.query.tags)
            ? req.query.tags.flatMap((t) => String(t).split(","))
            : String(req.query.tags).split(",");
        const tagIds = rawTags.map((t) => t.trim()).filter(Boolean);

        if (tagIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
            return next(new AppError("Invalid tag ID in calendar filter", 400));
        }
        if (tagIds.length > 0) {
            matchStage.tags = { $in: tagIds.map((id) => new mongoose.Types.ObjectId(id)) };
        }
    }

    const summary = await diaryModel.aggregate([
        { $match: matchStage },
        {
            $group: {
                _id: { $dateToString: { format: "%Y-%m-%d", date: "$entryDate", timezone: "UTC" } },
                count: { $sum: 1 },
                tagLists: { $push: "$tags" },
            },
        },
        {
            $project: {
                _id: 0,
                date: "$_id",
                count: 1,
                tagIds: {
                    $reduce: {
                        input: "$tagLists",
                        initialValue: [],
                        in: { $setUnion: ["$$value", "$$this"] },
                    },
                },
            },
        },
        { $sort: { date: 1 } },
    ]);

    res.status(200).json({
        status: "success",
        data: summary,
    });
});
