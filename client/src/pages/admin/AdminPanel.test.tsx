import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import AdminPanel from "./AdminPanel";
import adminApi, { AdminStatsResponse } from "@/api/modules/admin.api";
import feedbackApi from "@/api/modules/feedback.api";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";
import { toast } from "react-toastify";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("recharts", () => {
  const ContainerStub: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
    <div>{children}</div>
  );
  const ChartStub: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
    <svg>{children}</svg>
  );
  return {
    ResponsiveContainer: ContainerStub,
    AreaChart: ChartStub,
    Area: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

describe("AdminPanel page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects to /dashboard when admin stats request fails", async () => {
    vi.spyOn(adminApi, "getStats").mockResolvedValue({
      response: null,
      err: new Error("Forbidden"),
    });

    renderWithProviders(
      <Routes>
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/dashboard" element={<div>Dashboard Fallback</div>} />
      </Routes>,
      {
        route: "/admin",
        preloadedUser: { ...defaultLoggedInUser, isAdmin: true },
      }
    );

    expect(await screen.findByText("Dashboard Fallback")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Admin Access Denied.");
  });

  it("renders admin metrics and user feedbacks when authorized", async () => {
    const mockStats: AdminStatsResponse = {
      usersCount: 42,
      usersWith2FA: 10,
      usersEncrypted: 38,
      recentUsers: 5,
      activeUsers24h: 12,
      activeUsers7d: 25,
      templatesCount: 18,
      notesCount: 64,
      bookmarksCount: 30,
      diaryEntriesCount: 22,
      jobsCount: 15,
      jobsApplied: 7,
      jobsInterviewing: 4,
      jobsOffer: 2,
      jobsRejected: 2,
      totalPageViews: 320,
      uniqueVisitorsLifetime: 120,
      uniqueVisitors24h: 18,
      uniqueVisitors7d: 54,
      uniqueVisitors30d: 96,
      newVisitors7d: 31,
      returningVisitors: 40,
      convertedVisitors: 36,
      conversionRatio: 30,
      uniqueSessionsLifetime: 210,
      uniqueSessions24h: 24,
      uniqueSessions7d: 78,
      uniqueSessions30d: 145,
      monthlyActivity: [
        {
          date: "2026-01",
          visitors: 40,
          sessions: 65,
          users: 4,
          templatesCreated: 3,
          templatesUpdated: 1,
          notesCreated: 8,
          notesUpdated: 2,
          bookmarksCreated: 5,
          bookmarksUpdated: 1,
          diaryEntriesCreated: 6,
          diaryEntriesUpdated: 2,
          jobsCreated: 3,
          jobsUpdated: 1,
        },
      ],
    };

    vi.spyOn(adminApi, "getStats").mockResolvedValue({
      response: { data: mockStats } as never,
      err: null,
    });
    vi.spyOn(feedbackApi, "getAll").mockResolvedValue({
      status: "success",
      data: [
        {
          _id: "fb-1",
          text: "Love the E2E encryption!",
          images: [],
          createdAt: "2026-02-01T00:00:00.000Z",
          user: {
            _id: "u1",
            displayName: "Sam",
            email: "sam@example.com",
          },
        },
      ],
    });

    renderWithProviders(<AdminPanel />, {
      route: "/admin",
      preloadedUser: { ...defaultLoggedInUser, isAdmin: true },
    });

    expect(await screen.findByText("Admin Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Unique Visitors")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("Conversion Ratio")).toBeInTheDocument();
    expect(screen.getByText("30%")).toBeInTheDocument();
    expect(screen.getByText("Visitors vs. Registrations")).toBeInTheDocument();
    expect(screen.getByText("Total Users")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("Diary Entries")).toBeInTheDocument();
    expect(screen.getByText("22")).toBeInTheDocument();
    expect(screen.getByText("Monthly New Registrations")).toBeInTheDocument();
    expect(screen.getByText("Diary Activity")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Love the E2E encryption!")).toBeInTheDocument();
      expect(screen.getByText("Sam")).toBeInTheDocument();
    });
  });
});
