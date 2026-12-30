import privateClient from "../client/private.client";

const adminEndpoints = {
    stats: "/admin/stats",
};

export interface AdminStatsResponse {
    usersCount: number;
    usersWith2FA: number;
    usersEncrypted: number;
    recentUsers: number;
    activeUsers24h: number;
    activeUsers7d: number;
    templatesCount: number;
    notesCount: number;
    bookmarksCount: number;
    diaryEntriesCount: number;
    jobsCount: number;
    jobsApplied: number;
    jobsInterviewing: number;
    jobsOffer: number;
    jobsRejected: number;
    totalPageViews: number;
    uniqueVisitorsLifetime: number;
    uniqueVisitors24h: number;
    uniqueVisitors7d: number;
    uniqueVisitors30d: number;
    newVisitors7d: number;
    returningVisitors: number;
    convertedVisitors: number;
    conversionRatio: number;
    uniqueSessionsLifetime: number;
    uniqueSessions24h: number;
    uniqueSessions7d: number;
    uniqueSessions30d: number;
    monthlyActivity: {
        date: string;
        visitors: number;
        sessions: number;
        users: number;
        templatesCreated: number;
        templatesUpdated: number;
        notesCreated: number;
        notesUpdated: number;
        bookmarksCreated: number;
        bookmarksUpdated: number;
        diaryEntriesCreated: number;
        diaryEntriesUpdated: number;
        jobsCreated: number;
        jobsUpdated: number;
    }[];
}

const adminApi = {
    getStats: async () => {
        try {
            const response = await privateClient.get<AdminStatsResponse>(adminEndpoints.stats);
            return { response, err: null };
        } catch (err: unknown) {
            return { response: null, err };
        }
    },
};

export default adminApi;
