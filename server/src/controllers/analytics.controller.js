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
            sessionCount: 1,
            pageViewCount: 1,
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

    const now = new Date();

    // Upsert session; only bump visitor sessionCount when a new session document is inserted
    const sessionResult = await visitorSessionModel.findOneAndUpdate(
        { sessionId },
        {
            $set: { lastSeenAt: now },
            $inc: { pageViews: 1 },
            $setOnInsert: {
                sessionId,
                visitorId,
                startedAt: now,
            },
        },
        {
            upsert: true,
            new: false,
            includeResultMetadata: true,
        }
    );

    const isNewSession = !sessionResult.value;

    // For a repeated ping within the exact same session, do not inflate sessionCount
    const visitorInc = isNewSession
        ? { sessionCount: 1, pageViewCount: 1 }
        : { pageViewCount: 1 };

    const visitorResult = await visitorModel.findOneAndUpdate(
        { visitorId },
        {
            $set: { lastSeenAt: now },
            $inc: visitorInc,
            $setOnInsert: {
                visitorId,
                firstSeenAt: now,
            },
        },
        {
            upsert: true,
            new: false,
            includeResultMetadata: true,
        }
    );

    const isNewVisitor = !visitorResult.value;

    res.status(200).json({
        status: "success",
        isNewVisitor,
        isNewSession,
    });
});
