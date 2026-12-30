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
            { visitorId, user: null },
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

    const sessionResult = await visitorSessionModel.findOneAndUpdate(
        { sessionId },
        sessionUpdate,
        {
            upsert: true,
            new: true,
            includeResultMetadata: true,
        }
    );

    const isNewSession = Boolean(sessionResult.lastErrorObject?.upserted);

    // Reconcile sessionCount and pageViewCount from stored sessions so partial failures self-heal on retry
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
            $set: {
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

    // If auth linked the visitor concurrently between read and session insert, reconcile session.user now
    if (visitorResult.value?.user && !sessionResult.value?.user) {
        await visitorSessionModel.updateOne(
            { sessionId, user: null },
            { $set: { user: visitorResult.value.user } }
        );
    }

    res.status(200).json({
        status: "success",
        isNewVisitor,
        isNewSession,
    });
});
