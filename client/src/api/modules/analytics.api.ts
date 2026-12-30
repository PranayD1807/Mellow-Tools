import publicClient from "@/api/client/public.client";
import LocalStorageConstants from "@/constants/localStorage.constants";

const analyticsEndpoints = {
    track: "analytics/track",
};

const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

let inMemoryVisitorId: string | null = null;
let inMemorySessionId: string | null = null;
let hasTrackedCurrentLoad = false;

const generateId = (): string => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

const safeGetItem = (key: string): string | null => {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
};

const safeSetItem = (key: string, value: string): void => {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Ignore storage errors (e.g., private browsing quota)
    }
};

export const getVisitorId = (): string | null => {
    return safeGetItem(LocalStorageConstants.VISITOR_ID) || inMemoryVisitorId;
};

export const getOrCreateVisitorId = (): string => {
    const existing = getVisitorId();
    if (existing) return existing;

    const newId = generateId();
    inMemoryVisitorId = newId;
    safeSetItem(LocalStorageConstants.VISITOR_ID, newId);
    return newId;
};

export const getOrCreateSessionId = (now = Date.now()): string => {
    const existingSession = safeGetItem(LocalStorageConstants.SESSION_ID) || inMemorySessionId;
    const lastActiveRaw = safeGetItem(LocalStorageConstants.SESSION_LAST_ACTIVE);
    const lastActive = lastActiveRaw ? Number(lastActiveRaw) : 0;

    const isExpired = !lastActive || Number.isNaN(lastActive) || now - lastActive > SESSION_TIMEOUT_MS;

    if (existingSession && !isExpired) {
        safeSetItem(LocalStorageConstants.SESSION_LAST_ACTIVE, String(now));
        return existingSession;
    }

    const newSessionId = generateId();
    inMemorySessionId = newSessionId;
    safeSetItem(LocalStorageConstants.SESSION_ID, newSessionId);
    safeSetItem(LocalStorageConstants.SESSION_LAST_ACTIVE, String(now));
    return newSessionId;
};

export const resetTrackingGuardForTests = (): void => {
    hasTrackedCurrentLoad = false;
    inMemoryVisitorId = null;
    inMemorySessionId = null;
};

const analyticsApi = {
    trackVisit: async (): Promise<void> => {
        if (hasTrackedCurrentLoad) return;
        hasTrackedCurrentLoad = true;

        try {
            const visitorId = getOrCreateVisitorId();
            const sessionId = getOrCreateSessionId();
            await publicClient.post(analyticsEndpoints.track, {
                visitorId,
                sessionId,
            });
        } catch {
            // Analytics failures must never disrupt the user experience
        }
    },
};

export default analyticsApi;
