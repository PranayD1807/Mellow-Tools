import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JobTracker from "./JobTracker";
import jobApplicationApi from "@/api/modules/jobApplication.api";
import { JobApplication } from "@/models/JobApplication";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";
import { login, logout } from "@/store/userSlice";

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

  it("applies date presets to the list and stats, clears them, and resets them on logout", async () => {
    const user = userEvent.setup();
    const getStatsSpy = vi.spyOn(jobApplicationApi, "getStats").mockResolvedValue({
      status: "success",
      data: { total: 0, Applied: 0, Interviewing: 0, Offer: 0, Rejected: 0 },
    });
    const getAllSpy = vi.spyOn(jobApplicationApi, "getAll").mockResolvedValue({
      status: "success",
      data: [],
    });

    const { store } = renderWithProviders(<JobTracker />, { preloadedUser: defaultLoggedInUser });
    await user.click(screen.getByRole("button", { name: "Last 7 days" }));

    const fromInput = screen.getByLabelText("From") as HTMLInputElement;
    const toInput = screen.getByLabelText("To") as HTMLInputElement;
    expect(fromInput.value).not.toBe("");
    expect(toInput.value).not.toBe("");

    await waitFor(() => {
      expect(getStatsSpy).toHaveBeenCalledWith({
        startDate: fromInput.value,
        endDate: toInput.value,
      });
      expect(getAllSpy).toHaveBeenCalledWith(
        expect.objectContaining({ startDate: fromInput.value, endDate: toInput.value }),
        expect.anything()
      );
    });
    expect(screen.getByText(/Stats filtered to/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(fromInput.value).toBe("");
    expect(toInput.value).toBe("");

    fireEvent.change(toInput, { target: { value: "2026-05-31" } });
    expect(fromInput.value).toBe("");
    expect(toInput.value).toBe("2026-05-31");
    fireEvent.change(fromInput, { target: { value: "2026-05-01" } });
    fireEvent.change(toInput, { target: { value: "" } });
    expect(fromInput.value).toBe("2026-05-01");
    expect(toInput.value).toBe("");

    await user.click(screen.getByRole("button", { name: "Last 7 days" }));
    store.dispatch(logout());
    await waitFor(() => {
      expect(screen.queryByLabelText("From")).not.toBeInTheDocument();
    });
    store.dispatch(login({
      displayName: "Test User",
      email: "test@example.com",
      userId: "user-123",
    }));
    expect(await screen.findByLabelText("From")).toHaveValue("");
    expect(screen.getByLabelText("To")).toHaveValue("");
  });

  it("creates, updates, and deletes a job application", async () => {
    const user = userEvent.setup();
    const existing = makeJob("j-1", "Starter Inc", "Developer", "Applied");
    const created = makeJob("j-2", "Nova AI", "Staff Engineer", "Applied");
    const updated = makeJob("j-2", "Nova AI", "Principal Engineer", "Interviewing");

    vi.spyOn(jobApplicationApi, "getStats").mockResolvedValue({
      status: "success",
      data: { total: 1, Applied: 1, Interviewing: 0, Offer: 0, Rejected: 0 },
    });
    vi.spyOn(jobApplicationApi, "getAll").mockResolvedValue({
      status: "success",
      data: [existing],
    });
    const createSpy = vi.spyOn(jobApplicationApi, "create").mockResolvedValue({
      status: "success",
      data: created,
    });
    const updateSpy = vi.spyOn(jobApplicationApi, "update").mockResolvedValue({
      status: "success",
      data: updated,
    });
    const deleteSpy = vi.spyOn(jobApplicationApi, "delete").mockResolvedValue({
      status: "success",
      data: null,
    });

    renderWithProviders(<JobTracker />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findAllByText("Starter Inc")).not.toHaveLength(0);

    // Create application
    await user.click(screen.getByRole("button", { name: /add application/i }));
    await user.type(screen.getByPlaceholderText("Company Name"), "Nova AI");
    await user.type(screen.getByPlaceholderText("Job Role/Title"), "Staff Engineer");
    await user.type(screen.getByPlaceholderText("Job Location"), "Remote");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          company: "Nova AI",
          role: "Staff Engineer",
          location: "Remote",
        })
      );
    });
    expect(await screen.findAllByText("Nova AI")).not.toHaveLength(0);

    // Edit newly added application
    await user.click(screen.getAllByRole("button", { name: "Edit application" })[0]);
    const roleInput = await screen.findByPlaceholderText("Job Role/Title");
    await user.clear(roleInput);
    await user.type(roleInput, "Principal Engineer");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        "j-2",
        expect.objectContaining({ role: "Principal Engineer" })
      );
    });
    expect(await screen.findAllByText("Principal Engineer")).not.toHaveLength(0);

    // Delete application
    await user.click(screen.getAllByRole("button", { name: "Delete application" })[0]);
    await user.click(await screen.findByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("j-2");
      expect(screen.queryByText("Nova AI")).not.toBeInTheDocument();
    });
  });
});
