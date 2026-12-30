import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { ChakraUIProvider } from "@/components/ui/provider";
import LocalStorageConstants from "@/constants/localStorage.constants";

vi.mock("recharts", () => {
  const ContainerStub = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  const ChartStub = ({ children }: { children?: ReactNode }) => <svg>{children}</svg>;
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

vi.mock("@vercel/analytics/react", () => ({
  Analytics: () => null,
}));

vi.mock("@tinymce/tinymce-react", () => ({
  Editor: () => <div data-testid="mock-tinymce-editor" />,
}));

vi.mock("@/api/modules/note.api", () => ({
  default: {
    getAll: vi.fn().mockResolvedValue({ status: "success", data: [] }),
  },
}));

vi.mock("@/api/modules/bookmarks.api", () => ({
  default: {
    getAll: vi.fn().mockResolvedValue({ status: "success", data: [] }),
  },
}));

vi.mock("@/api/modules/jobApplication.api", () => ({
  default: {
    getAll: vi.fn().mockResolvedValue({ status: "success", data: [] }),
    getStats: vi.fn().mockResolvedValue({
      status: "success",
      data: { total: 0, Applied: 0, Interviewing: 0, Offer: 0, Rejected: 0 },
    }),
  },
}));

vi.mock("@/api/modules/textTemplates.api", () => ({
  default: {
    getAll: vi.fn().mockResolvedValue({ status: "success", data: [] }),
  },
}));

vi.mock("@/api/modules/tags.api", () => ({
  default: {
    getAll: vi.fn().mockResolvedValue({ status: "success", data: [] }),
  },
}));

vi.mock("@/api/modules/admin.api", () => ({
  default: {
    getStats: vi.fn().mockResolvedValue({ response: null, err: new Error("Denied") }),
  },
}));

vi.mock("@/api/modules/analytics.api", () => ({
  default: {
    trackVisit: vi.fn().mockResolvedValue(undefined),
    touchSession: vi.fn().mockResolvedValue(undefined),
    startSessionTracking: vi.fn().mockReturnValue(() => {}),
  },
  getVisitorId: vi.fn().mockReturnValue(null),
}));

vi.mock("@/api/modules/feedback.api", () => ({
  default: {
    getAll: vi.fn().mockResolvedValue({ status: "success", data: [] }),
  },
}));

async function renderAppAt(route: string, loggedIn = false) {
  localStorage.clear();
  if (loggedIn) {
    localStorage.setItem(
      LocalStorageConstants.USER,
      JSON.stringify({
        displayName: "Route Tester",
        email: "tester@example.com",
        userId: "u-route",
        encryptionStatus: "MIGRATED",
        isAdmin: false,
      })
    );
  }

  vi.resetModules();
  window.history.pushState({}, "", route);

  const [{ default: App }, { store }] = await Promise.all([
    import("./App"),
    import("./store/store"),
  ]);

  return render(
    <ChakraUIProvider>
      <Provider store={store}>
        <App />
      </Provider>
    </ChakraUIProvider>
  );
}

describe("App routing", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders LandingPage at /", async () => {
    await renderAppAt("/");

    expect(await screen.findByText("Simple Tools, Big Impact.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get Started" })).toHaveAttribute("href", "/auth");
  });

  it("renders Auth page at /auth", async () => {
    await renderAppAt("/auth");

    expect(await screen.findByText("Welcome Back 😁!")).toBeInTheDocument();
  });

  it("shows LoginBanner on /dashboard when logged out", async () => {
    await renderAppAt("/dashboard", false);

    expect(
      await screen.findByText("Sign in to access your secure workspace and encrypted tools.")
    ).toBeInTheDocument();
    expect(screen.getByText("Text Templates")).toBeInTheDocument();
  });

  it("hides LoginBanner on /dashboard when logged in", async () => {
    await renderAppAt("/dashboard", true);

    expect(await screen.findByText("Text Templates")).toBeInTheDocument();
    expect(
      screen.queryByText("Sign in to access your secure workspace and encrypted tools.")
    ).not.toBeInTheDocument();
  });

  it("renders Notes page at /notes", async () => {
    await renderAppAt("/notes", true);

    expect(await screen.findByText(/waiting for some notes to appear/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add note/i })).toBeInTheDocument();
  });

  it("renders Bookmarks page at /bookmarks", async () => {
    await renderAppAt("/bookmarks", true);

    expect(await screen.findByText(/waiting for some bookmarks to appear/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add bookmark/i })).toBeInTheDocument();
  });

  it("renders JobTracker page at /job-tracker", async () => {
    await renderAppAt("/job-tracker", true);

    expect(
      await screen.findByText(/waiting for some job applications to appear/i)
    ).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
  });

  it("renders TextTemplates page at /text-templates", async () => {
    await renderAppAt("/text-templates", true);

    expect(await screen.findByText(/waiting for some templates to appear/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add text template/i })).toBeInTheDocument();
  });

  it("renders /admin without LoginBanner even when logged out", async () => {
    const adminApiModule = await import("@/api/modules/admin.api");
    vi.mocked(adminApiModule.default.getStats).mockResolvedValueOnce({
      response: {
        data: {
          usersCount: 1,
          usersWith2FA: 0,
          usersEncrypted: 1,
          recentUsers: 0,
          activeUsers24h: 1,
          activeUsers7d: 1,
          templatesCount: 0,
          notesCount: 0,
          bookmarksCount: 0,
          jobsCount: 0,
          jobsApplied: 0,
          jobsInterviewing: 0,
          jobsOffer: 0,
          jobsRejected: 0,
          totalPageViews: 0,
          uniqueVisitorsLifetime: 0,
          uniqueVisitors24h: 0,
          uniqueVisitors7d: 0,
          uniqueVisitors30d: 0,
          newVisitors7d: 0,
          returningVisitors: 0,
          convertedVisitors: 0,
          conversionRatio: 0,
          uniqueSessionsLifetime: 0,
          uniqueSessions24h: 0,
          uniqueSessions7d: 0,
          uniqueSessions30d: 0,
          monthlyActivity: [],
        },
      } as never,
      err: null,
    });

    await renderAppAt("/admin", false);

    expect(await screen.findByText("Admin Dashboard")).toBeInTheDocument();
    expect(
      screen.queryByText("Sign in to access your secure workspace and encrypted tools.")
    ).not.toBeInTheDocument();
  });

  it("renders NotFound page for unknown routes", async () => {
    await renderAppAt("/does-not-exist");

    expect(
      await screen.findByText(/Looks like you've wandered off the map/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /go home/i })).toBeInTheDocument();
  });
});
