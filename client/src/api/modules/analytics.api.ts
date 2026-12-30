import publicClient from "@/api/client/public.client";
import LocalStorageConstants from "@/constants/localStorage.constants";

const analyticsEndpoints = {
    track: "analytics/track",
};

const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ACTIVITY_THROTTLE_MS = 60 * 1000; // 1 minute

let inMemoryVisitorId: string | null = null;
let inMemorySessionId: string | null = null;
let inMemoryLastActive = 0;
let hasTrackedCurrentLoad = false;
let lastActivityWriteAt = 0;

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

const sendTrackRequest = async (visitorId: string, sessionId: string): Promise<void> => {
    try {
        await publicClient.post(analyticsEndpoints.track, {
            visitorId,
            sessionId,
        });
    } catch {
        // Analytics failures must never disrupt the user experience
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

const getSessionState = (now = Date.now()): { sessionId: string; isNewSession: boolean } => {
    const existingSession = safeGetItem(LocalStorageConstants.SESSION_ID) || inMemorySessionId;
    const lastActiveRaw = safeGetItem(LocalStorageConstants.SESSION_LAST_ACTIVE);
    const lastActive = lastActiveRaw ? Number(lastActiveRaw) : inMemoryLastActive;

    const isExpired = !lastActive || Number.isNaN(lastActive) || now - lastActive > SESSION_TIMEOUT_MS;

    if (existingSession && !isExpired) {
        inMemorySessionId = existingSession;
        inMemoryLastActive = now;
        safeSetItem(LocalStorageConstants.SESSION_LAST_ACTIVE, String(now));
        return { sessionId: existingSession, isNewSession: false };
    }

    const newSessionId = generateId();
    inMemorySessionId = newSessionId;
    inMemoryLastActive = now;
    safeSetItem(LocalStorageConstants.SESSION_ID, newSessionId);
    safeSetItem(LocalStorageConstants.SESSION_LAST_ACTIVE, String(now));
    return { sessionId: newSessionId, isNewSession: true };
};

export const getOrCreateSessionId = (now = Date.now()): string => {
    return getSessionState(now).sessionId;
};

export const resetTrackingGuardForTests = (): void => {
    hasTrackedCurrentLoad = false;
    lastActivityWriteAt = 0;
    inMemoryVisitorId = null;
    inMemorySessionId = null;
    inMemoryLastActive = 0;
};

const analyticsApi = {
    trackVisit: async (): Promise<void> => {
        if (hasTrackedCurrentLoad) return;
        hasTrackedCurrentLoad = true;
        const now = Date.now();
        lastActivityWriteAt = now;

        const visitorId = getOrCreateVisitorId();
        const sessionId = getOrCreateSessionId(now);
        await sendTrackRequest(visitorId, sessionId);
    },

    touchSession: async (now = Date.now()): Promise<void> => {
        if (!hasTrackedCurrentLoad) return;
        if (now - lastActivityWriteAt < ACTIVITY_THROTTLE_MS) return;

        lastActivityWriteAt = now;
        const visitorId = getOrCreateVisitorId();
        const { sessionId, isNewSession } = getSessionState(now);

        if (isNewSession) {
            await sendTrackRequest(visitorId, sessionId);
        }
    },

    startSessionTracking: (): (() => void) => {
        void analyticsApi.trackVisit();

        const handleActivity = () => {
            if (document.visibilityState === "hidden") return;
            void analyticsApi.touchSession();
        };

        window.addEventListener("pointerdown", handleActivity, { passive: true });
        window.addEventListener("keydown", handleActivity, { passive: true });
        window.addEventListener("focus", handleActivity);
        document.addEventListener("visibilitychange", handleActivity);

        return () => {
            window.removeEventListener("pointerdown", handleActivity);
            window.removeEventListener("keydown", handleActivity);
            window.removeEventListener("focus", handleActivity);
            document.removeEventListener("visibilitychange", handleActivity);
        };
    },
};

export default analyticsApi;
