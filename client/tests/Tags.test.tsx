import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Tags from "../src/pages/tags/Tags";
import tagsApi from "../src/api/modules/tags.api";
import { Tag } from "../src/models/Tag";
import { defaultLoggedInUser, renderWithProviders } from "../src/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function makeTag(id: string, name: string, color = "#3182ce"): Tag {
  const tag = new Tag();
  tag.id = id;
  tag.name = name;
  tag.color = color;
  tag.createdAt = "2026-01-01T00:00:00.000Z";
  tag.updatedAt = "2026-01-01T00:00:00.000Z";
  return tag;
}

describe("Tags page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders tags, searches, creates, updates, and deletes a tag", async () => {
    const user = userEvent.setup();
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [makeTag("t-1", "Work"), makeTag("t-2", "Study", "#38a169")],
    });
    const createSpy = vi.spyOn(tagsApi, "create").mockResolvedValue({
      status: "success",
      data: makeTag("t-3", "Alpha", "#805ad5"),
    });
    const updateSpy = vi.spyOn(tagsApi, "update").mockResolvedValue({
      status: "success",
      data: makeTag("t-1", "Office", "#3182ce"),
    });
    const deleteSpy = vi.spyOn(tagsApi, "delete").mockResolvedValue({
      status: "success",
      data: null,
    });

    renderWithProviders(<Tags />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findByText("Work")).toBeInTheDocument();
    expect(screen.getByText("Study")).toBeInTheDocument();

    // Search filters tags
    const searchInput = screen.getByPlaceholderText("Search tags...");
    await user.type(searchInput, "Stud");
    expect(screen.queryByText("Work")).not.toBeInTheDocument();
    expect(screen.getByText("Study")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("Work")).toBeInTheDocument();

    // Create tag
    await user.click(screen.getByRole("button", { name: /new tag/i }));
    await user.type(screen.getByPlaceholderText("New tag name..."), "Alpha");
    await user.click(screen.getByRole("button", { name: "Select color #805ad5" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({ name: "Alpha", color: "#805ad5" });
    });
    expect(await screen.findByText("Alpha")).toBeInTheDocument();

    // Edit tag
    await user.click(screen.getByRole("button", { name: "Edit Work" }));
    const editInput = screen.getByRole("textbox", { name: "Tag name" });
    await user.clear(editInput);
    await user.type(editInput, "Office");
    await user.click(screen.getByRole("button", { name: "Save tag" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith("t-1", { name: "Office", color: "#3182ce" });
    });
    expect(await screen.findByText("Office")).toBeInTheDocument();

    // Delete tag with confirmation
    await user.click(screen.getByRole("button", { name: "Delete Study" }));
    await user.click(screen.getByRole("button", { name: "Yes" }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("t-2");
    });
    await waitFor(() => {
      expect(screen.queryByText("Study")).not.toBeInTheDocument();
    });
  });

  it("shows an error and retry button when loading tags fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(tagsApi, "getAll")
      .mockResolvedValueOnce({
        status: "error",
        err: { message: "Network failure", status: "error" },
        data: null,
      })
      .mockResolvedValueOnce({
        status: "success",
        data: [makeTag("t-1", "Recovered")],
      });

    renderWithProviders(<Tags />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findByText("Network failure")).toBeInTheDocument();
    expect(screen.queryByText(/No tags yet/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Recovered")).toBeInTheDocument();
  });
});
