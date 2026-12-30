import visitorModel from "../models/visitor.model.js";
import visitorSessionModel from "../models/visitorSession.model.js";
import catchAsync from "../utils/catchAsync.js";
import AppError from "../utils/appError.js";

const ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;
const BOT_UA_PATTERN = /bot|crawler|spider|slurp|mediapartners|facebookexternalhit|lighthouse|headlesschrome/i;

const isValidTrackingId = (value) => typeof value === "string" && ID_PATTERN.test(value);

export const linkVisitorToUser = async (visitorId, userId, { isSignup = false } = {}) => {
    if (!isValidTrackingId(visitorId) || !userId) return;

    const now = new Date();
    const update = {
        $set: {
            user: userId,
            lastSeenAt: now,
        },
        $setOnInsert: {
            visitorId,
            firstSeenAt: now,
            sessionCount: 0,
            pageViewCount: 0,
        },
    };

    if (isSignup) {
        update.$set.converted = true;
        update.$set.convertedAt = now;
    }

    try {
        await visitorModel.findOneAndUpdate(
            { visitorId },
            update,
            { upsert: true, new: false }
        );
        await visitorSessionModel.updateMany(
            { visitorId, user: { $ne: userId } },
            { $set: { user: userId } }
        );
    } catch (err) {
        // Never allow analytics linking failures to break authentication flows
        console.warn("[Analytics] Failed to link visitor to user:", err.message);
    }
};

export const trackVisit = catchAsync(async (req, res) => {
    const userAgent = req.get("user-agent") || "";
    if (BOT_UA_PATTERN.test(userAgent)) {
        return res.status(200).json({ status: "ignored" });
    }

    const { visitorId, sessionId } = req.body;

    if (!isValidTrackingId(visitorId) || !isValidTrackingId(sessionId)) {
        throw new AppError("Valid visitorId and sessionId are required.", 400);
    }

    // Reject mismatched visitor/session pairs before modifying either record
    const existingSession = await visitorSessionModel.findOne({ sessionId }).select("visitorId user");
    if (existingSession && existingSession.visitorId !== visitorId) {
        throw new AppError("Session does not belong to the supplied visitor.", 409);
    }

    const now = new Date();

    // Check whether the visitor is already linked to an authenticated user
    const existingVisitor = await visitorModel.findOne({ visitorId }).select("user");
    const linkedUserId = existingVisitor?.user || null;

    // Upsert session; only attach user if currently unassociated
    const sessionUpdate = {
        $set: { lastSeenAt: now },
        $inc: { pageViews: 1 },
        $setOnInsert: {
            sessionId,
            visitorId,
            startedAt: now,
        },
    };
    if (linkedUserId && !existingSession?.user) {
        sessionUpdate.$set.user = linkedUserId;
    }

    let sessionResult;
    try {
        sessionResult = await visitorSessionModel.findOneAndUpdate(
            { sessionId, visitorId },
            sessionUpdate,
            {
                upsert: true,
                new: true,
                includeResultMetadata: true,
            }
        );
    } catch (err) {
        if (err?.code === 11000) {
            throw new AppError("Session does not belong to the supplied visitor.", 409);
        }
        throw err;
    }

    const isNewSession = Boolean(sessionResult.lastErrorObject?.upserted);

    // Reconcile sessionCount and pageViewCount from stored sessions using $max so stale concurrent writes cannot regress counts
    const [sessionAgg] = await visitorSessionModel.aggregate([
        { $match: { visitorId } },
        {
            $group: {
                _id: null,
                sessionCount: { $sum: 1 },
                pageViewCount: { $sum: "$pageViews" },
            },
        },
    ]);

    const visitorResult = await visitorModel.findOneAndUpdate(
        { visitorId },
        {
            $max: {
                lastSeenAt: now,
                sessionCount: sessionAgg?.sessionCount || 1,
                pageViewCount: sessionAgg?.pageViewCount || 1,
            },
            $setOnInsert: {
                visitorId,
                firstSeenAt: now,
            },
        },
        {
            upsert: true,
            new: true,
            includeResultMetadata: true,
        }
    );

    const isNewVisitor = Boolean(visitorResult.lastErrorObject?.upserted);

    // If auth linked or switched the visitor concurrently before/during session insert, reconcile session.user now
    const currentVisitorUser = visitorResult.value?.user;
    if (
        currentVisitorUser &&
        currentVisitorUser.toString() !== sessionResult.value?.user?.toString()
    ) {
        await visitorSessionModel.updateOne(
            { sessionId, visitorId, user: { $ne: currentVisitorUser } },
            { $set: { user: currentVisitorUser } }
        );
    }

    res.status(200).json({
        status: "success",
        isNewVisitor,
        isNewSession,
    });
});
