import userModel from "../models/user.model.js";
import authModel from "../models/auth.model.js";
import textTemplateModel from "../models/textTemplate.model.js";
import noteModel from "../models/note.model.js";
import bookmarkModel from "../models/bookmark.model.js";
import jobApplicationModel from "../models/jobApplication.model.js";
import diaryModel from "../models/diary.model.js";
import visitorModel from "../models/visitor.model.js";
import visitorSessionModel from "../models/visitorSession.model.js";
import catchAsync from "../utils/catchAsync.js";

const getLifetimeStats = async (model, dateField) => {
    const matchCondition = { [dateField]: { $ne: null } };

    // If we're tracking 'updatedAt', ensure we only count actual updates
    // where updatedAt is strictly not equal to createdAt.
    if (dateField === 'updatedAt') {
        matchCondition.$expr = { $ne: ["$createdAt", "$updatedAt"] };
    }

    const stats = await model.aggregate([
        { $match: matchCondition },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: `$${dateField}` } }, count: { $sum: 1 } } }
    ]);
    const map = {};
    stats.forEach(s => {
        if (s._id) map[s._id] = s.count;
    });
    return map;
};

export const getAdminStats = catchAsync(async (req, res) => {
    console.log(`[Admin Stats] Fetching platform statistics for admin: ${req.user.email}`);
    const twentyFourHoursAgo = new Date();
    twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Concurrently fetch all independent statistics to drastically reduce timeout risk
    const [
        usersCount,
        usersWith2FA,
        usersEncrypted,
        recentUsers,
        activeUsers24h,
        activeUsers7d,
        templatesCount,
        notesCount,
        bookmarksCount,
        diaryEntriesCount,
        jobsCount,
        jobsApplied,
        jobsInterviewing,
        jobsOffer,
        jobsRejected,
        uniqueVisitorsLifetime,
        uniqueVisitors24h,
        uniqueVisitors7d,
        uniqueVisitors30d,
        newVisitors7d,
        returningVisitors,
        convertedVisitors,
        uniqueSessionsLifetime,
        uniqueSessions24h,
        uniqueSessions7d,
        uniqueSessions30d,
        pageViewsAgg,
        visitorCreations,
        sessionCreations,
        userCreations,
        templateCreations,
        templateUpdates,
        noteCreations,
        noteUpdates,
        bookmarkCreations,
        bookmarkUpdates,
        diaryCreations,
        diaryUpdates,
        jobCreations,
        jobUpdates
    ] = await Promise.all([
        userModel.countDocuments(),
        authModel.countDocuments({ isTwoFactorEnabled: true }),
        authModel.countDocuments({ encryptionStatus: "ENCRYPTED" }),
        userModel.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
        userModel.countDocuments({
            $or: [
                { lastActiveAt: { $gte: twentyFourHoursAgo } },
                { lastActiveAt: { $exists: false }, createdAt: { $gte: twentyFourHoursAgo } }
            ]
        }),
        userModel.countDocuments({
            $or: [
                { lastActiveAt: { $gte: sevenDaysAgo } },
                { lastActiveAt: { $exists: false }, createdAt: { $gte: sevenDaysAgo } }
            ]
        }),
        textTemplateModel.countDocuments(),
        noteModel.countDocuments(),
        bookmarkModel.countDocuments(),
        diaryModel.countDocuments(),
        jobApplicationModel.countDocuments(),
        jobApplicationModel.countDocuments({ status: "Applied" }),
        jobApplicationModel.countDocuments({ status: "Interviewing" }),
        jobApplicationModel.countDocuments({ status: "Offer" }),
        jobApplicationModel.countDocuments({ status: "Rejected" }),
        visitorModel.countDocuments(),
        visitorModel.countDocuments({ lastSeenAt: { $gte: twentyFourHoursAgo } }),
        visitorModel.countDocuments({ lastSeenAt: { $gte: sevenDaysAgo } }),
        visitorModel.countDocuments({ lastSeenAt: { $gte: thirtyDaysAgo } }),
        visitorModel.countDocuments({ firstSeenAt: { $gte: sevenDaysAgo } }),
        visitorModel.countDocuments({ sessionCount: { $gt: 1 } }),
        visitorModel.countDocuments({ converted: true }),
        visitorSessionModel.countDocuments(),
        visitorSessionModel.countDocuments({ lastSeenAt: { $gte: twentyFourHoursAgo } }),
        visitorSessionModel.countDocuments({ lastSeenAt: { $gte: sevenDaysAgo } }),
        visitorSessionModel.countDocuments({ lastSeenAt: { $gte: thirtyDaysAgo } }),
        visitorSessionModel.aggregate([
            { $group: { _id: null, total: { $sum: "$pageViews" } } }
        ]),
        getLifetimeStats(visitorModel, 'firstSeenAt'),
        getLifetimeStats(visitorSessionModel, 'startedAt'),
        getLifetimeStats(userModel, 'createdAt'),
        getLifetimeStats(textTemplateModel, 'createdAt'),
        getLifetimeStats(textTemplateModel, 'updatedAt'),
        getLifetimeStats(noteModel, 'createdAt'),
        getLifetimeStats(noteModel, 'updatedAt'),
        getLifetimeStats(bookmarkModel, 'createdAt'),
        getLifetimeStats(bookmarkModel, 'updatedAt'),
        getLifetimeStats(diaryModel, 'createdAt'),
        getLifetimeStats(diaryModel, 'updatedAt'),
        getLifetimeStats(jobApplicationModel, 'createdAt'),
        getLifetimeStats(jobApplicationModel, 'updatedAt')
    ]);

    const totalPageViews = pageViewsAgg[0]?.total || 0;
    const conversionRatio = uniqueVisitorsLifetime > 0
        ? Number(((convertedVisitors / uniqueVisitorsLifetime) * 100).toFixed(2))
        : 0;

    const allDates = new Set([
        ...Object.keys(visitorCreations),
        ...Object.keys(sessionCreations),
        ...Object.keys(userCreations),
        ...Object.keys(templateCreations),
        ...Object.keys(templateUpdates),
        ...Object.keys(noteCreations),
        ...Object.keys(noteUpdates),
        ...Object.keys(bookmarkCreations),
        ...Object.keys(bookmarkUpdates),
        ...Object.keys(diaryCreations),
        ...Object.keys(diaryUpdates),
        ...Object.keys(jobCreations),
        ...Object.keys(jobUpdates),
    ]);

    const sortedDatesList = Array.from(allDates).sort();
    const dates = [];
    if (sortedDatesList.length > 0) {
        const [startYear, startMonth] = sortedDatesList[0].split("-").map(Number);
        const startDate = new Date(Date.UTC(startYear, startMonth - 1, 1));
        const now = new Date();
        const endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        for (let d = new Date(startDate); d <= endDate; d.setUTCMonth(d.getUTCMonth() + 1)) {
            const year = d.getUTCFullYear();
            const month = String(d.getUTCMonth() + 1).padStart(2, '0');
            dates.push(`${year}-${month}`);
        }
    } else {
        const d = new Date();
        dates.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }

    const monthlyActivity = dates.map(date => {
        return {
            date,
            visitors: visitorCreations[date] || 0,
            sessions: sessionCreations[date] || 0,
            users: userCreations[date] || 0,
            templatesCreated: templateCreations[date] || 0,
            templatesUpdated: templateUpdates[date] || 0,
            notesCreated: noteCreations[date] || 0,
            notesUpdated: noteUpdates[date] || 0,
            bookmarksCreated: bookmarkCreations[date] || 0,
            bookmarksUpdated: bookmarkUpdates[date] || 0,
            diaryEntriesCreated: diaryCreations[date] || 0,
            diaryEntriesUpdated: diaryUpdates[date] || 0,
            jobsCreated: jobCreations[date] || 0,
            jobsUpdated: jobUpdates[date] || 0,
        };
    });

    console.log(`[Admin Stats] Success. Total Users: ${usersCount}, Unique Visitors: ${uniqueVisitorsLifetime}, Conversion: ${conversionRatio}%`);

    res.status(200).json({
        usersCount,
        usersWith2FA,
        usersEncrypted,
        recentUsers,
        activeUsers24h,
        activeUsers7d,
        templatesCount,
        notesCount,
        bookmarksCount,
        diaryEntriesCount,
        jobsCount,
        jobsApplied,
        jobsInterviewing,
        jobsOffer,
        jobsRejected,
        totalPageViews,
        uniqueVisitorsLifetime,
        uniqueVisitors24h,
        uniqueVisitors7d,
        uniqueVisitors30d,
        newVisitors7d,
        returningVisitors,
        convertedVisitors,
        conversionRatio,
        uniqueSessionsLifetime,
        uniqueSessions24h,
        uniqueSessions7d,
        uniqueSessions30d,
        monthlyActivity
    });
});
