import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JobTracker from "./JobTracker";
import jobApplicationApi from "@/api/modules/jobApplication.api";
import { JobApplication } from "@/models/JobApplication";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function makeJob(
  id: string,
  company: string,
  role: string,
  status: JobApplication["status"] = "Applied"
): JobApplication {
  const job = new JobApplication();
  job.id = id;
  job.company = company;
  job.role = role;
  job.location = "Remote";
  job.status = status;
  job.jobLink = "https://example.com/job";
  job.appliedOn = "2026-01-15T00:00:00.000Z";
  job.note = "Referral";
  job.createdAt = "2026-01-15T00:00:00.000Z";
  job.updatedAt = "2026-01-15T00:00:00.000Z";
  return job;
}

describe("JobTracker page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders zero stats and empty state when logged out", () => {
    const getAllSpy = vi.spyOn(jobApplicationApi, "getAll");
    const getStatsSpy = vi.spyOn(jobApplicationApi, "getStats");

    renderWithProviders(<JobTracker />);

    expect(getAllSpy).not.toHaveBeenCalled();
    expect(getStatsSpy).not.toHaveBeenCalled();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getByText(/waiting for some job applications to appear/i)).toBeInTheDocument();
  });

  it("fetches stats and applications when logged in and supports searching", async () => {
    const user = userEvent.setup();
    vi.spyOn(jobApplicationApi, "getStats").mockResolvedValue({
      status: "success",
      data: { total: 2, Applied: 1, Interviewing: 1, Offer: 0, Rejected: 0 },
    });
    vi.spyOn(jobApplicationApi, "getAll").mockResolvedValue({
      status: "success",
      data: [
        makeJob("j1", "Acme Corp", "Frontend Engineer", "Applied"),
        makeJob("j2", "Beta Labs", "Fullstack Engineer", "Interviewing"),
      ],
    });

    renderWithProviders(<JobTracker />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findAllByText("Acme Corp")).not.toHaveLength(0);
    expect(screen.getAllByText("Beta Labs").length).toBeGreaterThan(0);

    await user.type(screen.getByPlaceholderText("Search..."), "Beta");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(screen.queryByText("Acme Corp")).not.toBeInTheDocument();
      expect(screen.getAllByText("Beta Labs").length).toBeGreaterThan(0);
    });
  });
});
