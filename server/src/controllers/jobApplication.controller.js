import jobApplicationModel from "../models/jobApplication.model.js";
import { createOne, getAll, getOne, updateOne, deleteOne, bulkUpdate } from "./handlerFactory.js";
import catchAsync from "../utils/catchAsync.js";
import mongoose from "mongoose";
import AppError from "../utils/appError.js";

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;

const parseDateBound = (value, label, endOfDay = false) => {
    if (typeof value !== "string" || (!DATE_ONLY_PATTERN.test(value) && !ISO_TIMESTAMP_PATTERN.test(value))) {
        throw new AppError(`Invalid ${label}. Use an ISO date or timezone-qualified ISO timestamp.`, 400);
    }

    const datePart = value.slice(0, 10);
    const calendarDate = new Date(`${datePart}T00:00:00.000Z`);
    if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== datePart) {
        throw new AppError(`Invalid ${label}.`, 400);
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        throw new AppError(`Invalid ${label}.`, 400);
    }

    if (DATE_ONLY_PATTERN.test(value) && endOfDay) {
        date.setUTCHours(23, 59, 59, 999);
    }

    return date;
};

const getAppliedOnRange = (query) => {
    const appliedOn = query.appliedOn && typeof query.appliedOn === "object" && !Array.isArray(query.appliedOn)
        ? query.appliedOn
        : {};
    const startValue = query.startDate ?? appliedOn.gte;
    const endValue = query.endDate ?? appliedOn.lte;

    const range = {};
    if (startValue !== undefined) range.startDate = parseDateBound(startValue, "startDate");
    if (endValue !== undefined) range.endDate = parseDateBound(endValue, "endDate", true);

    if (range.startDate && range.endDate && range.startDate > range.endDate) {
        throw new AppError("startDate must be on or before endDate.", 400);
    }

    return range;
};

const normalizeApplicationQuery = (query, range) => {
    const normalizedQuery = { ...query };
    delete normalizedQuery.startDate;
    delete normalizedQuery.endDate;

    if (range.startDate || range.endDate) {
        const appliedOn = normalizedQuery.appliedOn && typeof normalizedQuery.appliedOn === "object"
            ? { ...normalizedQuery.appliedOn }
            : {};
        delete appliedOn.gte;
        delete appliedOn.lte;
        if (range.startDate) appliedOn.gte = range.startDate.toISOString();
        if (range.endDate) appliedOn.lte = range.endDate.toISOString();
        normalizedQuery.appliedOn = appliedOn;
    }

    return normalizedQuery;
};

export const getJobApplicationStats = catchAsync(async (req, res, _next) => {
    const range = getAppliedOnRange(req.query);
    const match = { user: new mongoose.Types.ObjectId(req.user.id) };
    if (range.startDate || range.endDate) {
        match.appliedOn = {};
        if (range.startDate) match.appliedOn.$gte = range.startDate;
        if (range.endDate) match.appliedOn.$lte = range.endDate;
    }

    const stats = await jobApplicationModel.aggregate([
        {
            $match: match
        },
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 }
            }
        }
    ]);

    // Format stats into a cleaner object
    const formattedStats = {
        total: 0,
        Applied: 0,
        Interviewing: 0,
        Offer: 0,
        Rejected: 0
    };

    stats.forEach(stat => {
        formattedStats[stat._id] = stat.count;
        formattedStats.total += stat.count;
    });

    res.status(200).json({
        status: "success",
        data: formattedStats
    });
});

export const createJobApplication = (req, res, next) => {
    req.body.user = req.user.id;
    return createOne(jobApplicationModel)(req, res, next);
};

export const getAllJobApplications = (req, res, next) => {
    const preFilter = { user: req.user.id };
    const searchableFields = ['company', 'role', 'location', 'status', 'note', 'interviewStage'];
    try {
        const range = getAppliedOnRange(req.query);
        const query = normalizeApplicationQuery(req.query, range);
        return getAll(jobApplicationModel, preFilter, searchableFields, query)(req, res, next);
    } catch (error) {
        return next(error);
    }
};

export const getJobApplication = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return getOne(jobApplicationModel, 'user', preFilter)(req, res, next);
};

export const updateJobApplication = (req, res, next) => {
    const userFilter = { user: req.user.id };
    const allowedFields = ['company', 'role', 'location', 'status', 'jobLink', 'appliedOn', 'note', 'interviewStage', 'nextInterviewDate'];
    return updateOne(jobApplicationModel, userFilter, allowedFields)(req, res, next);
};

export const deleteJobApplication = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return deleteOne(jobApplicationModel, preFilter)(req, res, next);
};

export const bulkUpdateJobApplications = (req, res, next) => {
    const preFilter = { user: req.user.id };
    return bulkUpdate(jobApplicationModel, preFilter)(req, res, next);
};
